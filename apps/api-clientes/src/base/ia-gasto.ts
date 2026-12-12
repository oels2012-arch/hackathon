/**
 * Gasto de IA (T-012, R9–R15): tope antes de llamar y bitácora después. Es dinero: cada pieza tiene prueba.
 *
 *   revisarTope        suma el gasto del mes del producto y el del día del negocio (función ia_gasto, 0701) y
 *                      decide. Si la base no responde, NO deja pasar (mejor sin IA que gastar sin control).
 *   registrarEjecucion guarda UNA fila en `ia_ejecucion` con columnas de una lista cerrada. Nunca texto (R10):
 *                      no hay campo para prompt, respuesta ni archivo, y modelos/ids pasan por el mismo formato
 *                      que los CHECK de la tabla. Se llama en segundo plano (R12).
 *   clasificarFallo    402 → sin_saldo, 403 "Key limit exceeded" → tope: no se reintenta (R15).
 */
import { consultarComoNegocio } from './db';
import { FalloApi } from './errores';
import { TiempoAgotado } from './ia';
import type { SqlNeon } from './puertos';
import type { Escalon } from './ia-escalera';

export type ProductoIA = 'asistente' | 'lector';
/** `sin_reintento`: no se llamó porque un intento anterior del mismo puerto pudo haber cobrado. */
export type ResultadoIA = 'ok' | 'error' | 'tope' | 'sin_saldo' | 'tiempo' | 'sin_base' | 'sin_reintento';

const PRODUCTOS: readonly ProductoIA[] = ['asistente', 'lector'];
const RESULTADOS: readonly ResultadoIA[] = ['ok', 'error', 'tope', 'sin_saldo', 'tiempo', 'sin_base', 'sin_reintento'];
const ESCALONES: readonly Escalon[] = ['economico', 'medio', 'potente'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAREA = /^[a-z][a-z0-9_]{0,39}$/;
const MODELO_PEDIDO = /^[a-z0-9][a-z0-9._:/-]{0,99}$/;
const MODELO_RESPONDIO = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;
const GENERACION = /^[A-Za-z0-9_-]{1,100}$/;

/** Frases fijas cuando la IA está apagada (R17). */
export const FRASES_SIN_IA = Object.freeze({
  asistente: 'Ahorita no puedo pensar; tus citas siguen funcionando.',
  lector: 'Ahorita no puedo leer fotos. Sube tu Excel o escríbelo aquí.',
});

// ── Tope (R13, R14) ──────────────────────────────────────────────────────────────────────────────────
//
// HUECO CONOCIDO (aceptado por Eddy para el hackathon): revisar el tope y anotar el gasto NO es atómico.
// Si llegan varias llamadas a la vez justo debajo del límite, todas pasan la revisión antes de que alguna
// anote su costo, y el gasto puede pasarse del tope por lo que cuesten esas llamadas simultáneas. Tampoco
// suman las llamadas cortadas a medias (costo desconocido = NULL). El respaldo que SÍ corta es el límite
// mensual de cada llave de OpenRouter (`deskathon-lector` $5, `deskathon-asistente` $10): al llegar, OpenRouter
// responde 403 "Key limit exceeded" y aquí se trata como tope. Arreglo de verdad (después): contador atómico
// en un Durable Object. Prueba que documenta el hueco: test/ia/gasto.test.ts ("HUECO CONOCIDO").

export type MotivoTope = 'tope_mes' | 'tope_dia_negocio' | 'sin_tope' | 'sin_base';
export type DecisionTope = { permitido: true } | { permitido: false; motivo: MotivoTope };

export interface GastoIA {
  limite_usd_mes: unknown;
  gasto_mes: unknown;
  limite_usd_dia_negocio: unknown;
  gasto_dia_negocio: unknown;
}

const ESCALA = 8; // numeric(12,8): comparamos en cien-millonésimas de dólar, sin flotantes.

/** "12.5" | 12.5 → 1250000000n (8 decimales). null si no es un número válido. */
export function aCentesimos8(v: unknown): bigint | null {
  if (v === null || v === undefined) return null;
  const s = typeof v === 'number' ? (Number.isFinite(v) ? v.toFixed(ESCALA) : '') : String(v).trim();
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) return null;
  const dec = (m[3] ?? '').slice(0, ESCALA).padEnd(ESCALA, '0');
  const n = BigInt(m[2]!) * 10n ** BigInt(ESCALA) + BigInt(dec || '0');
  return m[1] === '-' ? -n : n;
}

