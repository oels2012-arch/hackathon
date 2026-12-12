import type { Fuente } from '../datos/fuente';
import type { Oferta } from '../datos/esquemas';
import { useCarga } from '../app/useCarga';
import { Cargando, Encabezado, Vacio } from './Encabezado';
import { cuando, haceDias, hora } from '../palabras';

interface Props { fuente: Fuente; version: number; onContestar: (o: Oferta, si: boolean) => void }

export function ListaEspera({ fuente, version, onContestar }: Props) {
  const { datos: x } = useCarga(() => fuente.listaEspera(), [fuente, version]);
  return (
    <section className="vista vista--espera" data-tono="espera">
      <Encabezado
        titulo="Reagendamiento"
        frase={x ? (x.ofertas_pendientes.length ? 'Se liberó un lugar y alguien de tu lista de espera lo puede tomar.' : x.personas.length ? `${x.personas.length} en lista de espera. Si alguien cancela, te propongo quién ocupa su lugar.` : 'Nadie espera por ahora.') : undefined}
      />
      {!x ? <Cargando /> : (
        <div className="vista__cuerpo">
          {x.ofertas_pendientes.map((o) => (
            <div key={o.id} className="propuesta">
              <p className="propuesta__texto"><strong>{o.cliente.split(' ')[0]}</strong> puede {cuando(o.inicio)} a las {hora(o.inicio)} con {o.persona}.</p>
              <div className="propuesta__botones">
                <button type="button" className="boton boton--principal" onClick={() => onContestar(o, true)}>Sí, avísale</button>
                <button type="button" className="boton" onClick={() => onContestar(o, false)}>No</button>
              </div>
            </div>
          ))}
          {x.personas.length ? (
            <ol className="lista lista--grande">
              {x.personas.map((p, i) => (
                <li key={p.id} className="lista__fila">
                  <span className="lista__num" aria-hidden="true">{i + 1}</span>
                  <span className="lista__texto">{p.nombre}<span className="lista__sub">{p.servicio}{p.preferencia ? ` · ${p.preferencia}` : ''}</span></span>
                  <span className="lista__detalle">{haceDias(p.desde)}</span>
                </li>
              ))}
            </ol>
          ) : <Vacio frase="Cuando alguien quiera un lugar que no hay, aparecerá aquí." />}
        </div>
      )}
    </section>
  );
}
