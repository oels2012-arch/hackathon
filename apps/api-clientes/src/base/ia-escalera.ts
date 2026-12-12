/**
 * Escalera de modelos (T-012, R5, R7, R8). Cada tarea de IA tiene un escalón y una lista de modelos en orden:
 * el primero es el principal y el resto, el respaldo que OpenRouter prueba si el primero falla (`models`).
 * En la VOZ del asistente (streaming) el respaldo además entra si el principal TARDA: ver ESPERA_PRINCIPAL_MS.
 *
 *   - Se lee de la tabla `ia_escalera` (0701_ia.sql) con caché de 60 s por isolate: cambiar una fila cambia el
 *     modelo en menos de 1 minuto, sin desplegar (R8).
 *   - Si la tabla no responde o la fila viene rara, se usa la escalera por defecto de abajo, que es la MISMA de
 *     la semilla de la migración (R7). Los fallos no se guardan en caché: la siguiente llamada vuelve a intentar.
 */
import type { SqlNeon } from './puertos';

export type Escalon = 'economico' | 'medio' | 'potente';
export interface PeldanoEscalera {
  tarea: string;
  escalon: Escalon;
  /** 1 a 4 modelos, en orden. modelos[0] = principal. */
  modelos: string[];
  /** De dónde salió: la tabla o el código (respaldo). */
  origen: 'tabla' | 'codigo';
}

/** Igual que la semilla de 0701_ia.sql (design.md §3). Si cambias una, cambia la otra. */
export const ESCALERA_POR_DEFECTO: Readonly<Record<string, Omit<PeldanoEscalera, 'origen'>>> = Object.freeze({
  lector_foto: {
    tarea: 'lector_foto',
    escalon: 'economico',
    modelos: ['qwen/qwen3.7-flash', 'anthropic/claude-haiku-5.5', 'anthropic/claude-sonnet-5.5'],
  },
  asistente: {
    tarea: 'asistente',
    escalon: 'medio',
    // 0702_ia_glm.sql (Eddy, 11 dic): GLM 5.3 principal; Haiku 5.5 si GLM falla (y en la voz, si tarda más de
    // ESPERA_PRINCIPAL_MS). Si cambias el principal, revisa los precios del estimado en ia-gasto.ts.
    modelos: ['z-ai/glm-5.3', 'anthropic/claude-haiku-5.5'],
  },
});

/**
 * Cuánto espera la VOZ (streaming) al primer contenido real del modelo principal del asistente antes de cortarlo y
 * pasar al respaldo (Eddy, 11 dic). Solo en streaming: cortar un pedido sin streaming no detiene el cobro.
 * Se cambia sin tocar código con la variable opcional `IA_ESPERA_MS` (ver esperaPrincipalDe).
 */
export const ESPERA_PRINCIPAL_MS = 2_500;
/** Si el principal se cortó, lo máximo que la voz espera el primer contenido del respaldo (que ElevenLabs no cuelgue). */
export const ESPERA_RESPALDO_MS = 8_000;
const ESPERA_MIN_MS = 500;
const ESPERA_MAX_MS = 30_000;

/** `IA_ESPERA_MS` → ms. Vacía, rara o fuera de 500–30000 → ESPERA_PRINCIPAL_MS. */
export function esperaPrincipalDe(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,6}$/.test(v.trim()) ? Number(v.trim()) : NaN;
  return Number.isInteger(n) && n >= ESPERA_MIN_MS && n <= ESPERA_MAX_MS ? n : ESPERA_PRINCIPAL_MS;
}

export const CACHE_ESCALERA_MS = 60_000;
const ESCALONES: readonly Escalon[] = ['economico', 'medio', 'potente'];
/** Nombre exacto de OpenRouter (sin alias `~…/latest`): mismo formato que el CHECK de la tabla. */
export const MODELO_VALIDO = /^[a-z0-9][a-z0-9._:/-]{0,99}$/;

const cache = new Map<string, { peldano: PeldanoEscalera; vence: number }>();

/** Para pruebas: olvida lo guardado. */
export function limpiarCacheEscalera(): void {
  cache.clear();
}

function porDefecto(tarea: string, respaldo: string): PeldanoEscalera {
  const p = ESCALERA_POR_DEFECTO[tarea] ?? ESCALERA_POR_DEFECTO[respaldo] ?? ESCALERA_POR_DEFECTO.asistente!;
  return { ...p, modelos: [...p.modelos], origen: 'codigo' };
}

function desdeFila(fila: Record<string, unknown> | undefined): Omit<PeldanoEscalera, 'origen'> | null {
  if (!fila) return null;
  const { tarea, escalon, modelos } = fila;
  if (typeof tarea !== 'string' || !ESCALONES.includes(escalon as Escalon)) return null;
  if (!Array.isArray(modelos) || modelos.length < 1 || modelos.length > 4) return null;
  if (!modelos.every((m) => typeof m === 'string' && MODELO_VALIDO.test(m))) return null;
  return { tarea, escalon: escalon as Escalon, modelos: [...(modelos as string[])] };
}

export interface OpcionesEscalera {
  /** Tarea a usar si `tarea` no tiene fila ni valor por defecto. */
  respaldo?: string;
  ahora?: () => number;
}

/**
 * Escalón y modelos de una tarea. Nunca lanza: sin tabla, usa la escalera por defecto.
 * @example const { modelos } = await leerEscalera(sql, 'lector_foto');
 */
export async function leerEscalera(sql: SqlNeon, tarea: string, op: OpcionesEscalera = {}): Promise<PeldanoEscalera> {
  const respaldo = op.respaldo ?? 'asistente';
  const ahora = (op.ahora ?? Date.now)();
  const guardado = cache.get(tarea);
  if (guardado && guardado.vence > ahora) return { ...guardado.peldano, modelos: [...guardado.peldano.modelos] };

  try {
    const filas = (await sql`select tarea, escalon, modelos from ia_escalera where tarea = ${tarea}`) as Record<string, unknown>[];
    const p = desdeFila(filas[0]);
    if (!p) {
      // Tarea sin fila (o fila rara): la de respaldo de la tabla, y si no, la del código.
      if (filas.length === 0 && tarea !== respaldo) {
        const r = await leerEscalera(sql, respaldo, { ...op, respaldo });
        return { ...r, tarea };
      }
      return { ...porDefecto(tarea, respaldo), tarea };
    }
    const peldano: PeldanoEscalera = { ...p, origen: 'tabla' };
    cache.set(tarea, { peldano, vence: ahora + CACHE_ESCALERA_MS });
    return { ...peldano, modelos: [...peldano.modelos] };
  } catch {
    return { ...porDefecto(tarea, respaldo), tarea };
  }
}
