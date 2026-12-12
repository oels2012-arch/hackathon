/**
 * T-052 · Tabla que se lee y se toca (pedido de Eddy: "más grandes, que pueda scrollear en esa parte, interactuar
 * con los datos y hacer clic en ciertas cosas").
 *
 * - Grande y legible: nombres en letra de texto (no mono), cifras alineadas a la derecha en columnas.
 * - Área con scroll PROPIO (la página no se mueve; con el dedo en iPhone/Android): el encabezado se queda fijo arriba
 *   porque vive fuera del área que se desliza, y ambos comparten la misma plantilla de columnas.
 * - Ordenar por columna (toque en el encabezado; otra vez invierte; aria-sort).
 * - Filas tocables: abren su ficha debajo (cliente: visitas, último servicio, gasto total, persona favorita;
 *   persona del equipo; servicio). Enter/Espacio también. Solo una abierta a la vez.
 * - Resaltado SIN caja: el protagonista (o lo que el asistente está explicando) se enciende con color, peso y una
 *   línea fina a la izquierda. Personas/cantidades llevan mini barras en su primera columna de números.
 * - Cada celda se arma palabra por palabra (TextoArmado), fila tras fila.
 */
import { Fragment, useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Datos } from '../datos/ejemplo';
import { TextoArmado } from '../escenas/textoArmado';
import { columnasNumericas, entidadDeFila, fichaDe, valorOrden, type Ficha } from './detalle';

interface Props {
  encabezados: string[];
  filas: string[][];
  titulo: string;
  datos: Datos;
  /** Cuándo empieza a armarse (s). */
  retraso?: number;
  /** Fila (por su primera celda) que el asistente está explicando. */
  foco?: string;
  /** Sin explicación en curso, ¿se enciende la primera fila? (rankings: sí; listas de lugares: no). */
  protagonistaPrimera?: boolean;
  onPreguntar?: (t: string) => void;
}

type Orden = { col: number; dir: 1 | -1 } | null;

/** Filas visibles que se arman con retraso; las de más abajo ya están cuando se desliza hasta ellas. */
const FILAS_ARMADAS = 10;

