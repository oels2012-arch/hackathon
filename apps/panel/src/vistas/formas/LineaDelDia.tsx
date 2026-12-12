/**
 * Forma "linea-dia" · Las citas del día en una LÍNEA DE TIEMPO vertical: la hora a la izquierda, un punto sobre la
 * línea y el cliente en grande; abajo, servicio · persona. La separación entre citas es proporcional al tiempo que
 * hay entre ellas: los huecos se VEN sin leer números. La siguiente cita lleva el punto que late.
 * Se desliza con el dedo (scroll propio) si son muchas. Orbe: la cita que se explica lleva `es-explica`.
 */
import type { CSSProperties } from 'react';

interface Props {
  encabezados: string[];
  filas: string[][];
  titulo: string;
  retraso?: number;
  foco?: string;
}

/** "12:40 pm" → minutos desde la medianoche (NaN si no es una hora). */
export function minutosDe(hora: string): number {
  const m = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(hora);
  if (!m) return NaN;
  let h = Number(m[1]) % 12;
  if (m[3]?.toLowerCase() === 'pm') h += 12;
  if (!m[3] && Number(m[1]) === 12) h = 12;
  return h * 60 + Number(m[2]);
}

export function LineaDelDia({ encabezados, filas, titulo, retraso = 0, foco }: Props) {
  const explica = foco ? filas.some((f) => f[0] === foco) : false;
  const mins = filas.map((f) => minutosDe(f[0] ?? ''));
  return (
    <figure className={`linea-dia${explica ? ' linea-dia--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <div className="linea-dia__cuerpo" tabIndex={0} role="region" aria-label={titulo}>
        <ol className="linea-dia__lista">
          {filas.map((f, i) => {
            const hueco = i > 0 && Number.isFinite(mins[i]) && Number.isFinite(mins[i - 1]) ? Math.max(0, mins[i]! - mins[i - 1]!) : 0;
            const resto = f.slice(2).filter(Boolean).join(' · ');
            return (
              <li
                key={`${f[0]}-${f[1]}-${i}`}
                className={`linea-dia__cita${i === 0 ? ' es-siguiente' : ''}${explica && f[0] === foco ? ' es-explica' : ''}`}
                // El hueco entre citas: 0.6 rem por cada 10 min, con tope (un hueco largo no empuja todo fuera).
                style={{ '--i': i, '--hueco': Math.min(hueco / 10, 6) } as CSSProperties}
              >
                <span className="linea-dia__hora">{f[0]}</span>
                <span className="linea-dia__punto" aria-hidden="true" />
                <span className="linea-dia__texto">
                  <span className="linea-dia__cliente">{f[1]}</span>
                  {resto && <span className="linea-dia__resto"><span className="visually-hidden">{encabezados.slice(2).join(', ')}: </span>{resto}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </figure>
  );
}
