/**
 * T-055 · ¿Se puede usar la capa 3D? y su carga diferida. Ligero: three solo llega con import() cuando hace falta.
 *
 * Sin 3D (queda el armado CSS de siempre) si: prefers-reduced-motion, no hay WebGL2, la liga trae ?tres=no,
 * o el equipo resultó lento (mediana < 40 cuadros/s en la primera coreografía; se recuerda en la pestaña).
 */
import type * as Motor from './motor';

type ModuloMotor = typeof Motor;

let webgl: boolean | null = null;
let lento = false;
try { lento = sessionStorage.getItem('yakedo-tres') === 'lento'; } catch { /* sin almacenamiento */ }

/** Lo que mide la capa (para las capturas y la consola): cuadros por segundo por coreografía. */
export const BITACORA: { coreo: string; fps: number; cuadros: number; ms: number; p95: number; tirones: number }[] = [];
if (typeof window !== 'undefined') (window as unknown as { __tres: unknown }).__tres = { bitacora: BITACORA, get lento() { return lento; } };

function hayWebgl(): boolean {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement('canvas');
    webgl = Boolean(c.getContext('webgl2'));
  } catch { webgl = false; }
  return webgl;
}

const apagadoPorLiga = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('tres') === 'no';
const quieto = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function tresPosible(): boolean {
  if (typeof window === 'undefined' || lento || quieto() || apagadoPorLiga()) return false;
  return hayWebgl();
}

export function marcarLento() {
  lento = true;
  try { sessionStorage.setItem('yakedo-tres', 'lento'); } catch { /* nada */ }
}

let promesa: Promise<ModuloMotor> | null = null;
let listo: ModuloMotor | null = null;

export function cargarMotor(): Promise<ModuloMotor> {
  promesa ??= import('./motor').then((m) => { listo = m; return m; });
  return promesa;
}

/** El motor si ya llegó (sin esperar). */
export const motorListo = (): ModuloMotor | null => listo;

/** Pide el motor cuando el navegador esté libre (no compite con el arranque). */
export function precargar() {
  if (!tresPosible() || promesa) return;
  const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(() => void cargarMotor(), { timeout: 2500 });
  else setTimeout(() => void cargarMotor(), 1200);
}

// Se pide sola cuando la página ya cargó y el navegador está libre (así la primera respuesta ya tiene 3D).
if (typeof window !== 'undefined') {
  if (document.readyState === 'complete') setTimeout(precargar, 1500);
  else addEventListener('load', () => setTimeout(precargar, 1500), { once: true });
}
