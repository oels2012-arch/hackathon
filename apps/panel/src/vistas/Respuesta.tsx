/** La pantalla que arma el orbe (R17): cifra, gráfica o lista. */
import type { RespuestaCompleta } from '../datos/esquemas';
import { Cifra } from '../graficas/Cifra';
import { Barras } from '../graficas/Barras';
import { Columnas } from '../graficas/Columnas';
import { Encabezado } from './Encabezado';

interface Props { respuesta: RespuestaCompleta; pregunta: string; onPreguntar: (t: string) => void }

export function Respuesta({ respuesta: r, pregunta, onPreguntar }: Props) {
  return (
    <section className="vista vista--respuesta">
      <p className="respuesta__pregunta">“{pregunta}”</p>
      <Encabezado titulo={r.titulo} frase={r.frase} />
      <div className="vista__cuerpo">
        {r.tipo === 'cifra' && <Cifra {...r.datos} invertir={r.titulo.startsWith('Cancel')} />}
        {r.tipo === 'grafica' && (r.datos.puntos.length > 4
          ? <Columnas puntos={r.datos.puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} />
          : <Barras grande puntos={r.datos.puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} />)}
        {r.tipo === 'lista' && !r.sugeridas && (
          <ol className="lista lista--grande">
            {r.datos.filas.map((f, i) => (
              <li key={i} className="lista__fila"><span className="lista__texto">{f.texto}</span>{f.detalle && <span className="lista__detalle">{f.detalle}</span>}</li>
            ))}
          </ol>
        )}
        {r.sugeridas && (
          <ul className="sugeridas" aria-label="Preguntas que sí sé contestar">
            {r.sugeridas.map((s) => <li key={s}><button type="button" className="sugeridas__op" onClick={() => onPreguntar(s)}>{s}</button></li>)}
          </ul>
        )}
      </div>
    </section>
  );
}
