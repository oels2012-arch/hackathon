/**
 * Tope de gasto de la DEMO Pro (T-037). Toda la demo pública comparte un tope en dólares (por defecto 20).
 *   - La API (`GET /demo/gasto`) suma lo de verdad: IA (bitácora de la pasarela) y voz (conversaciones en ElevenLabs).
 *   - Si la API no mide la voz o no contesta, el navegador suma lo que midió él (segundos de voz y respuestas de IA).
 * Al llegar al tope: la demo sigue con escenas, pero sin IA ni voz (aviso amable). Lo puro vive aquí para probarlo.
 */
import { API } from '../config';

export const TOPE_POR_DEFECTO_USD = 20;
export const VOZ_USD_MINUTO_POR_DEFECTO = 0.1;
/** Estimado conservador de una respuesta del asistente (LLM) cuando la API no da el dato. */
export const IA_USD_RESPUESTA = 0.002;

export interface GastoServidor {
  tope_usd: number;
  ia_usd: number;
  voz_usd: number;
  total_usd: number;
  agotado: boolean;
  voz_medida: boolean;
}

/** Lo que midió este navegador (fallback). */
export interface GastoLocal { vozSegundos: number; respuestas: number }

export interface Gasto {
  tope: number;
  ia: number;
  voz: number;
  total: number;
  agotado: boolean;
  /** true = parte del número es estimado por el navegador. */
  estimado: boolean;
}

const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

export function numero(v: string | undefined, porDefecto: number): number {
  const n = Number(v);
  return v !== undefined && v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : porDefecto;
}

export const TOPE_LOCAL = numero(env.VITE_DEMO_TOPE_USD, TOPE_POR_DEFECTO_USD);
export const VOZ_USD_MINUTO = numero(env.VITE_VOZ_USD_MINUTO, VOZ_USD_MINUTO_POR_DEFECTO);

const redondear = (x: number) => Math.round(x * 10_000) / 10_000;

/** Junta lo del servidor con lo del navegador. El servidor manda; el navegador solo llena lo que el servidor no mide. */
export function combinar(servidor: GastoServidor | null, local: GastoLocal, topeLocal = TOPE_LOCAL, usdMinuto = VOZ_USD_MINUTO): Gasto {
  const vozLocal = (Math.max(0, local.vozSegundos) / 60) * usdMinuto;
  if (servidor) {
    const voz = servidor.voz_medida ? servidor.voz_usd : servidor.voz_usd + vozLocal;
    const total = redondear(servidor.ia_usd + voz);
    return { tope: servidor.tope_usd, ia: redondear(servidor.ia_usd), voz: redondear(voz), total, agotado: servidor.agotado || total >= servidor.tope_usd, estimado: !servidor.voz_medida };
  }
  const ia = Math.max(0, local.respuestas) * IA_USD_RESPUESTA;
  const total = redondear(ia + vozLocal);
  return { tope: topeLocal, ia: redondear(ia), voz: redondear(vozLocal), total, agotado: total >= topeLocal, estimado: true };
}

/** "$0.42" / "$12.30" (dólares). */
export const dolares = (x: number) => `$${x < 10 ? x.toFixed(2) : String(Math.round(x * 10) / 10)}`;

/** Valida lo que manda la API (si no tiene la forma, se ignora y manda el navegador). */
export function leerServidor(j: unknown): GastoServidor | null {
  const o = j as Partial<GastoServidor> | null;
  const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (!o || !n(o.tope_usd) || !n(o.ia_usd) || !n(o.voz_usd) || !n(o.total_usd) || typeof o.agotado !== 'boolean' || typeof o.voz_medida !== 'boolean') return null;
  return o as GastoServidor;
}

export async function pedirGastoServidor(f: typeof fetch = fetch): Promise<GastoServidor | null> {
  try {
    const r = await f(`${API}/demo/gasto`, { credentials: 'include', cache: 'no-store' });
    return r.ok ? leerServidor(await r.json()) : null;
  } catch {
    return null;
  }
}

/**
 * Pase del negocio para la pasarela de voz (T-012): abre la sesión de la demo y pide /ia/pase.
 * Se manda a ElevenLabs en `customLlmExtraBody` (llega a la pasarela como `elevenlabs_extra_body.pase`).
 * Si algo falla, null: la conversación sigue sin pase (la pasarela aplica solo el tope del mes).
 */
let paseGuardado: { pase: string; venceMs: number } | null = null;
export async function pedirPase(f: typeof fetch = fetch, ahoraMs = Date.now()): Promise<string | null> {
  if (paseGuardado && paseGuardado.venceMs - 60_000 > ahoraMs) return paseGuardado.pase;
  const post = (ruta: string) => f(`${API}${ruta}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  try {
    let r = await post('/ia/pase');
    if (r.status === 401) {
      await post('/sesion/demo');
      r = await post('/ia/pase');
    }
    if (!r.ok) return null;
    const j = (await r.json()) as { pase?: unknown; vence?: unknown };
    if (typeof j.pase !== 'string') return null;
    const vence = typeof j.vence === 'string' ? Date.parse(j.vence) : NaN;
    paseGuardado = { pase: j.pase, venceMs: Number.isFinite(vence) ? vence : ahoraMs + 25 * 60_000 };
    return j.pase;
  } catch {
    return null;
  }
}

/** Entra como el dueño del negocio de ejemplo (solo con DEMO=1 en la API). true si quedó la sesión. */
export async function entrarDemo(f: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await f(`${API}/sesion/demo`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    return r.ok;
  } catch {
    return false;
  }
}

/** Solo pruebas. */
export const olvidarPase = () => { paseGuardado = null; };

// ── Lo que mide el navegador (por visitante; si el almacenamiento falla, solo en memoria) ──
const LLAVE = 'yakedo.demo-gasto';
export function leerLocal(): GastoLocal {
  try {
    const o = JSON.parse(localStorage.getItem(LLAVE) ?? '{}') as Partial<GastoLocal>;
    return { vozSegundos: Number(o.vozSegundos) || 0, respuestas: Number(o.respuestas) || 0 };
  } catch {
    return { vozSegundos: 0, respuestas: 0 };
  }
}
export function guardarLocal(g: GastoLocal) {
  try { localStorage.setItem(LLAVE, JSON.stringify(g)); } catch { /* sin almacenamiento: queda en memoria */ }
}
