/**
 * T-052 · Partes de un todo: una barra al 100 % partida en segmentos (del más grande al más chico, un solo tono que
 * se aclara: es magnitud, no identidad) con 2 px de aire entre ellos, y debajo cada parte con su nombre, su
 * porcentaje y su cifra. Con `onElegir` cada parte se toca (abre su ficha). `foco` = la que se está explicando.
 * Se arma: la barra se traza de izquierda a derecha, segmento por segmento; los renglones suben palabra por palabra.
 */
import type { CSSProperties } from 'react';
import { formatear } from './Cifra';
import type { PuntoGrafica } from './Columnas';
import { TextoArmado } from '../escenas/textoArmado';

interface Props {
  puntos: PuntoGrafica[];
  unidad: 'dinero' | 'numero';
  moneda?: string;
  titulo: string;
  retraso?: number;
  foco?: string;
  onElegir?: (i: number) => void;
  elegido?: number | null;
}

/** Cuánto se aclara cada segmento (porcentaje del tono). Seis pasos; lo demás se junta en "Otros". */
const MEZCLA = [100, 76, 58, 44, 33, 24];

export function Partes({ puntos, unidad, moneda, titulo, retraso = 0, foco, onElegir, elegido }: Props) {
  const orden = [...puntos].filter((p) => p.valor > 0).sort((a, b) => b.valor - a.valor);
  const partes = orden.length > MEZCLA.length
    ? [...orden.slice(0, MEZCLA.length - 1), { etiqueta: 'Otros', valor: orden.slice(MEZCLA.length - 1).reduce((s, p) => s + p.valor, 0) }]
    : orden;
  const total = Math.max(1, partes.reduce((s, p) => s + p.valor, 0));
  const pct = (v: number) => Math.round((v / total) * 100);
  const explica = foco ? partes.some((p) => p.etiqueta === foco) : false;
  const indice = (p: PuntoGrafica) => puntos.findIndex((x) => x.etiqueta === p.etiqueta);

  return (
    <figure className={`partes${explica ? ' partes--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <div className="partes__barra" aria-hidden="true">
        {partes.map((p, k) => (
          <span
            key={p.etiqueta}
            className={`partes__segmento${explica && p.etiqueta === foco ? ' es-explica' : ''}`}
            style={{ '--peso': p.valor / total, '--mezcla': `${MEZCLA[k]}%`, '--i': k } as CSSProperties}
          />
        ))}
      </div>
      <ol className="partes__lista">
        {partes.map((p, k) => {
          const i = indice(p);
          const tocable = onElegir && i >= 0;
          const t = retraso + 0.35 + k * 0.1;
          const contenido = (
            <>
              <span className="partes__muestra" style={{ '--mezcla': `${MEZCLA[k]}%` } as CSSProperties} aria-hidden="true" />
              <TextoArmado className="partes__etiqueta" texto={p.etiqueta} retraso={t} acento={false} />
              <TextoArmado className="partes__pct" texto={`${pct(p.valor)}%`} retraso={t + 0.05} />
              <TextoArmado className="partes__valor" texto={formatear(p.valor, unidad, moneda)} retraso={t + 0.1} acento={false} />
            </>
          );
          return (
            <li key={p.etiqueta} className={`partes__fila${explica && p.etiqueta === foco ? ' es-explica' : ''}${elegido === i ? ' es-elegido' : ''}`} style={{ '--i': k } as CSSProperties}>
              {tocable ? <button type="button" className="partes__boton" onClick={() => onElegir!(i)} aria-expanded={elegido === i}>{contenido}</button> : contenido}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