export function TablaViva({ encabezados, filas, titulo, datos, retraso = 0, foco, protagonistaPrimera, onPreguntar }: Props) {
  const [orden, setOrden] = useState<Orden>(null);
  const [abierta, setAbierta] = useState<number | null>(null);
  const [tocada, setTocada] = useState(false);
  const ahora = useMemo(() => new Date(), []);
  const numericas = useMemo(() => columnasNumericas(filas, encabezados.length), [filas, encabezados.length]);
  // Mini barras en la primera columna de números (si hay al menos 3 filas: con menos no dicen nada).
  const colBarra = filas.length >= 3 ? numericas.findIndex(Boolean) : -1;
  const maxBarra = colBarra >= 0 ? Math.max(1, ...filas.map((f) => Number(valorOrden(f[colBarra] ?? '0', ahora)) || 0)) : 1;
  const entidades = useMemo(() => filas.map((f) => entidadDeFila(datos, encabezados, f)), [datos, encabezados, filas]);

  const ordenadas = useMemo(() => {
    const conIndice = filas.map((f, i) => ({ f, i }));
    if (!orden) return conIndice;
    return [...conIndice].sort((a, b) => {
      const x = valorOrden(a.f[orden.col] ?? '', ahora);
      const y = valorOrden(b.f[orden.col] ?? '', ahora);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
      return c * orden.dir;
    });
  }, [filas, orden, ahora]);

  // Columnas: hora/fecha angosta, textos con más aire, números a la derecha.
  const plantilla = encabezados
    .map((h, j) => (numericas[j] ? (j === colBarra ? 'minmax(6.5rem, 1fr)' : 'minmax(4.5rem, 0.8fr)') : j === 0 && /hora|desde|hasta|cu[aá]ndo/i.test(h) ? (/cu[aá]ndo/i.test(h) ? 'minmax(8rem, 1fr)' : 'minmax(6.25rem, 0.7fr)') : 'minmax(0, 1.4fr)'))
    .join(' ');

  const ordenar = (col: number) => {
    setTocada(true);
    setOrden((o) => (o?.col === col ? { col, dir: o.dir === 1 ? -1 : 1 } : { col, dir: numericas[col] ? -1 : 1 }));
  };
  const abrir = (i: number) => {
    if (!entidades[i]) return;
    setTocada(true);
    setAbierta((a) => (a === i ? null : i));
  };
  const tecla = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(i); }
  };
  const base = tocada ? 0 : retraso;
  const focoEn = (f: string[]) => (foco ? f.some((c) => c === foco || c.split(' (')[0] === foco) : false);
  const hayFoco = foco ? filas.some(focoEn) : false;

  return (
    <div className={`tabla-viva${encabezados.length >= 4 ? ' tabla-viva--ancha' : ''}`} role="table" aria-label={titulo} aria-rowcount={filas.length + 1} style={{ '--plantilla': plantilla, '--t0': `${base}s` } as CSSProperties}>
      <div role="rowgroup" className="tabla-viva__cabeza">
        <div role="row" className="tabla-viva__renglon">
          {encabezados.map((h, j) => {
            const activa = orden?.col === j;
            return (
              <div key={h + j} role="columnheader" className={`tabla-viva__th${numericas[j] ? ' es-num' : ''}`} aria-sort={activa ? (orden!.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="tabla-viva__orden armado__pieza" style={{ '--t': `${(base + j * 0.06).toFixed(3)}s` } as CSSProperties} onClick={() => ordenar(j)} aria-label={`Ordenar por ${h}`}>
                  <span>{h}</span>
                  <svg className="tabla-viva__flecha" viewBox="0 0 16 16" aria-hidden="true" data-dir={activa ? orden!.dir : 0}>
                    <path d="M8 3 V13 M4 9 L8 13 L12 9" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div role="rowgroup" className="tabla-viva__cuerpo" tabIndex={0} aria-label={`${titulo}: se desliza`}>
        {ordenadas.map(({ f, i }, pos) => {
          const e = entidades[i];
          const abiertaEsta = abierta === i;
          const encendida = hayFoco ? focoEn(f) : protagonistaPrimera && !orden && pos === 0;
          const t = base + 0.2 + Math.min(pos, FILAS_ARMADAS) * 0.07;
          return (
            <Fragment key={i}>
              <div
                role="row"
                className={`tabla-viva__renglon tabla-viva__fila${e ? ' es-tocable' : ''}${encendida ? ' es-foco' : ''}${abiertaEsta ? ' es-abierta' : ''}${hayFoco && !encendida ? ' es-tenue' : ''}`}
                style={{ '--i': Math.min(pos, FILAS_ARMADAS) } as CSSProperties}
                onClick={() => abrir(i)}
                onKeyDown={(ev) => tecla(ev, i)}
                tabIndex={e ? 0 : undefined}
                aria-expanded={e ? abiertaEsta : undefined}
                aria-label={e ? `${f.join(', ')}. Toca para ver ${e.tipo === 'cliente' ? 'su ficha' : 'más'}.` : undefined}
              >
                {f.map((c, j) => (
                  <div key={j} role="cell" className={`tabla-viva__td${numericas[j] ? ' es-num' : ''}${j === 0 ? ' es-primera' : ''}`}>
                    <TextoArmado texto={c} retraso={t + j * 0.05} acento={false} />
                    {j === colBarra && (
                      <span className="tabla-viva__mini" aria-hidden="true">
                        <span style={{ '--k': (Number(valorOrden(c, ahora)) || 0) / maxBarra } as CSSProperties} />
                      </span>
                    )}
                  </div>
                ))}
                {/* Celular, tabla ancha: lo que sigue de la fila (servicio · persona · …) en un segundo renglón, en el mismo orden. */}
                {f.length >= 4 && (
                  <div className="tabla-viva__resto" aria-hidden="true">
                    <TextoArmado texto={f.slice(2).filter((c) => c && c !== '—').join(' · ')} retraso={t + 0.1} acento={false} />
                  </div>
                )}
                {e && (
                  <svg className="tabla-viva__abre" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6 L8 10 L12 6" /></svg>
                )}
              </div>
              {abiertaEsta && e && (
                <div role="row" className="tabla-viva__detalle">
                  <div role="cell">
                    <FichaViva ficha={fichaDe(datos, e, ahora)} onPreguntar={onPreguntar} />
                  </div>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

/** La ficha que se abre debajo de una fila: cifras grandes con lo que son, y una lista corta. Sin caja. */
export function FichaViva({ ficha, onPreguntar, retraso = 0 }: { ficha: Ficha; onPreguntar?: (t: string) => void; retraso?: number }) {
  return (
    <div className="ficha-viva" data-tipo={ficha.entidad.tipo}>
      <TextoArmado como="p" className="ficha-viva__nombre" texto={ficha.entidad.nombre} retraso={retraso} acento={false} />
      <dl className="ficha-viva__datos">
        {ficha.datos.map((d, k) => (
          <div key={d.etiqueta} className="ficha-viva__dato">
            <dt>{d.etiqueta}</dt>
            <dd><TextoArmado texto={d.valor} retraso={retraso + 0.1 + k * 0.08} /></dd>
          </div>
        ))}
      </dl>
      {ficha.lista && ficha.lista.length > 0 && (
        <>
          <p className="ficha-viva__subtitulo">{ficha.listaTitulo}</p>
          <ol className="ficha-viva__lista">
            {ficha.lista.map((x, k) => (
              <li key={k} className="armado__pieza" style={{ '--t': `${(retraso + 0.35 + k * 0.06).toFixed(3)}s` } as CSSProperties}>
                <span>{x.cuando}</span>{x.que && <span>{x.que}</span>}{x.quien && <span>{x.quien}</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      {onPreguntar && (
        <button type="button" className="ficha-viva__preguntar" onClick={(e) => { e.stopPropagation(); onPreguntar(ficha.pregunta); }}>
          {ficha.pregunta}
        </button>
      )}
    </div>
  );
}

/** "Dato / Valor" (la ficha de un cliente, el resumen del negocio): cifras grandes con su nombre, sin tabla. */
export function FichaPlana({ filas, retraso = 0, foco }: { filas: string[][]; retraso?: number; foco?: string }) {
  return (
    <dl className="ficha-plana">
      {filas.map(([a, b], k) => (
        <div key={a} className={`ficha-plana__dato${foco && (foco === a || foco === b) ? ' es-foco' : ''}`}>
          <dt>{a}</dt>
          <dd><TextoArmado texto={b ?? ''} retraso={retraso + k * 0.07} /></dd>
        </div>
      ))}
    </dl>
  );
}
