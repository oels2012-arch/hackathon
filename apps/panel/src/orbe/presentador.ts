/**
 * 14 dic · El orbe PRESENTA (pedido de Eddy: "que se vea más grande y que interactúe en la pantalla de forma realista").
 * Mientras el asistente explica una respuesta, el orbe deja el pie, se hace GRANDE y se para junto a lo que explica:
 *   - Escritorio: a un lado de la columna de contenido (nunca encima), a la altura de lo que está diciendo. Si cambia
 *     de parte (frase → dato → barra que nombra), se desliza hasta allá con un resorte suave.
 *   - Celular: no cabe a un lado; el pie crece y le hace una "tarima" arriba (el contenido se recorre, no se tapa).
 *     Ahí se queda, se inclina un poco hacia lo que explica y sus ojos lo miran; lo que dice va a su lado.
 * Los ojos siempre miran el punto que se explica (mirarA). Al terminar vuelve al pie (descanso).
 * Aquí está lo puro (cálculos, probados en test/orbe-presenta.test.ts) y dos avisos chiquitos entre piezas.
 */

export interface Caja { left: number; top: number; width: number; height: number }

/** Ancho en px a partir del cual el orbe presenta a un lado (antes, en la tarima del pie). */
export const ANCHO_LADO = 900;
/** Alto de la tarima del celular (px): el orbe + un poco de aire. */
export const BANDA_MOVIL = 168;

/** Tamaño del orbe presentador según el ancho de la pantalla (px). */
export function tamPresentador(ancho: number): number {
  if (ancho < ANCHO_LADO) return Math.round(Math.min(160, Math.max(140, ancho * 0.4)));
  return Math.round(Math.min(280, Math.max(220, ancho * 0.17)));
}

/**
 * Dónde se para el orbe (centro) para presentar `objetivo` sin tapar la `columna` de contenido.
 * Prefiere la izquierda; si no cabe, la derecha; si en ninguna cabe ni chico, devuelve 'tarima' (celular).
 * `techo` y `piso` = franja visible (debajo de la barra de arriba y encima del pie).
 */
export function puntoPresentador(
  objetivo: Caja, columna: Caja, lado: number,
  pantalla: { w: number; h: number; techo: number; piso: number }, margen = 24,
): { modo: 'lado'; x: number; y: number; lado: number } | { modo: 'tarima' } {
  if (pantalla.w < ANCHO_LADO) return { modo: 'tarima' };
  const minimo = Math.round(lado * 0.72);
  const izq = columna.left - margen * 2;
  const der = pantalla.w - (columna.left + columna.width) - margen * 2;
  const cy = objetivo.top + objetivo.height / 2;
  const enY = (l: number) => Math.min(pantalla.piso - l / 2 - 8, Math.max(pantalla.techo + l / 2, cy));
  if (izq >= minimo || der >= minimo) {
    const aLaIzq = izq >= minimo && (izq >= der || izq >= lado);
    const l = Math.min(lado, aLaIzq ? izq : der);
    const x = aLaIzq ? columna.left - margen - l / 2 : columna.left + columna.width + margen + l / 2;
    return { modo: 'lado', x, y: enY(l), lado: l };
  }
  return { modo: 'tarima' };
}

/** En la tarima: el orbe se corre un poquito hacia donde está lo que explica (±18 px), sin salirse. */
export function xEnTarima(objetivoCx: number, ancho: number, lado: number, margen = 16): number {
  const base = margen + lado / 2;
  const inclina = Math.max(-1, Math.min(1, (objetivoCx / ancho - 0.5) * 2)) * 18;
  return Math.max(lado / 2 + 4, base + inclina);
}

/** La caja que junta varias (la columna de contenido). Pura. */
export function unir(cajas: Caja[]): Caja | null {
  const v = cajas.filter((c) => c.width > 0 && c.height > 0);
  if (!v.length) return null;
  const l = Math.min(...v.map((c) => c.left));
  const t = Math.min(...v.map((c) => c.top));
  const r = Math.max(...v.map((c) => c.left + c.width));
  const b = Math.max(...v.map((c) => c.top + c.height));
  return { left: l, top: t, width: r - l, height: b - t };
}

// ── A dónde miran los ojos (pantalla, px). null = miran al cursor o pasean solos. ──
let mira: { x: number; y: number } | null = null;
export function mirarA(p: { x: number; y: number } | null) { mira = p; }
export function miradaActual() { return mira; }

// ── Quién manda al orbe mientras habla: la Respuesta (con su guion) o, si no hay, la escena. ──
let respuestas = 0;
export function respuestaMontada(): () => void { respuestas += 1; return () => { respuestas -= 1; }; }
export function hayRespuesta() { return respuestas > 0; }
