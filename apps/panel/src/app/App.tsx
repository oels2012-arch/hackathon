import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fuenteEjemplo, slugDeLaLiga } from '../datos/fuente';
import type { Oferta, RespuestaCompleta } from '../datos/esquemas';
import { Orbe } from '../orbe/Orbe';
import { useAsistente, type VistaPedida } from '../asistente/useAsistente';
import { Tema } from './Tema';
import { sugeridas } from '../orbe/catalogo';
import { Esquinas, type Atajo } from './Esquinas';
import { useRuta, type Ruta } from './ruta';
import { Aviso } from '../aviso/Aviso';
import { Agenda } from '../vistas/Agenda';
import { Clientes } from '../vistas/Clientes';
import { ListaEspera } from '../vistas/ListaEspera';
import { Ventas } from '../vistas/Ventas';
import { Respuesta } from '../vistas/Respuesta';
import { dinero, mayuscula, numero, palabras } from '../palabras';

const SONDEO_MS = 20_000;

function saludoDelDia(nombre: string) {
  const h = new Date().getHours();
  const s = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return `${s}, ${nombre}`;
}

export function App() {
  const fuente = useMemo(() => fuenteEjemplo(slugDeLaLiga()), []);
  const negocio = fuente.negocio();
  const v = palabras(negocio.vocabulario);
  const { ruta, ir } = useRuta();

  const [respuesta, setRespuesta] = useState<{ r: RespuestaCompleta; pregunta: string } | null>(null);
  const [oferta, setOferta] = useState<Oferta | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [datosEsquinas, setDatosEsquinas] = useState<Record<string, string>>({});

  // Datos vivos en las esquinas (la pantalla de inicio ya informa).
  useEffect(() => {
    const ahora = new Date();
    Promise.all([fuente.agenda(ahora), fuente.ventas('hoy'), fuente.clientes(), fuente.listaEspera()]).then(([a, ve, c, e]) => {
      const pendientes = a.personas.flatMap((p) => p.citas).filter((x) => x.estado === 'apartada' && new Date(x.inicio) > ahora).length;
      setDatosEsquinas({
        '/agenda': `${numero(pendientes)} citas por delante`,
        '/clientes': `${numero(c.activos_mes)} este mes`,
        '/lista-espera': `${numero(e.personas.length)} en lista de espera`,
        '/ventas': `${dinero(ve.total, ve.moneda)} hoy`,
      });
    });
  }, [fuente, version]);

  // Sondeo del llenahuecos (R24): cada 20 s, en pausa si la pestaña no se ve.
  useEffect(() => {
    let vivo = true;
    const revisar = () => {
      if (document.hidden) return;
      fuente.ofertas().then((os) => vivo && setOferta(os[0] ?? null), () => {});
    };
    const primera = setTimeout(revisar, 2500);
    const t = setInterval(revisar, SONDEO_MS);
    document.addEventListener('visibilitychange', revisar);
    return () => { vivo = false; clearTimeout(primera); clearInterval(t); document.removeEventListener('visibilitychange', revisar); };
  }, [fuente, version]);

  const contestar = useCallback(async (o: Oferta, si: boolean) => {
    const nombre = o.cliente.split(' ')[0];
    if (si) await fuente.aprobar(o.id); else await fuente.rechazar(o.id);
    setOferta(null);
    setConfirmacion(si ? `Listo, le avisamos a ${nombre}. El lugar queda apartado.` : `Va. Le preguntamos a alguien más de la lista.`);
    setVersion((x) => x + 1);
    setTimeout(() => setConfirmacion(null), 5000);
  }, [fuente]);

  const RUTA_DE: Record<VistaPedida, Ruta> = { agenda: '/agenda', clientes: '/clientes', lista_espera: '/lista-espera', ventas: '/ventas' };
  const ofertaRef = useRef<Oferta | null>(null);
  ofertaRef.current = oferta;
  const datosRef = useRef(datosEsquinas);
  datosRef.current = datosEsquinas;

  const asistente = useAsistente(fuente.datos(), {
    mostrarRespuesta: (r, pregunta) => ir('/respuesta', () => setRespuesta({ r, pregunta })),
    abrirVista: (v) => { ir(RUTA_DE[v]); return datosRef.current[RUTA_DE[v]] ?? 'Listo, ya está en pantalla.'; },
    contestarReagendamiento: async (avisar) => {
      const o = ofertaRef.current;
      if (!o) return 'No hay ningún aviso pendiente.';
      await contestar(o, avisar);
      return avisar ? `Listo, se le avisó a ${o.cliente.split(' ')[0]}.` : 'Va, no se le avisa.';
    },
  });
  const preguntar = asistente.preguntarTexto;

  // Escape regresa al orbe (R9).
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && ruta !== '/') ir('/'); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [ruta, ir]);

  // Foco al título de la vista nueva (lectores de pantalla y Tab en orden).
  useEffect(() => {
    if (ruta === '/') return;
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-enfocar]')?.focus());
  }, [ruta, respuesta]);

  const atajos: Atajo[] = [
    { ruta: '/agenda', texto: 'Agenda', dato: datosEsquinas['/agenda'] },
    { ruta: '/clientes', texto: mayuscula(v.clientes), dato: datosEsquinas['/clientes'] },
    { ruta: '/lista-espera', texto: 'Reagendamiento', dato: datosEsquinas['/lista-espera'] },
    { ruta: '/ventas', texto: 'Ventas', dato: datosEsquinas['/ventas'] },
  ];

  const enInicio = ruta === '/' || (ruta === '/respuesta' && !respuesta);
  const rutaVista: Ruta = enInicio ? '/' : ruta;

  return (
    <div className={`panel${enInicio ? ' panel--inicio' : ' panel--vista'}`}>
      <a className="saltar" href="#principal">Saltar al contenido</a>
      <header className="barra">
        <a href="/" className="barra__marca" onClick={(e) => { e.preventDefault(); ir('/'); }} aria-label="¡YAKéDO!, regresar al orbe">
          ¡YAK<span className="barra__e">é</span>DO!
        </a>
        <div className="barra__der">
          <p className="barra__negocio">{negocio.nombre}<span className="barra__demo">ejemplo</span></p>
          <Tema />
        </div>
      </header>

      <Aviso oferta={rutaVista === '/lista-espera' ? null : oferta} confirmacion={confirmacion} onContestar={contestar} />

      <main id="principal" className="principal">
        {enInicio ? (
          <Orbe modo="grande" estado={asistente.estado} modoVoz={asistente.modoVoz} dicho={asistente.dicho} oido={asistente.oido} volumen={asistente.volumen} onVoz={asistente.alternarVoz} onPreguntar={preguntar} saludo={saludoDelDia(negocio.dueno)} sugeridas={sugeridas(v)} />
        ) : (
          <>
            <div className="principal__arriba">
              <button type="button" className="regresar" onClick={() => ir('/')}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H6M11 6l-6 6 6 6" /></svg>
                <span>Inicio</span>
              </button>
              <Orbe modo="chico" estado={asistente.estado} modoVoz={asistente.modoVoz} dicho={asistente.dicho} oido={asistente.oido} volumen={asistente.volumen} onVoz={asistente.alternarVoz} onPreguntar={preguntar} />
            </div>
            {rutaVista === '/agenda' && <Agenda fuente={fuente} version={version} />}
            {rutaVista === '/clientes' && <Clientes fuente={fuente} />}
            {rutaVista === '/lista-espera' && <ListaEspera fuente={fuente} version={version} onContestar={contestar} />}
            {rutaVista === '/ventas' && <Ventas fuente={fuente} />}
            {rutaVista === '/respuesta' && respuesta && <Respuesta respuesta={respuesta.r} pregunta={respuesta.pregunta} onPreguntar={preguntar} />}
          </>
        )}
      </main>

      <Esquinas atajos={atajos} actual={rutaVista} ir={(r) => ir(r)} aviso={oferta ? '/lista-espera' : undefined} />
    </div>
  );
}
