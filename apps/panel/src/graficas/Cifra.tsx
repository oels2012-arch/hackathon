import type { CSSProperties } from 'react';
import { cambio, dinero, numero } from '../palabras';
import { NumeroQueCuenta } from './Cuenta';

interface Props {
  valor: number;
  unidad: 'dinero' | 'numero' | 'porcentaje';
  moneda?: string;
  comparacion?: { valor: number; etiqueta: string };
  /** Si subir es malo (p. ej. cancelaciones). */
  invertir?: boolean;
  /** T-049 · Cuándo empieza a armarse (s desde que se monta). */
  retraso?: number;
}

export function formatear(v: number, unidad: Props['unidad'], moneda?: string) {
  if (unidad === 'dinero') return dinero(Math.round(v), moneda);
  if (unidad === 'porcentaje') return `${Math.round(v)}%`;
  return numero(Math.round(v));
}

/**
 * Cifra protagonista. T-049: sube desde su máscara con rebote mientras cuenta (sin re-pintar React en cada
 * cuadro); luego la comparación sube como un renglón.
 */
export function Cifra({ valor, unidad, moneda, comparacion, invertir, retraso = 0 }: Props) {
  const pct = comparacion ? cambio(valor, comparacion.valor) : null;
  const bueno = pct !== null && (invertir ? pct < 0 : pct > 0);
  const t = (s: number) => ({ '--t': `${s.toFixed(3)}s`, '--s': '0s' }) as CSSProperties;
  return (
    <div className="cifra">
      <p className="cifra__valor" aria-label={formatear(valor, unidad, moneda)}>
        <span className="armado__mascara armado__mascara--cifra" aria-hidden="true">
          <span className="armado__palabra armado__palabra--cifra" style={t(retraso)}>
            <NumeroQueCuenta valor={valor} retraso={retraso} ms={1100} formato={(x) => formatear(x, unidad, moneda)} entero paso={unidad === 'dinero' ? 100 : 1} />
          </span>
        </span>
      </p>
      {comparacion && (
        <p className="cifra__comparacion armado__pieza" style={t(retraso + 0.7)}>
          {pct !== null && pct !== 0 && (
            <strong className={bueno ? 'sube' : 'baja'}>
              {pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%
            </strong>
          )}{' '}
          {comparacion.etiqueta} ({formatear(comparacion.valor, unidad, moneda)})
        </p>
      )}
    </div>
  );
}
