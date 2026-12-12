/**
 * T-052 · "Cuando te explica algo, que se resalte la parte que está explicando."
 * Mientras el asistente HABLA, la respuesta sigue lo que dice por tiempos aproximados:
 *   frase → dato principal → los elementos del gráfico que nombra (en el orden en que los dice) o, si no nombra
 *   ninguno, el protagonista (el resaltado, el más alto o la primera fila).
 * Cuando deja de hablar, nada queda resaltado. Sin cajas: la parte se enciende (color + brillo) y lo demás baja.
 */
import { useEffect, useMemo, useState } from 'react';

export type ParteExplicada = 'frase' | 'dato' | 'grafico';
export interface Explicando { parte: ParteExplicada; /** Etiqueta del elemento del gráfico/tabla que se está diciendo. */ foco?: string }

/** Cuánto dura cada paso (ms). La voz dice ~2.5 palabras por segundo: una frase corta ≈ 1.6 s. */
export const PASO_MS = { frase: 1700, dato: 1500, elemento: 1400 } as const;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Las etiquetas que nombra el texto, en el orden en que aparecen (por nombre completo o de pila). */
export function etiquetasDichas(dicho: string, etiquetas: string[]): string[] {
  const t = norm(dicho);
  return etiquetas
    .map((e) => {
      const limpia = norm(e.replace(/\s*\([^)]*\)\s*$/, ''));
      let i = t.indexOf(limpia);
      const pila = limpia.split(' ')[0]!;
      if (i < 0 && pila.length >= 4) i = t.search(new RegExp(`\\b${pila.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
      return { e, i };
    })
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.e)
    .filter((e, k, arr) => arr.indexOf(e) === k);
}

/** La secuencia de pasos de una explicación. Pura (la prueba test/t052-datos-vivos.test.ts). */
export function pasosDeExplicacion(o: { conDato: boolean; etiquetas: string[]; dicho: string; protagonista?: string }): Explicando[] {
  const pasos: Explicando[] = [{ parte: 'frase' }];
  if (o.conDato) pasos.push({ parte: 'dato' });
  const dichas = etiquetasDichas(o.dicho, o.etiquetas);
  const focos = dichas.length ? dichas.slice(0, 6) : o.protagonista ? [o.protagonista] : [];
  if (focos.length) focos.forEach((f) => pasos.push({ parte: 'grafico', foco: f }));
  else if (o.etiquetas.length) pasos.push({ parte: 'grafico' });
  return pasos;
}

/** Estado `explicando` de la respuesta mientras `hablando` es true. */
export function useExplicando(hablando: boolean, o: { conDato: boolean; etiquetas: string[]; dicho: string; protagonista?: string }): Explicando | null {
  const clave = `${o.conDato}|${o.etiquetas.join('¦')}|${o.dicho}|${o.protagonista ?? ''}`;
  const pasos = useMemo(() => pasosDeExplicacion(o), [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  const [k, setK] = useState(-1);
  useEffect(() => {
    if (!hablando) { setK(-1); return; }
    setK(0);
    const ts: ReturnType<typeof setTimeout>[] = [];
    let t = 0;
    pasos.forEach((p, i) => {
      if (i > 0) ts.push(setTimeout(() => setK(i), t));
      t += p.parte === 'frase' ? PASO_MS.frase : p.parte === 'dato' ? PASO_MS.dato : PASO_MS.elemento;
    });
    return () => ts.forEach(clearTimeout);
  }, [hablando, pasos]);
  return k >= 0 ? pasos[Math.min(k, pasos.length - 1)]! : null;
}
