/** Barras horizontales ordenadas (por persona, por servicio). Etiqueta y valor siempre legibles. */
import type { CSSProperties } from 'react';
import { formatear } from './Cifra';

interface Props {
  puntos: { etiqueta: string; valor: number }[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
  grande?: boolean;
}

export function Barras({ puntos, unidad, moneda, titulo, grande }: Props) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  return (
    <figure className={`barras${grande ? ' barras--grande' : ''}`}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="barras__lista">
        {puntos.map((p, i) => (
          <li key={p.etiqueta} className="barras__fila" style={{ '--i': i } as CSSProperties}>
            <span className="barras__etiqueta">{p.etiqueta}</span>
            <span className="barras__pista">
              <span className="barras__barra" style={{ '--k': p.valor / max } as CSSProperties} />
            </span>
            <span className="barras__valor">{formatear(p.valor, unidad, moneda)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