/**
 * Decide con los totales. Llegar al límite (≥) ya corta. Sin fila de tope = sin IA.
 * `pendienteUsd`: gasto que ya ocurrió pero todavía no está en la bitácora (se anota en segundo plano), p. ej.
 * el estimado del principal que se cortó por lento antes de reintentar con el respaldo. Se suma al mes y al día.
 */
export function decidirTope(g: GastoIA | undefined, negocioId: string | null, pendienteUsd = 0): DecisionTope {
  if (!g) return { permitido: false, motivo: 'sin_tope' };
  const pendiente = pendienteUsd > 0 ? (aCentesimos8(pendienteUsd) ?? 0n) : 0n;
  const limMes = aCentesimos8(g.limite_usd_mes);
  const gasMes = (aCentesimos8(g.gasto_mes) ?? 0n) + pendiente;
  if (limMes === null) return { permitido: false, motivo: 'sin_tope' };
  if (gasMes >= limMes) return { permitido: false, motivo: 'tope_mes' };
  const limDia = aCentesimos8(g.limite_usd_dia_negocio);
  if (negocioId && limDia !== null) {
    const gasDia = (aCentesimos8(g.gasto_dia_negocio) ?? 0n) + pendiente;
    if (gasDia >= limDia) return { permitido: false, motivo: 'tope_dia_negocio' };
  }
  return { permitido: true };
}

export interface PedidoTope {
  producto: ProductoIA;
  negocioId: string | null;
  /** Gasto ya hecho que aún no se escribe en la bitácora (ver decidirTope). */
  pendienteUsd?: number;
}

// ── Estimado de un intento cortado en la VOZ (respaldo por lentitud o error del principal) ──────────
//
// Si la pasarela corta al principal (tardó más de ESPERA_PRINCIPAL_MS o se cayó la conexión), OpenRouter pudo cobrar
// y no sabemos cuánto (no llegó `usage`). Para que ese dinero no se pierda del tope, se anota un ESTIMADO
// CONSERVADOR (hacia arriba): todo lo que mandamos como entrada + el máximo de salida del turno.
//
// ⚠ PRECIOS ATADOS AL MODELO: valen para MODELO_PRECIOS_ESTIMADO (z-ai/glm-5.3; el 11 dic 2026 cobraba $0.0697/M de
// entrada y $1.40/M de salida, según https://openrouter.ai/api/v1/models), redondeados hacia arriba. Si cambias el
// principal del asistente (ESCALERA_POR_DEFECTO o la fila de ia_escalera), revisa su precio, sube estos dos números si
// hace falta y actualiza MODELO_PRECIOS_ESTIMADO: test/ia/gasto.test.ts falla mientras no coincidan.
export const MODELO_PRECIOS_ESTIMADO = 'z-ai/glm-5.3';
export const PRECIO_ENTRADA_ESTIMADO_USD = 0.10 / 1_000_000;
export const PRECIO_SALIDA_ESTIMADO_USD = 1.50 / 1_000_000;
/** Salida supuesta cuando el pedido no trae max_tokens (= MAX_TOKENS_TURNO de la pasarela). */
export const TOKENS_SALIDA_SUPUESTOS = 1024;

/**
 * Costo estimado (USD, hacia arriba) de un intento cortado. Tokens de entrada ≈ bytes del pedido / 2 (un token
 * real son ~3–4 caracteres: dividir entre 2 cuenta de más a propósito). Mínimo una cien-millonésima.
 * @example costoEstimadoCorte(JSON.stringify(cuerpo).length, 1024)
 */
export function costoEstimadoCorte(bytesPedido: number, maxTokens?: unknown): number {
  const entrada = Math.ceil(Math.max(0, Number.isFinite(bytesPedido) ? bytesPedido : 0) / 2);
  const salida = typeof maxTokens === 'number' && Number.isInteger(maxTokens) && maxTokens > 0 ? maxTokens : TOKENS_SALIDA_SUPUESTOS;
  const usd = entrada * PRECIO_ENTRADA_ESTIMADO_USD + salida * PRECIO_SALIDA_ESTIMADO_USD;
  return Math.max(1e-8, Math.ceil(usd * 1e8) / 1e8);
}

/**
 * Revisa el tope antes de llamar (R13, R14). Siempre "ahora" (lo decide la base). Con negocio, corre con su
 * sesión (consultarComoNegocio): la base solo le da SU gasto del día. Nunca lanza: si la base falla, "no".
 */
export async function revisarTope(sql: SqlNeon, p: PedidoTope): Promise<DecisionTope> {
  const negocio = p.negocioId && UUID.test(p.negocioId) ? p.negocioId : null;
  try {
    const filas = negocio
      ? ((await consultarComoNegocio(sql, negocio, (tx) => [tx`select * from ia_gasto(${p.producto})`]))[0] as unknown as GastoIA[])
      : ((await sql`select * from ia_gasto(${p.producto})`) as GastoIA[]);
    return decidirTope(filas?.[0], negocio, p.pendienteUsd ?? 0);
  } catch {
    return { permitido: false, motivo: 'sin_base' };
  }
}

