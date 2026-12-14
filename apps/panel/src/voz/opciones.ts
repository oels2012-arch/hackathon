/**
 * Voz que actúa (Eddy, 14 dic) · "Cuando el asistente pregunta algo, sí pon la opción de picarle, pero también si le
 * contestas con la voz, que haga el cambio que te preguntó."
 *
 * Cuando en pantalla hay opciones para picar (las preguntas de ejemplo, los botones de una pregunta), decir
 * "la primera", "el segundo", "la de ventas" o el texto de la opción elige ESA opción, igual que picarla.
 * Pura: sin pantalla ni red (la prueba test/voz-actua.test.ts).
 */
import { normalizar } from './normalizar';

const ORDINALES: [RegExp, number][] = [
  [/\bprimer[oa]?\b/, 0],
  [/\bsegund[oa]\b/, 1],
  [/\btercer[oa]?\b/, 2],
  [/\bcuart[oa]\b/, 3],
  [/\bultim[oa]\b/, -1],
];
const RELLENO = new Set(['la', 'el', 'lo', 'los', 'las', 'de', 'del', 'que', 'a', 'en', 'y', 'mi', 'mis', 'tu', 'tus', 'me', 'por', 'para', 'con', 'una', 'un', 'opcion', 'esa', 'ese', 'esta', 'este', 'quiero', 'dame', 'pon', 'ponme', 'si']);

const palabrasDe = (s: string) => normalizar(s).replace(/[¿?¡!.,;:]/g, ' ').split(/\s+/).filter((w) => w && !RELLENO.has(w));

/**
 * El índice de la opción que se eligió hablando (o null si lo dicho no elige ninguna).
 * - Ordinal en una frase corta: "la primera", "el segundo", "la última", "la 2".
 * - El texto de la opción (o casi todo): "¿cuánto vendí hoy?" cuando esa es una de las opciones.
 * - Una palabra que solo tiene UNA opción: "la de ventas".
 */
export function elegirOpcion(texto: string, opciones: string[]): number | null {
  if (!opciones.length) return null;
  const n = normalizar(texto ?? '').replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) return null;
  const corta = n.split(' ').length <= 4;
  if (corta) {
    // "La 2", "la opción 3", "el número 1".
    const num = n.match(/^(?:la|el)? ?(?:opcion|numero)? ?(\d)$/);
    if (num) { const i = Number(num[1]) - 1; if (i >= 0 && i < opciones.length) return i; }
    for (const [re, k] of ORDINALES) {
      if (!re.test(n)) continue;
      const i = k < 0 ? opciones.length - 1 : k;
      if (i < opciones.length) return i;
    }
  }
  const dichas = palabrasDe(texto);
  if (!dichas.length) return null;
  // Lo dicho cubre casi toda una opción (o la opción cubre casi todo lo dicho).
  let mejor: { i: number; p: number } | null = null;
  opciones.forEach((o, i) => {
    const suyas = palabrasDe(o);
    if (!suyas.length) return;
    const comunes = suyas.filter((w) => dichas.includes(w)).length;
    const p = Math.min(comunes / suyas.length, comunes / dichas.length);
    if (p >= 0.75 && (!mejor || p > mejor.p)) mejor = { i, p };
  });
  if (mejor) return (mejor as { i: number }).i;
  // "La de ventas": una palabra que aparece en una sola opción.
  if (corta && /^(?:la|el|lo) de\b/.test(n)) {
    const clave = dichas.filter((w) => w.length >= 4);
    const con = opciones.map((o, i) => ({ i, ok: clave.some((w) => palabrasDe(o).some((x) => x.startsWith(w) || w.startsWith(x))) })).filter((x) => x.ok);
    if (con.length === 1) return con[0]!.i;
  }
  return null;
}
