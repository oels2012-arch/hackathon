import type { Fuente } from '../datos/fuente';
import { useCarga } from '../app/useCarga';
import { Cifra } from '../graficas/Cifra';
import { Cargando, Encabezado, Vacio } from './Encabezado';
import { haceDias, mayuscula, palabras } from '../palabras';

export function Clientes({ fuente }: { fuente: Fuente }) {
  const { datos: x } = useCarga(() => fuente.clientes(), [fuente]);
  const v = palabras(fuente.negocio().vocabulario);
  return (
    <section className="vista vista--clientes" data-tono="clientes">
      <Encabezado
        titulo={mayuscula(v.clientes)}
        frase={x ? (x.no_han_vuelto.length ? `${x.no_han_vuelto.length} llevan más de un mes sin venir. Un mensaje los trae de regreso.` : `Todos tus ${v.clientes} han vuelto este mes.`) : undefined}
      />
      {!x ? <Cargando /> : (
        <div className="vista__cuerpo">
          <Cifra valor={x.activos_mes} unidad="numero" comparacion={{ valor: x.activos_mes_anterior, etiqueta: `${v.clientes} el mes pasado` }} />
          <p className="cifra__pie">{v.clientes} distintos este mes</p>
          <div className="dos-columnas">
            <div>
              <h2 className="subtitulo">Los que más vienen</h2>
              {x.frecuentes.length ? (
                <ol className="lista">
                  {x.frecuentes.map((f) => (
                    <li key={f.id} className="lista__fila"><span className="lista__texto">{f.nombre}</span><span className="lista__detalle">{f.visitas} visitas</span></li>
                  ))}
                </ol>
              ) : <Vacio frase="Aún no hay visitas registradas." />}
            </div>
            <div>
              <h2 className="subtitulo">No han vuelto</h2>
              {x.no_han_vuelto.length ? (
                <ol className="lista">
                  {x.no_han_vuelto.map((f) => (
                    <li key={f.id} className="lista__fila"><span className="lista__texto">{f.nombre}</span><span className="lista__detalle lista__detalle--alerta">{haceDias(f.ultima)}</span></li>
                  ))}
                </ol>
              ) : <Vacio frase="Nadie se ha perdido. Bien." />}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