/** Error para el que llama cuando la IA está apagada por dinero (503 IA_NO_DISPONIBLE, motivo en el log). */
export function falloPorTope(motivo: MotivoTope | 'tope' | 'sin_saldo'): FalloApi {
  const causa = motivo === 'sin_saldo' || motivo === 'sin_base' ? motivo : `tope:${motivo}`;
  return new FalloApi('IA_NO_DISPONIBLE', { causa });
}

/** Resultado que se anota cuando NO se llamó por el tope: si fue la base la que falló, se dice así. */
export const resultadoDeTope = (m: MotivoTope): ResultadoIA => (m === 'sin_base' ? 'sin_base' : 'tope');

// ── Fallos de OpenRouter (R15) ───────────────────────────────────────────────────────────────────────

export interface Clasificacion {
  resultado: Exclude<ResultadoIA, 'ok'>;
  reintentable: boolean;
}

/** Qué significa un estado HTTP de OpenRouter. 402 y 403 de límite = dinero: no se reintenta. */
export function clasificarFallo(estado: number, cuerpo = ''): Clasificacion {
  if (estado === 402) return { resultado: 'sin_saldo', reintentable: false };
  if (estado === 403 && /key limit exceeded/i.test(cuerpo)) return { resultado: 'tope', reintentable: false };
  if (estado === 408) return { resultado: 'tiempo', reintentable: true };
  if (estado === 429 || estado >= 500) return { resultado: 'error', reintentable: true };
  return { resultado: 'error', reintentable: false };
}

/** Error de una llamada a OpenRouter (sin texto de la conversación; solo estado y clasificación). */
export class FalloOpenRouter extends Error {
  constructor(
    readonly resultado: Exclude<ResultadoIA, 'ok'>,
    readonly reintentable: boolean,
    readonly estado?: number,
  ) {
    super(`OpenRouter: ${resultado}${estado ? ` (${estado})` : ''}`);
    this.name = 'FalloOpenRouter';
  }
}

/**
 * Para `llamarIA({ reintentable: reintentableIA })`. NO se reintenta (ni abre el corte) lo que es dinero o lo
 * que pudo haber cobrado: tope y sin saldo (402/403), tiempo agotado o corte a medias (OpenRouter pudo
 * cobrar aunque no llegó la respuesta), respuesta 200 ilegible, tope propio o sin llave.
 * Sí se reintenta lo que OpenRouter rechazó sin cobrar: 429 y 5xx.
 * @example llamarIA((s) => ia.extraer(p, s), { timeoutMs: 20_000, reintentable: reintentableIA })
 */
export function reintentableIA(e: unknown): boolean {
  if (e instanceof FalloOpenRouter) return e.reintentable;
  if (e instanceof FalloApi) return false;
  if (e instanceof TiempoAgotado) return false;
  if (e instanceof Error && e.name === 'AbortError') return false;
  return true;
}

// ── Bitácora (R9, R10, R12) ──────────────────────────────────────────────────────────────────────────

/** Lo único que se puede anotar. Sin campos de texto libre. */
export interface Ejecucion {
  id?: string;
  negocioId: string | null;
  producto: ProductoIA;
  tarea: string;
  escalon: Escalon;
  modeloPedido: string;
  modeloRespondio?: string | null;
  generacionId?: string | null;
  tokensEntrada?: number;
  tokensSalida?: number;
  /** USD de `usage.cost`. null = desconocido (llamada cortada a medias). */
  costoUsd?: number | string | null;
  latenciaMs?: number;
  resultado: ResultadoIA;
  /** Solo Lector: id del archivo leído (R11, migración 0806). Solo el id, nunca el contenido. */
  archivoId?: string | null;
}

/** Columnas de ia_ejecucion que la app escribe (el test de R10 compara contra la tabla real). */
export const COLUMNAS_BITACORA = [
  'id', 'negocio_id', 'producto', 'tarea', 'escalon', 'modelo_pedido', 'modelo_respondio', 'generacion_id',
  'tokens_entrada', 'tokens_salida', 'costo_usd', 'latencia_ms', 'resultado', 'archivo_id',
] as const;
// `creado` lo pone la base (now()): el mismo reloj con el que ia_gasto suma el tope.
export type FilaBitacora = Record<(typeof COLUMNAS_BITACORA)[number], string | number | null>;

const entero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), 2_147_483_647) : 0);

