/**
 * Forma "linea" · Tendencia: línea de 2 px con su área suave y el PUNTO FINAL que late (dónde vas ahora).
 * Etiquetas selectivas (dataviz): solo el último valor y el más alto llevan cifra; las demás se leen al pasar el
 * cursor / el dedo / el foco (guía vertical + cifra, sin caja). Con `onElegir`, tocar un día lo abre.
 * Orbe: el punto que se está explicando lleva `es-explica` (el orbe se pone a su lado).
 * Se arma: la línea se DIBUJA de izquierda a derecha (clip), el área sube detrás y el punto final aparece y late.
 */
import { useState, type CSSProperties } from 'react';
import { formatear } from '../../graficas/Cifra';
import type { PuntoGrafica } from '../../graficas/Columnas';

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
const limpia = (e: string) => e.replace(/\s*\(va\)$/i, '');

export function Linea({ puntos, unidad, moneda, titulo, retraso = 0, foco, onElegir, elegido, accion = 'ver el detalle' }: Props) {
  const [encima, setEncima] = useState<number | null>(null);
  const n = puntos.length;
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const iMax = puntos.findIndex((p) => p.valor === max);
  const fin = n - 1;
  // Un poco de aire a los lados para que el punto final y su cifra no queden fuera.
  const x = (i: number) => (n === 1 ? W / 2 : 30 + (i / (n - 1)) * (W - 60));
  const y = (v: number) => H - (v / max) * H * 0.8;
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.valor).toFixed(1)}`).join(' ');
  const area = `${linea} L${x(fin).toFixed(1)} ${H} L${x(0).toFixed(1)} ${H} Z`;
  const iFoco = foco ? puntos.findIndex((p) => p.etiqueta === foco) : -1;
  const visto = encima ?? (iFoco >= 0 ? iFoco : elegido ?? null);
  const cada = Math.max(1, Math.ceil(n / 6));
  const pos = (i: number) => ({ '--x': x(i) / W, '--y': y(puntos[i]!.valor) / H }) as CSSProperties;
  const sube = n > 1 && puntos[fin]!.valor >= puntos[fin - 1]!.valor;

  return (
    <figure className={`linea${iFoco >= 0 ? ' linea--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <div className="linea__lienzo">
        <svg className="linea__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="linea__relleno" d={area} />
          <path className="linea__trazo" d={linea} />
        </svg>
        {/* El punto final: dónde vas ahora. Late suave (se apaga con prefers-reduced-motion). */}
        <span className={`linea__ahora${sube ? ' sube' : ' baja'}`} style={pos(fin)} aria-hidden="true" />
        {visto === null && (
          <>
            {/* Dónde vas: arriba a la derecha, fuera del trazo (no se encima con la línea que baja o sube). */}
            <span className="linea__hilo" style={pos(fin)} aria-hidden="true" />
            <span className="linea__dato linea__dato--fin" aria-hidden="true">
              {formatear(puntos[fin]!.valor, unidad, moneda)}
            </span>
            {iMax !== fin && x(iMax) / W < 0.6 && (
              <span className="linea__dato linea__dato--max" style={pos(iMax)} aria-hidden="true">
                {formatear(max, unidad, moneda)}
              </span>
            )}
          </>
        )}
        {visto !== null && (
          <>
            <span className="linea__guia" style={pos(visto)} aria-hidden="true" />
            <span className="linea__punto" style={pos(visto)} aria-hidden="true" />
            <span className={`linea__dato${iFoco === visto ? ' es-explica' : ''}`} style={pos(visto)} aria-hidden="true">
              {formatear(puntos[visto]!.valor, unidad, moneda)}
              <span className="linea__cuando">{limpia(puntos[visto]!.etiqueta)}</span>
            </span>
          </>
        )}
        {/* Zonas de toque más grandes que la marca: una franja por punto. */}
        <ol className="linea__zonas" style={{ '--n': n } as CSSProperties} onMouseLeave={() => setEncima(null)}>
          {puntos.map((p, i) => {
            const lector = `${limpia(p.etiqueta)}: ${formatear(p.valor, unidad, moneda)}`;
            return (
              <li key={`${p.etiqueta}-${i}`}>
                {onElegir ? (
                  <button type="button" className="linea__zona" onMouseEnter={() => setEncima(i)} onFocus={() => setEncima(i)} onBlur={() => setEncima(null)} onClick={() => onElegir(i)} aria-pressed={elegido === i} aria-label={`${lector}. Toca para ${accion}.`} />
                ) : (
                  <span className="linea__zona" onMouseEnter={() => setEncima(i)}><span className="visually-hidden">{lector}</span></span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <ol className="linea__eje" aria-hidden="true">
        {puntos.map((p, i) => ((i % cada === 0 && fin - i >= (cada === 1 ? 1 : Math.ceil(cada / 2) + 1)) || i === fin ? <li key={i} className={i === fin ? 'es-fin' : undefined} style={{ '--x': x(i) / W } as CSSProperties}>{limpia(p.etiqueta)}</li> : null))}
      </ol>
    </figure>
  );
}
