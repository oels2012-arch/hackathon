/**
 * La pantalla que arma el asistente (R17): centrada, con gráfica explicativa; listas como tabla.
 *
 * T-049 · Se ARMA como un video de motion graphics, en este orden (escalonado claro):
 *   1. la pregunta y el título, palabra por palabra (el dato, letra por letra y en color con brillo);
 *   2. la frase;
 *   3. el gráfico: la estrella gira y se asienta, la cifra sube y cuenta; o la base se traza y las columnas/barras
 *      crecen con rebote; o los renglones entran uno tras otro;
 *   4. el detalle (comparación, valores).
 * Cuando llega otra respuesta, la actual se DESARMA primero (data-fase="sale", ~0.4 s) y luego entra la nueva.
 * Todo es CSS (transform/opacity) en el compositor; con prefers-reduced-motion aparece de una vez.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import type { RespuestaCompleta } from '../datos/esquemas';
import { Cifra } from '../graficas/Cifra';
import { Barras } from '../graficas/Barras';
import { Columnas } from '../graficas/Columnas';
import { Estrella } from '../graficas/Estrella';
import { useSinMovimiento } from '../graficas/movimiento';
import { TextoArmado } from '../escenas/textoArmado';

interface Props { respuesta: RespuestaCompleta; pregunta: string; onPreguntar: (t: string) => void }

/** Lo que tarda en desarmarse la respuesta anterior antes de que entre la nueva (ms). */
const SALIDA_MS = 300;

/** Tiempos del armado (s desde que entra). */
const T = { pregunta: 0, titulo: 0.08, frase: 0.4, grafico: 0.7 } as const;

/** Cuántas palabras tiene un texto (para encadenar el siguiente bloque cuando termina el anterior). */
const palabras = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function Respuesta(props: Props) {
  const quieto = useSinMovimiento();
  const [mostrada, setMostrada] = useState(props);
  const [fase, setFase] = useState<'entra' | 'sale'>('entra');
  const cambio = props.respuesta !== mostrada.respuesta || props.pregunta !== mostrada.pregunta;

  useEffect(() => {
    if (!cambio) return;
    if (quieto) { setMostrada(props); setFase('entra'); return; }
    setFase('sale');
    const t = setTimeout(() => { setMostrada(props); setFase('entra'); }, SALIDA_MS);
    return () => clearTimeout(t);
  }, [props.respuesta, props.pregunta]); // eslint-disable-line react-hooks/exhaustive-deps

  const { respuesta: r, pregunta } = mostrada;
  const { onPreguntar } = props;
  // El título espera a la pregunta; la frase, al título; el gráfico, a la frase (ritmo medio, sin huecos largos).
  const tTitulo = Math.min(T.titulo + palabras(pregunta) * 0.025, 0.3);
  const tFrase = Math.min(Math.max(T.frase, tTitulo + palabras(r.titulo) * 0.07), 0.8);
  const tGrafico = Math.min(Math.max(T.grafico, tFrase + 0.25), 1.05);
  const paso = (s: number) => ({ '--t': `${s.toFixed(3)}s`, '--s': '0s' }) as CSSProperties;

  return (
    <section
      key={`${pregunta}|${r.titulo}`}
      className="vista vista--respuesta"
      data-tono={r.tono ?? 'espera'}
      data-fase={fase}
      style={{ '--t-grafico': `${tGrafico}s` } as CSSProperties}
    >
      <TextoArmado como="p" className="respuesta__pregunta" texto={`“${pregunta}”`} retraso={T.pregunta} acento={false} />
      {/* La línea guía se traza de lado a lado al entrar (como en las escenas) y se apaga: une la salida con la entrada. */}
      <span className="respuesta__guia" aria-hidden="true" />
      <header className="respuesta__encabezado">
        <h1 className="respuesta__titulo" tabIndex={-1} data-enfocar>
          <TextoArmado texto={r.titulo} retraso={tTitulo} />
        </h1>
        <p className="respuesta__frase">
          <TextoArmado texto={r.frase} retraso={tFrase} acento={false} />
        </p>
      </header>

      {r.tipo === 'cifra' && (
        <div className="respuesta__cifra">
          <span className="respuesta__estrella-giro armado__pieza" style={paso(tGrafico)}>
            <Estrella className="respuesta__estrella" />
          </span>
          <Cifra {...r.datos} invertir={r.tono === 'alerta'} retraso={tGrafico + 0.15} />
        </div>
      )}

      {r.tipo === 'grafica' && (
        <div className="respuesta__grafica">
          {r.datos.destacado && (
            <div className="respuesta__destacado">
              <Cifra valor={r.datos.destacado.valor} unidad={r.datos.unidad} moneda={r.datos.moneda} comparacion={r.datos.destacado.comparacion} retraso={tGrafico} />
            </div>
          )}
          {r.datos.puntos.length > 4
            ? <Columnas puntos={r.datos.puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGrafico + (r.datos.destacado ? 0.2 : 0)} />
            : <Barras grande puntos={r.datos.puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGrafico + (r.datos.destacado ? 0.2 : 0)} />}
        </div>
      )}

      {r.tipo === 'lista' && !r.sugeridas && (r.datos.tabla ? (
        <div className="tabla__marco">
          <table className="tabla">
            <caption className="visually-hidden">{r.titulo}</caption>
            <thead>
              <tr className="tabla__cabeza">{r.datos.tabla.encabezados.map((h, j) => <th key={h} scope="col" className="armado__pieza" style={paso(tGrafico + j * 0.06)}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {r.datos.tabla.filas.map((f, i) => (
                <tr key={i} className="tabla__fila" style={{ '--i': Math.min(i, 10) } as CSSProperties}>
                  {f.map((c, j) => <td key={j}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {!r.datos.tabla.filas.length && <p className="vista__vacio">Nada que mostrar aquí.</p>}
        </div>
      ) : (
        <ol className="lista lista--grande">
          {r.datos.filas.map((f, i) => (
            <li key={i} className="lista__fila" style={{ '--i': Math.min(i, 10) } as CSSProperties}>
              <span className="lista__texto">{f.texto}</span>{f.detalle && <span className="lista__detalle">{f.detalle}</span>}
            </li>
          ))}
        </ol>
      ))}

      {r.sugeridas && (
        <ul className="sugeridas" aria-label="Preguntas que sí sé contestar">
          {r.sugeridas.map((s, i) => (
            <li key={s} className="armado__pieza" style={paso(tGrafico + i * 0.08)}>
              <button type="button" className="sugeridas__op" onClick={() => onPreguntar(s)}>{s}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
