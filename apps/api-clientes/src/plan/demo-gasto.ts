/**
 * Tope de gasto de la DEMO Pro (T-037). Toda la demo pública (/pro del panel) comparte UN tope en dólares
 * (DEMO_TOPE_USD, por defecto 20). Aquí se suma lo gastado y se dice si ya se llegó:
 *
 *   GET /demo/gasto  (sin sesión; solo con DEMO="1") → { tope_usd, ia_usd, voz_usd, total_usd, agotado, voz_medida }
 *
 * - IA: suma de `costo_usd` en la bitácora `ia_ejecucion` (T-012) del negocio de ejemplo (la sesión de la demo).
 *   Costo NULL (llamada cortada) no suma: el respaldo es el límite de la llave de OpenRouter.
 * - Voz: conversaciones del agente en ElevenLabs (`GET /v1/convai/conversations?agent_id=…`) desde DEMO_DESDE.
 *   Usa `cost_fiat` si viene; si no, minutos × VOZ_USD_MINUTO (por defecto 0.10). Sin ELEVENLABS_API_KEY → voz_medida=false
 *   y el panel suma lo que midió él mismo.
 * - Caché de 30 s por instancia: la pantallita pregunta seguido y ElevenLabs no debe recibir una llamada por visitante.
 *
 * Al llegar al tope el panel deja de pedir el pase (/ia/pase) y de abrir ElevenLabs. La red de seguridad del lado
 * del servidor sigue siendo el tope de la pasarela (ia_tope) y el límite de la llave de OpenRouter.
 * Nada aquí devuelve texto de conversaciones ni llaves: solo números.
 */
import { Hono, type Context } from 'hono';
import { FalloApi, registrarEn, type Entorno } from '../base';
import { consultarComoNegocio, fuenteDe, publico } from '../base/db';
import { SLUG_DEMO } from '../base/rutas';

/** Variables de este pedazo (se suman a env.d.ts cuando infra lo autorice). Nombres, nunca valores. */
export interface EnvDemoGasto {
  /** Tope total de la demo en dólares (no secreto). Por defecto 20. */
  DEMO_TOPE_USD?: string;
  /** Desde cuándo cuenta la demo (ISO o segundos epoch). Por defecto: todo. */
  DEMO_DESDE?: string;
  /** Precio estimado del minuto de voz cuando ElevenLabs no da `cost_fiat`. Por defecto 0.10. */
  VOZ_USD_MINUTO?: string;
  /** Secreto: `npx wrangler secret put ELEVENLABS_API_KEY` (solo lectura de conversaciones). */
  ELEVENLABS_API_KEY?: string;
  /** Agente del asistente Pro (no secreto; el mismo que VITE_ELEVENLABS_AGENTE del panel). */
  ELEVENLABS_AGENTE?: string;
}

export const TOPE_DEMO_POR_DEFECTO_USD = 20;
export const VOZ_USD_MINUTO_POR_DEFECTO = 0.1;
const AGENTE_POR_DEFECTO = 'agent_2801m9kr7mgheqrvwst1360z4yk8';
const CACHE_MS = 30_000;
const PAGINAS_MAX = 10;

export interface GastoDemo {
  tope_usd: number;
  ia_usd: number;
  voz_usd: number;
  total_usd: number;
  agotado: boolean;
  /** false = el servidor no pudo medir la voz (sin llave o ElevenLabs caído). */
  voz_medida: boolean;
}

/** Número positivo de una variable; si no sirve, el valor por defecto. */
export function numero(v: string | undefined, porDefecto: number): number {
  const n = Number(v);
  return v !== undefined && v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : porDefecto;
}

/** Segundos epoch desde DEMO_DESDE (ISO o número). Inválido o vacío → 0 (todo). */
export function desdeSegundos(v: string | undefined): number {
  if (!v) return 0;
  if (/^\d+$/.test(v.trim())) return Number(v.trim());
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
}

/** Suma lo gastado y decide. Puro: lo prueba test/plan/demo-gasto.test.ts. */
export function decidirGasto(tope: number, ia: number, voz: number, vozMedida: boolean): GastoDemo {
  const r = (x: number) => Math.round(x * 10_000) / 10_000;
  const total = r(ia + voz);
  return { tope_usd: tope, ia_usd: r(ia), voz_usd: r(voz), total_usd: total, agotado: total >= tope, voz_medida: vozMedida };
}

interface Conversacion { call_duration_secs?: unknown; cost_fiat?: unknown }

