/**
 * Forma "antes-ahora" · Comparación contra el periodo anterior como un PASO: el antes (tenue) → flecha que se
 * traza → el ahora, grande, que RUEDA desde el número de antes hasta el de ahora. Debajo, cuánto cambió (insight).
 * En celular va de arriba hacia abajo (la flecha apunta hacia abajo); en escritorio, de izquierda a derecha.
 * Orbe: el número de ahora lleva `data-orbe-dato` (el orbe se pone a su lado cuando lo explica).
 */
import type { CSSProperties } from 'react';
import { cambio } from '../../palabras';
import { formatear } from '../../graficas/Cifra';
import { NumeroQueCuenta } from '../../graficas/Cuenta';
import { nombresDelPar } from '../../graficas/Par';

interface Props {
  actual: number;
  anterior: number;
  etiqueta: string;
  unidad: 'dinero' | 'numero' | 'porcentaje';
  moneda?: string;
  invertir?: boolean;
  titulo: string;
  retraso?: number;
}

export function AntesAhora({ actual, anterior, etiqueta, unidad, moneda, invertir, titulo, retraso = 0 }: Props) {
  const [ahora, antes] = nombresDelPar(etiqueta);
  const pct = unidad === 'porcentaje' ? null : cambio(actual, anterior);
  const diff = actual - anterior;
  const bueno = invertir ? diff < 0 : diff > 0;
  const f = (x: number) => formatear(x, unidad, moneda);
  const t = (s: number) => ({ '--t': `${(retraso + s).toFixed(3)}s` }) as CSSProperties;
  const cuanto = unidad === 'porcentaje'
    ? `${Math.abs(Math.round(diff))} puntos ${diff > 0 ? 'más' : 'menos'}`
    : pct !== null && pct !== 0 ? `${Math.abs(pct)}% ${diff > 0 ? 'más' : 'menos'}` : diff !== 0 ? `${f(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'}` : 'Igual que antes';
  return (
    <figure className="antes-ahora" style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}: {antes} {f(anterior)}, {ahora} {f(actual)}</figcaption>
      <div className="antes-ahora__paso" aria-hidden="true">
        <div className="antes-ahora__lado antes-ahora__lado--antes armado__pieza" style={t(0)}>
          <span className="antes-ahora__cuando">{antes}</span>
          <span className="antes-ahora__num">{f(anterior)}</span>
        </div>
        <svg className="antes-ahora__flecha" viewBox="0 0 120 24" style={t(0.35)}>
          <path className="antes-ahora__asta" d="M4 12 H112" pathLength={1} />
          <path className="antes-ahora__punta" d="M100 3 L114 12 L100 21" pathLength={1} />
        </svg>
        <div className="antes-ahora__lado antes-ahora__lado--ahora respuesta__dato armado__pieza" style={t(0.55)}>
          <span className="antes-ahora__cuando">{ahora}</span>
          <span className="antes-ahora__num antes-ahora__num--ahora" data-orbe-dato>
            {/* El número RUEDA desde el de antes hasta el de ahora. */}
            <NumeroQueCuenta valor={actual} desde={anterior} retraso={retraso + 0.7} ms={1300} formato={f} entero paso={unidad === 'dinero' ? 100 : 1} />
          </span>
        </div>
      </div>
      <p className={`antes-ahora__cambio armado__pieza${diff === 0 ? '' : bueno ? ' sube' : ' baja'}`} style={t(1.6)}>
        {diff !== 0 && <svg viewBox="0 0 24 24" aria-hidden="true" data-dir={diff > 0 ? 'sube' : 'baja'}><path d="M12 19 V5 M5 12 L12 5 L19 12" /></svg>}
        {cuanto}
      </p>
    </figure>
  );
}
