/**
 * Columnas (día por día / hora por hora). Sin foco, la más alta se resalta.
 * T-044 · Con `resaltar` en algún punto ("¿cuánto vendí ayer?"): ese día va encendido con su cifra y los demás tenues.
 * T-049 · Se ARMA como motion graphics (CSS en el compositor): la base se traza de izquierda a derecha, las
 * columnas crecen una tras otra con rebote, la protagonista se enciende con su brillo y su cifra cuenta.
 * `retraso` = cuándo empieza (s desde que se monta). Al salir (data-fase="sale" arriba) se encogen a la base.
 * T-052 · Se tocan: con `onElegir`, cada columna es un botón (tocar un día muestra sus citas); al pasar el cursor o
 * el foco, la columna enseña su cifra. `foco` = la que el asistente está explicando.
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
  foco?: string;
  onElegir?: (i: number) => void;
  elegido?: number | null;
  /** Texto para lectores de pantalla de qué hace el toque ("ver sus citas"). */
  accion?: string;
}

/** Escalón entre columnas (s). */
const PASO = 0.07;

export function Columnas({ puntos, unidad, moneda, titulo, retraso = 0, foco, onElegir, elegido, accion = 'ver el detalle' }: Props) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const marcado = puntos.some((p) => p.resaltar);
  const iMax = puntos.findIndex((p) => p.valor === max);
  const explica = foco ? puntos.some((p) => p.etiqueta === foco) : false;
  const n = puntos.length;
  // La cifra de la protagonista cuenta cuando su columna ya llegó arriba.
  const tCifra = retraso + 0.25 + n * PASO + 0.35;
  return (
    <figure className={`columnas${marcado ? ' columnas--foco' : ''}${explica ? ' columnas--explica' : ''}${onElegir ? ' columnas--tocables' : ''}`} style={{ '--t0': `${retraso}s`, '--n': n } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="columnas__lista" style={{ '--n': n } as CSSProperties}>
        {puntos.map((p, i) => {
          const protagonista = marcado ? Boolean(p.resaltar) : i === iMax && p.valor > 0;
          const marca = `${protagonista ? (marcado ? ' es-foco' : ' es-max') : ''}${explica && p.etiqueta === foco ? ' es-explica' : ''}${elegido === i ? ' es-elegido' : ''}`;
          const lector = `${p.etiqueta}: ${formatear(p.valor, unidad, moneda)}${p.resaltar ? ' (el que preguntaste)' : ''}`;
          const contenido = (
            <>
              <span className="columnas__valor" aria-hidden="true">
                {p.valor ? (protagonista
                  ? <NumeroQueCuenta valor={p.valor} retraso={tCifra} ms={900} formato={(x) => formatear(x, unidad, moneda)} entero paso={unidad === 'dinero' ? 100 : 1} />
                  : formatear(p.valor, unidad, moneda)) : ''}
              </span>
              <span className="columnas__barra" aria-hidden="true" />
              <span className="columnas__etiqueta" aria-hidden={onElegir ? true : undefined}>{p.etiqueta}</span>
            </>
          );
          return (
            <li key={`${p.etiqueta}-${i}`} className={`columnas__col${marca}`} style={{ '--k': p.valor / max, '--i': i } as CSSProperties}>
              {onElegir ? (
                <button type="button" className="columnas__boton" onClick={() => onElegir(i)} aria-pressed={elegido === i} aria-label={`${lector}. Toca para ${accion}.`}>{contenido}</button>
              ) : (
                <>
                  {contenido}
                  <span className="visually-hidden">{lector}</span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
