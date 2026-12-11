/** Columnas (día por día / hora por hora). La más alta se resalta. */
import type { CSSProperties } from 'react';
import { formatear } from './Cifra';

interface Props {
  puntos: { etiqueta: string; valor: number }[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
}

export function Columnas({ puntos, unidad, moneda, titulo }: Props) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const iMax = puntos.findIndex((p) => p.valor === max);
  return (
    <figure className="columnas">
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="columnas__lista" style={{ '--n': puntos.length } as CSSProperties}>
        {puntos.map((p, i) => (
          <li key={`${p.etiqueta}-${i}`} className={`columnas__col${i === iMax && p.valor > 0 ? ' es-max' : ''}`} style={{ '--k': p.valor / max, '--i': i } as CSSProperties}>
            <span className="columnas__valor" aria-hidden="true">{p.valor ? formatear(p.valor, unidad, moneda) : ''}</span>
            <span className="columnas__barra" aria-hidden="true" />
            <span className="columnas__etiqueta">{p.etiqueta}</span>
            <span className="visually-hidden">{`${p.etiqueta}: ${formatear(p.valor, unidad, moneda)}`}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
