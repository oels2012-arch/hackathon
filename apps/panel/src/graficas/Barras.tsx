/**
 * Barras horizontales ordenadas (por persona, por servicio). Etiqueta y valor siempre legibles.
 * T-044 · Con `resaltar` en algún punto, esa barra va encendida y las demás tenues (si no, la primera).
 * T-049 · Se ARMA (CSS en el compositor): cada pista se traza, la barra crece con rebote y su cifra cuenta;
 * renglón tras renglón. `retraso` = cuándo empieza (s). Al salir (data-fase="sale" arriba) se recogen.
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
}

/** Escalón entre renglones (s). */
const PASO = 0.11;

export function Barras({ puntos, unidad, moneda, titulo, grande, retraso = 0 }: Props) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const foco = puntos.some((p) => p.resaltar);
  return (
    <figure className={`barras${grande ? ' barras--grande' : ''}${foco ? ' barras--foco' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="barras__lista">
        {puntos.map((p, i) => (
          <li key={p.etiqueta} className={`barras__fila${p.resaltar ? ' es-foco' : ''}`} style={{ '--i': i } as CSSProperties}>
            <span className="barras__etiqueta">{p.etiqueta}</span>
            <span className="barras__pista">
              <span className="barras__barra" style={{ '--k': p.valor / max } as CSSProperties} />
            </span>
            <span className="barras__valor">
              <NumeroQueCuenta valor={p.valor} retraso={retraso + 0.2 + i * PASO} ms={900} formato={(x) => formatear(x, unidad, moneda)} entero paso={unidad === 'dinero' ? 100 : 1} />
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
