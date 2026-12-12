/**
 * Forma "medidor" · Una PROPORCIÓN (margen, qué tan llena va la agenda): un anillo que se llena hasta su porcentaje.
 * Solo se usa cuando el dato ES una parte de 100 (lo decide formas/elegir.ts); no es un círculo de adorno.
 * - Uno solo: anillo grande con la cifra al centro (cuenta) y, debajo, contra qué se compara.
 * - Varios (uno por persona): anillos medianos lado a lado, el nombre grande abajo; el más lleno en el color del tema.
 * Orbe: la cifra lleva `data-orbe-dato` (paso "dato") y el anillo que se explica, `es-explica`.
 * Se arma: el anillo entra (escala + opacidad) y el arco se traza; al salir se encoge y se apaga.
 */
import type { CSSProperties } from 'react';
import { cambio } from '../../palabras';
import { NumeroQueCuenta } from '../../graficas/Cuenta';
import { nombresDelPar } from '../../graficas/Par';

const R = 52;

function Anillo({ pct, retraso }: { pct: number; retraso: number }) {
  const k = Math.max(0, Math.min(100, pct));
  return (
    <svg className="medidor__anillo" viewBox="0 0 120 120" aria-hidden="true" style={{ '--k': k, '--t': `${retraso.toFixed(3)}s` } as CSSProperties}>
      <circle className="medidor__pista" cx="60" cy="60" r={R} pathLength={100} />
      <circle className="medidor__arco" cx="60" cy="60" r={R} pathLength={100} />
    </svg>
  );
}

/** Un medidor grande: margen neto, etc. */
export function Medidor({ valor, comparacion, invertir, titulo, retraso = 0 }: {
  valor: number; comparacion?: { valor: number; etiqueta: string }; invertir?: boolean; titulo: string; retraso?: number;
}) {
  const pct = comparacion ? cambio(valor, comparacion.valor) : null;
  const diff = comparacion ? Math.round(valor - comparacion.valor) : 0;
  const bueno = invertir ? diff < 0 : diff > 0;
  const [, antes] = comparacion ? nombresDelPar(comparacion.etiqueta) : ['', ''];
  return (
    <figure className="medidor medidor--uno respuesta__dato" style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}: {Math.round(valor)}%</figcaption>
      <div className="medidor__cuerpo">
        <Anillo pct={valor} retraso={retraso} />
        <p className="medidor__cifra" data-orbe-dato aria-hidden="true">
          <NumeroQueCuenta valor={valor} retraso={retraso + 0.15} ms={1100} formato={(x) => `${Math.round(x)}%`} entero />
        </p>
      </div>
      {comparacion && pct !== null && diff !== 0 && (
        <p className="medidor__contra armado__pieza" style={{ '--t': `${(retraso + 0.9).toFixed(3)}s` } as CSSProperties}>
          <strong className={bueno ? 'sube' : 'baja'}>{diff > 0 ? '▲' : '▼'} {Math.abs(diff)} puntos</strong> {diff > 0 ? 'arriba' : 'abajo'} de {antes.toLowerCase()} ({Math.round(comparacion.valor)}%)
        </p>
      )}
    </figure>
  );
}

/** Varios medidores (uno por persona): "Toño (%)" → Toño. */
export function Medidores({ puntos, titulo, retraso = 0, foco }: {
  puntos: { etiqueta: string; valor: number; resaltar?: boolean }[]; titulo: string; retraso?: number; foco?: string;
}) {
  const max = Math.max(...puntos.map((p) => p.valor));
  const explica = foco ? puntos.some((p) => p.etiqueta === foco) : false;
  return (
    <figure className={`medidor medidor--varios${explica ? ' medidor--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="medidor__lista">
        {puntos.map((p, i) => {
          const nombre = p.etiqueta.replace(/\s*\(%\)$/, '');
          const t = retraso + i * 0.12;
          return (
            <li key={p.etiqueta} className={`medidor__item${p.valor === max ? ' es-max' : ''}${explica && p.etiqueta === foco ? ' es-explica' : ''}`} style={{ '--i': i } as CSSProperties}>
              <div className="medidor__cuerpo">
                <Anillo pct={p.valor} retraso={t} />
                <p className="medidor__cifra" aria-label={`${nombre}: ${Math.round(p.valor)}%`}>
                  <NumeroQueCuenta valor={p.valor} retraso={t + 0.15} ms={1000} formato={(x) => `${Math.round(x)}%`} entero />
                </p>
              </div>
              <span className="medidor__nombre">{nombre}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