/** Dólares de voz de las conversaciones (cost_fiat o minutos × precio). */
export function dolaresDeVoz(conversaciones: Conversacion[], usdMinuto: number): number {
  let total = 0;
  for (const c of conversaciones) {
    const fiat = typeof c.cost_fiat === 'number' && Number.isFinite(c.cost_fiat) && c.cost_fiat >= 0 ? c.cost_fiat : null;
    const segundos = typeof c.call_duration_secs === 'number' && c.call_duration_secs > 0 ? c.call_duration_secs : 0;
    total += fiat ?? (segundos / 60) * usdMinuto;
  }
  return total;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Voz gastada según ElevenLabs. null = no se pudo medir. */
async function vozDeElevenLabs(env: EnvDemoGasto, f: Fetch): Promise<number | null> {
  if (!env.ELEVENLABS_API_KEY) return null;
  const agente = env.ELEVENLABS_AGENTE || AGENTE_POR_DEFECTO;
  const desde = desdeSegundos(env.DEMO_DESDE);
  const usdMinuto = numero(env.VOZ_USD_MINUTO, VOZ_USD_MINUTO_POR_DEFECTO);
  let cursor: string | null = null;
  let total = 0;
  try {
    for (let i = 0; i < PAGINAS_MAX; i++) {
      const u = new URL('https://api.elevenlabs.io/v1/convai/conversations');
      u.searchParams.set('agent_id', agente);
      u.searchParams.set('page_size', '100');
      u.searchParams.set('summary_mode', 'exclude');
      if (desde) u.searchParams.set('call_start_after_unix', String(desde));
      if (cursor) u.searchParams.set('cursor', cursor);
      const r = await f(u.toString(), { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY }, signal: AbortSignal.timeout(8_000) });
      if (!r.ok) return null;
      const j = (await r.json()) as { conversations?: Conversacion[]; has_more?: boolean; next_cursor?: string | null };
      total += dolaresDeVoz(j.conversations ?? [], usdMinuto);
      if (!j.has_more || !j.next_cursor) break;
      cursor = j.next_cursor;
    }
    return total;
  } catch {
    return null;
  }
}

/** IA gastada por el negocio de ejemplo (bitácora T-012, con RLS del propio negocio). */
async function iaDeLaBitacora(c: Context<Entorno>, desde: number): Promise<number> {
  const datos = (await publico(c, SLUG_DEMO)) as { negocio?: { id?: string } } | null;
  const id = datos?.negocio?.id;
  if (!id) return 0;
  const desdeIso = new Date(desde * 1000).toISOString();
  const [filas] = await consultarComoNegocio(fuenteDe(c), id, (sql) => [
    sql`select coalesce(sum(costo_usd), 0)::float8 as usd from ia_ejecucion where creado >= ${desdeIso}::timestamptz`,
  ]);
  return Number(filas?.[0]?.usd ?? 0);
}

export interface DepsDemoGasto {
  fetch?: Fetch;
  /** Pruebas: IA gastada sin base. */
  ia?: (c: Context<Entorno>) => Promise<number>;
  ahoraMs?: () => number;
}

export function crearDemoGasto(deps: DepsDemoGasto = {}): Hono<Entorno> {
  const f: Fetch = deps.fetch ?? ((u, i) => fetch(u, i));
  const ahora = deps.ahoraMs ?? (() => Date.now());
  let cache: { hasta: number; gasto: GastoDemo } | null = null;

  const r = new Hono<Entorno>();
  r.get('/demo/gasto', async (c) => {
    if (c.env.DEMO !== '1') throw new FalloApi('NO_ENCONTRADO');
    c.header('cache-control', 'no-store');
    if (cache && cache.hasta > ahora()) return c.json(cache.gasto);
    const env = c.env as unknown as EnvDemoGasto;
    const tope = numero(env.DEMO_TOPE_USD, TOPE_DEMO_POR_DEFECTO_USD);
    let ia = 0;
    try {
      ia = await (deps.ia ? deps.ia(c) : iaDeLaBitacora(c, desdeSegundos(env.DEMO_DESDE)));
    } catch (e) {
      registrarEn(c, 'aviso', 'demo.gasto_sin_base', { causa: String(e) });
    }
    const voz = await vozDeElevenLabs(env, f);
    const gasto = decidirGasto(tope, ia, voz ?? 0, voz !== null);
    cache = { hasta: ahora() + CACHE_MS, gasto };
    return c.json(gasto);
  });
  return r;
}
