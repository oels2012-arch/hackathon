/**
 * T-052 · Serie larga en el tiempo (el mes día por día): área con su línea de 2 px. Una barra por día ya no se lee
 * con 25 días; el área enseña la forma (subidas, días flojos) y el mejor día lleva su cifra directa.
 * - Al pasar el cursor / el dedo / el foco por un día: una guía vertical y su cifra arriba (tooltip sin caja).
 * - Con `onElegir`, tocar un día lo abre (sus citas).
 * - Se arma: la línea se DIBUJA de izquierda a derecha y el área sube detrás. `foco` = el día que se explica.
 */
import { useState, type CSSProperties } from 'react';
import { formatear } from './Cifra';
import type { PuntoGrafica } from './Columnas';

interface Props {
  puntos: PuntoGrafica[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
  retraso?: number;
  foco?: string;
  onElegir?: (i: number) => void;
  elegido?: number | null;
  accion?: string;
}

const W = 1000;
const H = 300;

export function Area({ puntos, unidad, moneda, titulo, retraso = 0, foco, onElegir, elegido, accion = 'ver el detalle' }: Props) {
  const [encima, setEncima] = useState<number | null>(null);
  const n = puntos.length;
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const iMax = puntos.findIndex((p) => p.valor === max);
  const x = (i: number) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * H * 0.86;
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.valor).toFixed(1)}`).join(' ');
  const area = `${linea} L${W} ${H} L0 ${H} Z`;
  const iFoco = foco ? puntos.findIndex((p) => p.etiqueta === foco) : -1;
  const visto = encima ?? (iFoco >= 0 ? iFoco : elegido ?? null);
  const cada = Math.ceil(n / 7);

  return (
    <figure className={`area${iFoco >= 0 ? ' area--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <div className="area__lienzo">
        <svg className="area__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="area__relleno" d={area} />
          <path className="area__linea" d={linea} pathLength={1} />
        </svg>
        {/* El mejor día lleva su cifra directa (etiqueta selectiva, no un número en cada punto). */}
        {visto === null && (
          <span className="area__dato es-max" style={{ '--x': x(iMax) / W, '--y': y(max) / H } as CSSProperties} aria-hidden="true">
            {formatear(max, unidad, moneda)}
          </span>
        )}
        {visto !== null && (
          <>
            <span className="area__guia" style={{ '--x': x(visto) / W } as CSSProperties} aria-hidden="true" />
            <span className="area__punto" style={{ '--x': x(visto) / W, '--y': y(puntos[visto]!.valor) / H } as CSSProperties} aria-hidden="true" />
            <span className="area__dato" style={{ '--x': x(visto) / W, '--y': y(puntos[visto]!.valor) / H } as CSSProperties} aria-hidden="true">
              {formatear(puntos[visto]!.valor, unidad, moneda)}<span className="area__cuando">{puntos[visto]!.etiqueta}</span>
            </span>
          </>
        )}
        {/* Zonas de toque más grandes que la marca: una franja por día. */}
        <ol className="area__zonas" style={{ '--n': n } as CSSProperties} onMouseLeave={() => setEncima(null)}>
          {puntos.map((p, i) => {
            const lector = `${p.etiqueta}: ${formatear(p.valor, unidad, moneda)}`;
            return (
              <li key={`${p.etiqueta}-${i}`}>
                {onElegir ? (
                  <button type="button" className="area__zona" onMouseEnter={() => setEncima(i)} onFocus={() => setEncima(i)} onBlur={() => setEncima(null)} onClick={() => onElegir(i)} aria-pressed={elegido === i} aria-label={`${lector}. Toca para ${accion}.`} />
                ) : (
                  <span className="area__zona" onMouseEnter={() => setEncima(i)}><span className="visually-hidden">{lector}</span></span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <ol className="area__eje" aria-hidden="true">
        {puntos.map((p, i) => (i % cada === 0 || i === n - 1 ? <li key={i} style={{ '--x': x(i) / W } as CSSProperties}>{p.etiqueta}</li> : null))}
      </ol>
    </figure>
  );
}