/** null = costo desconocido (se guarda NULL, no 0). */
function costo(v: unknown): string | null {
  if (v === null) return null;
  const n = aCentesimos8(v);
  if (n === null || n <= 0n) return '0';
  const s = n.toString().padStart(ESCALA + 1, '0');
  return `${s.slice(0, -ESCALA)}.${s.slice(-ESCALA)}`;
}

/**
 * Arma la fila con la lista cerrada de columnas. Lanza si falta algo obligatorio o viene con forma de texto;
 * lo opcional que no cuadra con el formato (modelo que respondió, id de generación) se guarda vacío.
 */
export function filaBitacora(e: Ejecucion): FilaBitacora {
  if (!PRODUCTOS.includes(e.producto)) throw new Error('bitácora: producto inválido');
  if (!TAREA.test(e.tarea)) throw new Error('bitácora: tarea inválida');
  if (!ESCALONES.includes(e.escalon)) throw new Error('bitácora: escalón inválido');
  if (!MODELO_PEDIDO.test(e.modeloPedido)) throw new Error('bitácora: modelo pedido inválido');
  if (!RESULTADOS.includes(e.resultado)) throw new Error('bitácora: resultado inválido');
  if (e.negocioId !== null && !UUID.test(e.negocioId)) throw new Error('bitácora: negocio inválido');
  const id = e.id ?? crypto.randomUUID();
  if (!UUID.test(id)) throw new Error('bitácora: id inválido');
  return {
    id,
    negocio_id: e.negocioId,
    producto: e.producto,
    tarea: e.tarea,
    escalon: e.escalon,
    modelo_pedido: e.modeloPedido,
    modelo_respondio: typeof e.modeloRespondio === 'string' && MODELO_RESPONDIO.test(e.modeloRespondio) ? e.modeloRespondio : null,
    generacion_id: typeof e.generacionId === 'string' && GENERACION.test(e.generacionId) ? e.generacionId : null,
    tokens_entrada: entero(e.tokensEntrada),
    tokens_salida: entero(e.tokensSalida),
    costo_usd: costo(e.costoUsd),
    latencia_ms: entero(e.latenciaMs),
    resultado: e.resultado,
    // Solo el Lector liga archivo (CHECK ia_ejecucion_archivo_ck); un id con otra forma se guarda vacío.
    archivo_id: e.producto === 'lector' && typeof e.archivoId === 'string' && UUID.test(e.archivoId) ? e.archivoId : null,
  };
}

/**
 * Guarda la fila. Con negocio, por consultarComoNegocio (RLS); sin negocio, sin sesión (negocio_id nulo).
 * Sin RETURNING: una fila sin negocio no es visible para la app (RLS) y RETURNING fallaría.
 */
export async function registrarEjecucion(sql: SqlNeon, e: Ejecucion): Promise<FilaBitacora> {
  const f = filaBitacora(e);
  // archivo_id (0806) va SOLO cuando trae valor: así la API sigue guardando (y el tope sigue contando)
  // aunque se publique antes de aplicar la migración 0806 en la base.
  const insertar = (q: SqlNeon | Parameters<Parameters<typeof consultarComoNegocio>[2]>[0]) => f.archivo_id
    ? q`
    insert into ia_ejecucion (id, negocio_id, producto, tarea, escalon, modelo_pedido, modelo_respondio, generacion_id,
                              tokens_entrada, tokens_salida, costo_usd, latencia_ms, resultado, archivo_id)
    values (${f.id}::uuid, ${f.negocio_id}::uuid, ${f.producto}, ${f.tarea}, ${f.escalon}, ${f.modelo_pedido},
            ${f.modelo_respondio}, ${f.generacion_id}, ${f.tokens_entrada}, ${f.tokens_salida}, ${f.costo_usd}::numeric,
            ${f.latencia_ms}, ${f.resultado}, ${f.archivo_id}::uuid)`
    : q`
    insert into ia_ejecucion (id, negocio_id, producto, tarea, escalon, modelo_pedido, modelo_respondio, generacion_id,
                              tokens_entrada, tokens_salida, costo_usd, latencia_ms, resultado)
    values (${f.id}::uuid, ${f.negocio_id}::uuid, ${f.producto}, ${f.tarea}, ${f.escalon}, ${f.modelo_pedido},
            ${f.modelo_respondio}, ${f.generacion_id}, ${f.tokens_entrada}, ${f.tokens_salida}, ${f.costo_usd}::numeric,
            ${f.latencia_ms}, ${f.resultado})`;
  if (f.negocio_id) await consultarComoNegocio(sql, String(f.negocio_id), (tx) => [insertar(tx)]);
  else await insertar(sql);
  return f;
}
