import { cambio, dinero, numero } from '../palabras';
import { useConteo } from './movimiento';

interface Props {
  valor: number;
  unidad: 'dinero' | 'numero' | 'porcentaje';
  moneda?: string;
  comparacion?: { valor: number; etiqueta: string };
  /** Si subir es malo (p. ej. cancelaciones). */
  invertir?: boolean;
}

export function formatear(v: number, unidad: Props['unidad'], moneda?: string) {
  if (unidad === 'dinero') return dinero(Math.round(v), moneda);
  if (unidad === 'porcentaje') return `${Math.round(v)}%`;
  return numero(Math.round(v));
}

export function Cifra({ valor, unidad, moneda, comparacion, invertir }: Props) {
  const x = useConteo(valor);
  const pct = comparacion ? cambio(valor, comparacion.valor) : null;
  const bueno = pct !== null && (invertir ? pct < 0 : pct > 0);
  return (
    <div className="cifra">
      <p className="cifra__valor" aria-label={formatear(valor, unidad, moneda)}>
        <span aria-hidden="true">{formatear(x, unidad, moneda)}</span>
      </p>
      {comparacion && (
        <p className="cifra__comparacion">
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
