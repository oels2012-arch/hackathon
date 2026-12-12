/**
 * Columnas (día por día / hora por hora). Sin foco, la más alta se resalta.
 * T-044 · Con `resaltar` en algún punto ("¿cuánto vendí ayer?"): ese día va encendido con su cifra y los demás tenues.
 * T-049 · Se ARMA como motion graphics (CSS en el compositor): la base se traza de izquierda a derecha, las
 * columnas crecen una tras otra con rebote, la protagonista se enciende con su brillo y su cifra cuenta.
 * `retraso` = cuándo empieza (s desde que se monta). Al salir (data-fase="sale" arriba) se encogen a la base.
 */
import type { CSSProperties } from 'react';
import { formatear } from './Cifra';
import { NumeroQueCuenta } from './Cuenta';

export interface PuntoGrafica { etiqueta: string; valor: number; resaltar?: boolean }

interface Props {
  puntos: PuntoGrafica[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
  retraso?: number;
}

/** Escalón entre columnas (s). */
const PASO = 0.07;

export function Columnas({ puntos, unidad, moneda, titulo, retraso = 0 }: Props) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const foco = puntos.some((p) => p.resaltar);
  const iMax = puntos.findIndex((p) => p.valor === max);
  const n = puntos.length;
  // La cifra de la protagonista cuenta cuando su columna ya llegó arriba.
  const tCifra = retraso + 0.25 + n * PASO + 0.35;
  return (
    <figure className={`columnas${foco ? ' columnas--foco' : ''}`} style={{ '--t0': `${retraso}s`, '--n': n } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="columnas__lista" style={{ '--n': n } as CSSProperties}>
        {puntos.map((p, i) => {
          const protagonista = foco ? Boolean(p.resaltar) : i === iMax && p.valor > 0;
          const marca = protagonista ? (foco ? ' es-foco' : ' es-max') : '';
          return (
            <li key={`${p.etiqueta}-${i}`} className={`columnas__col${marca}`} style={{ '--k': p.valor / max, '--i': i } as CSSProperties}>
              <span className="columnas__valor" aria-hidden="true">
                {p.valor ? (protagonista
                  ? <NumeroQueCuenta valor={p.valor} retraso={tCifra} ms={900} formato={(x) => formatear(x, unidad, moneda)} entero paso={unidad === 'dinero' ? 100 : 1} />
                  : formatear(p.valor, unidad, moneda)) : ''}
              </span>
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
