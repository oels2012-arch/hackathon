/**
 * T-052 · Comparación contra el periodo anterior: dos barras, una arriba de la otra (ahora encendido, antes tenue),
 * con la diferencia al final. Se lee de un vistazo si subió o bajó, y cuánto.
 */
import type { CSSProperties } from 'react';
import { cambio } from '../palabras';
import { Barras } from './Barras';

interface Props {
  actual: number;
  anterior: number;
  /** "vs. semana pasada" → "Semana pasada". */
  etiqueta: string;
  unidad: 'dinero' | 'numero';
  moneda?: string;
  invertir?: boolean;
  retraso?: number;
  titulo: string;
  foco?: string;
}

/** "vs. semana pasada" → ["Esta semana", "Semana pasada"]. */
export function nombresDelPar(etiqueta: string): [string, string] {
  const antes = etiqueta.replace(/^vs\.?\s*/i, '').replace(/\s*\(.*\)$/, '').trim();
  const A = antes.charAt(0).toUpperCase() + antes.slice(1);
  if (/semana pasada/i.test(antes)) return ['Esta semana', A];
  if (/mes pasado/i.test(antes)) return ['Este mes', A];
  if (/^ayer/i.test(antes)) return ['Hoy', A];
  const dia = /^el (\w+) anterior/i.exec(antes);
  if (dia) return [`Este ${dia[1]}`, A];
  if (/mismo d[ií]a/i.test(antes)) return ['Hoy', 'El mismo día, semana pasada'];
  return ['Ahora', A || 'Antes'];
}

export function Par({ actual, anterior, etiqueta, unidad, moneda, invertir, retraso = 0, titulo, foco }: Props) {
  const [ahora, antes] = nombresDelPar(etiqueta);
  const pct = cambio(actual, anterior);
  const bueno = pct !== null && (invertir ? pct < 0 : pct > 0);
  return (
    <div className="par" style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <Barras grande titulo={titulo} unidad={unidad} moneda={moneda} retraso={retraso} foco={foco}
        tope={Math.max(actual, anterior, 1)}
        puntos={[{ etiqueta: ahora, valor: actual, resaltar: true }, { etiqueta: antes, valor: anterior }]} />
      {pct !== null && pct !== 0 && (
        <p className={`par__cambio armado__pieza ${bueno ? 'sube' : 'baja'}`} style={{ '--t': `${(retraso + 0.9).toFixed(3)}s` } as CSSProperties}>
          <svg viewBox="0 0 24 24" aria-hidden="true" data-dir={pct > 0 ? 'sube' : 'baja'}><path d="M12 19 V5 M5 12 L12 5 L19 12" /></svg>
          {Math.abs(pct)}% {pct > 0 ? 'más' : 'menos'}
        </p>
      )}
    </div>
  );
}
