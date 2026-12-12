/** Gráfica protagonista: eventos por día (SVG simple). Hoy en el color de acento. Tabla oculta para lectores de pantalla. */
import type { VistaPorDia } from '@deskathon/shared';
import { diaCorto, eventosDelDia, numero } from '../datos/cifras';

const ANCHO = 300;
const ALTO = 120;

export function Grafica({ serie }: { serie: VistaPorDia[] }) {
  const filas = [...serie].sort((a, b) => a.dia.localeCompare(b.dia));
  const valores = filas.map(eventosDelDia);
  const max = Math.max(1, ...valores);
  const paso = ANCHO / Math.max(1, filas.length);
  const barra = paso * 0.68;
  const primero = filas[0];
  const ultimo = filas.at(-1);
  const pico = filas[valores.indexOf(max)];

  return (
    <figure className="grafica">
      <div className="grafica__lienzo">
        <span className="grafica__max" aria-hidden="true">{numero(max)}</span>
        <svg
          className="grafica__svg"
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Eventos por día del ${primero ? diaCorto(primero.dia) : ''} al ${ultimo ? diaCorto(ultimo.dia) : ''}. Día más alto: ${pico ? diaCorto(pico.dia) : ''}, con ${numero(max)}.`}
        >
          <line x1="0" y1={ALTO} x2={ANCHO} y2={ALTO} className="grafica__base" />
          {filas.map((d, i) => {
            const v = valores[i]!;
            const h = (v / max) * (ALTO - 4);
            const hoy = i === filas.length - 1;
            return (
              <rect
                key={d.dia}
                x={i * paso + (paso - barra) / 2}
                y={ALTO - h}
                width={barra}
                height={Math.max(h, 0)}
                className={hoy ? 'grafica__barra grafica__barra--hoy' : i >= filas.length - 7 ? 'grafica__barra grafica__barra--semana' : 'grafica__barra'}
                style={{ animationDelay: `calc(var(--dur-rapida) * ${i} / 6)` }}
              />
            );
          })}
        </svg>
      </div>
      <div className="grafica__eje" aria-hidden="true">
        <span>{primero && diaCorto(primero.dia)}</span>
        <span className="grafica__hoy">hoy</span>
      </div>
      <figcaption className="leyenda">
        <span className="leyenda__muestra leyenda__muestra--semana" aria-hidden="true" /> últimos 7 días
        <span className="leyenda__muestra leyenda__muestra--hoy" aria-hidden="true" /> hoy
      </figcaption>
      <table className="visually-hidden">
        <caption>Eventos por día</caption>
        <thead><tr><th scope="col">Día</th><th scope="col">Eventos</th></tr></thead>
        <tbody>{filas.map((d, i) => <tr key={d.dia}><td>{diaCorto(d.dia)}</td><td>{valores[i]}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
