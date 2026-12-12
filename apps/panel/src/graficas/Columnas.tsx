/**
 * Columnas (día por día / hora por hora). Sin foco, la más alta se resalta.
 * T-044 · Con `resaltar` en algún punto ("¿cuánto vendí ayer?"): ese día va encendido con su cifra y los demás tenues.
 */
import type { CSSProperties } from 'react';
import { formatear } from './Cifra';

export interface PuntoGrafica { etiqueta: string; valor: number; resaltar?: boolean }

interface Props {
  puntos: PuntoGrafica[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
}

export function Columnas({ puntos, unidad, moneda, titulo }: Props) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const foco = puntos.some((p) => p.resaltar);
  const iMax = puntos.findIndex((p) => p.valor === max);
  return (
    <figure className={`columnas${foco ? ' columnas--foco' : ''}`}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="columnas__lista" style={{ '--n': puntos.length } as CSSProperties}>
        {puntos.map((p, i) => {
          const marca = foco ? (p.resaltar ? ' es-foco' : '') : i === iMax && p.valor > 0 ? ' es-max' : '';
          return (
            <li key={`${p.etiqueta}-${i}`} className={`columnas__col${marca}`} style={{ '--k': p.valor / max, '--i': i } as CSSProperties}>
              <span className="columnas__valor" aria-hidden="true">{p.valor ? formatear(p.valor, unidad, moneda) : ''}</span>
              <span className="columnas__barra" aria-hidden="true" />
              <span className="columnas__etiqueta">{p.etiqueta}</span>
              <span className="visually-hidden">{`${p.etiqueta}: ${formatear(p.valor, unidad, moneda)}${p.resaltar ? ' (el que preguntaste)' : ''}`}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
