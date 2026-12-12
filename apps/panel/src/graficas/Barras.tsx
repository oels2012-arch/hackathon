/**
 * Barras horizontales ordenadas (por persona, por servicio). Etiqueta y valor siempre legibles.
 * T-044 · Con `resaltar` en algún punto, esa barra va encendida y las demás tenues (si no, la primera).
 * T-049 · Se ARMA (CSS en el compositor): cada pista se traza, la barra crece con rebote y su cifra cuenta;
 * renglón tras renglón. `retraso` = cuándo empieza (s). Al salir (data-fase="sale" arriba) se recogen.
 * T-052 · Se tocan: con `onElegir`, cada renglón es un botón (abre la ficha de esa persona o servicio).
 * `foco` = lo que el asistente está explicando (se enciende y lo demás baja). `tope` fija el 100 % (porcentajes).
 */
import type { CSSProperties } from 'react';
import { formatear } from './Cifra';
import { NumeroQueCuenta } from './Cuenta';
import type { PuntoGrafica } from './Columnas';

interface Props {
  puntos: PuntoGrafica[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
  grande?: boolean;
  retraso?: number;
  /** Valor que llena la pista (100 para porcentajes). Sin él, el más alto. */
  tope?: number;
  /** Sufijo del valor ("%"). */
  sufijo?: string;
  foco?: string;
  onElegir?: (i: number) => void;
  elegido?: number | null;
}

/** Escalón entre renglones (s). */
const PASO = 0.11;

export function Barras({ puntos, unidad, moneda, titulo, grande, retraso = 0, tope, sufijo = '', foco, onElegir, elegido }: Props) {
  const max = tope ?? Math.max(1, ...puntos.map((p) => p.valor));
  const marcado = puntos.some((p) => p.resaltar);
  const explica = foco ? puntos.some((p) => p.etiqueta === foco) : false;
  return (
    <figure className={`barras${grande ? ' barras--grande' : ''}${marcado ? ' barras--foco' : ''}${explica ? ' barras--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="barras__lista">
        {puntos.map((p, i) => {
          const contenido = (
            <>
              <span className="barras__etiqueta">{p.etiqueta.replace(/\s*\(%\)$/, '')}</span>
              <span className="barras__pista">
                <span className="barras__barra" style={{ '--k': Math.min(1, p.valor / max) } as CSSProperties} />
              </span>
              <span className="barras__valor">
                <NumeroQueCuenta valor={p.valor} retraso={retraso + 0.2 + i * PASO} ms={900} formato={(x) => `${formatear(x, unidad, moneda)}${sufijo}`} entero paso={unidad === 'dinero' ? 100 : 1} />
              </span>
            </>
          );
          const clase = `barras__fila${p.resaltar ? ' es-foco' : ''}${explica && p.etiqueta === foco ? ' es-explica' : ''}${elegido === i ? ' es-elegido' : ''}`;
          return (
            <li key={p.etiqueta} className={clase} style={{ '--i': i } as CSSProperties}>
              {onElegir ? (
                <button type="button" className="barras__boton" onClick={() => onElegir(i)} aria-expanded={elegido === i}>{contenido}</button>
              ) : contenido}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
