/** La pantalla que arma el asistente (R17): centrada, con gráfica explicativa; listas como tabla. */
import type { RespuestaCompleta } from '../datos/esquemas';
import { Cifra } from '../graficas/Cifra';
import { Barras } from '../graficas/Barras';
import { Columnas } from '../graficas/Columnas';
import { Estrella } from '../graficas/Estrella';

interface Props { respuesta: RespuestaCompleta; pregunta: string; onPreguntar: (t: string) => void }

export function Respuesta({ respuesta: r, pregunta, onPreguntar }: Props) {
  return (
    <section className="vista vista--respuesta" data-tono={r.tono ?? 'espera'}>
      <p className="respuesta__pregunta">“{pregunta}”</p>
      <header className="respuesta__encabezado">
        <h1 className="respuesta__titulo" tabIndex={-1} data-enfocar>{r.titulo}</h1>
        <p className="respuesta__frase">{r.frase}</p>
      </header>

      {r.tipo === 'cifra' && (
        <div className="respuesta__cifra">
          <Estrella className="respuesta__estrella" />
          <Cifra {...r.datos} invertir={r.tono === 'alerta'} />
        </div>
      )}

      {r.tipo === 'grafica' && (
        <div className="respuesta__grafica">
          {r.datos.destacado && (
            <div className="respuesta__destacado">
              <Cifra valor={r.datos.destacado.valor} unidad={r.datos.unidad} moneda={r.datos.moneda} comparacion={r.datos.destacado.comparacion} />
            </div>
          )}
          {r.datos.puntos.length > 4
            ? <Columnas puntos={r.datos.puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} />
            : <Barras grande puntos={r.datos.puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} />}
        </div>
      )}

      {r.tipo === 'lista' && !r.sugeridas && (r.datos.tabla ? (
        <div className="tabla__marco">
          <table className="tabla">
            <caption className="visually-hidden">{r.titulo}</caption>
            <thead><tr>{r.datos.tabla.encabezados.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {r.datos.tabla.filas.map((f, i) => (
                <tr key={i} style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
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
            <li key={i} className="lista__fila"><span className="lista__texto">{f.texto}</span>{f.detalle && <span className="lista__detalle">{f.detalle}</span>}</li>
          ))}
        </ol>
      ))}

      {r.sugeridas && (
        <ul className="sugeridas" aria-label="Preguntas que sí sé contestar">
          {r.sugeridas.map((s) => <li key={s}><button type="button" className="sugeridas__op" onClick={() => onPreguntar(s)}>{s}</button></li>)}
        </ul>
      )}
    </section>
  );
}
