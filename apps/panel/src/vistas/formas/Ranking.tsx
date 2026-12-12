/**
 * Forma "ranking" · Quién va arriba: NOMBRES GRANDES en orden, su cifra a la derecha y una barra fina debajo
 * (4 px, crece desde la izquierda). El primero va más grande y en el color de la sección. Sin cajas: la posición
 * (01, 02…) es texto en el color del tema, no una ficha.
 * Con `onElegir`, cada renglón abre su ficha. `foco` = lo que el asistente está explicando (`es-explica`, el orbe
 * va a su lado). Se arma renglón tras renglón (desliza y la barra se traza); al salir se recogen.
 */
import type { CSSProperties } from 'react';
import { formatear } from '../../graficas/Cifra';
import { NumeroQueCuenta } from '../../graficas/Cuenta';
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
}

const PASO = 0.09;

export function Ranking({ puntos, unidad, moneda, titulo, retraso = 0, foco, onElegir, elegido }: Props) {
  // Ordenado de mayor a menor (un ranking se lee de arriba hacia abajo); se guarda el índice original para tocar.
  const orden = puntos.map((p, i) => ({ p, i })).sort((a, b) => b.p.valor - a.p.valor);
  const max = Math.max(1, orden[0]?.p.valor ?? 1);
  const explica = foco ? puntos.some((p) => p.etiqueta === foco) : false;
  return (
    <figure className={`ranking${explica ? ' ranking--explica' : ''}`} style={{ '--t0': `${retraso}s` } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}</figcaption>
      <ol className="ranking__lista">
        {orden.map(({ p, i }, k) => {
          const contenido = (
            <>
              <span className="ranking__pos" aria-hidden="true">{String(k + 1).padStart(2, '0')}</span>
              <span className="ranking__nombre">{p.etiqueta}</span>
              <span className="ranking__valor">
                <NumeroQueCuenta valor={p.valor} retraso={retraso + 0.25 + k * PASO} ms={900} formato={(x) => formatear(x, unidad, moneda)} entero paso={unidad === 'dinero' ? 100 : 1} />
              </span>
              <span className="ranking__pista" aria-hidden="true">
                <span className="ranking__barra" style={{ '--k': Math.max(0.02, p.valor / max) } as CSSProperties} />
              </span>
            </>
          );
          const clase = `ranking__fila${k === 0 ? ' es-primero' : ''}${explica && p.etiqueta === foco ? ' es-explica' : ''}${elegido === i ? ' es-elegido' : ''}`;
          return (
            <li key={p.etiqueta} className={clase} style={{ '--i': k } as CSSProperties}>
              {onElegir ? (
                <button type="button" className="ranking__boton" onClick={() => onElegir(i)} aria-expanded={elegido === i}>{contenido}</button>
              ) : contenido}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
