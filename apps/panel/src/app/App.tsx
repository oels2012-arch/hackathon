/**
 * Panel del dueño · T-031 "escenario".
 * Siempre en pantalla: el orbe vivo (con su menú circular y sus preguntas de ejemplo), los dos botones de los lados
 * (Citas y Configuración), el fondo con profundidad que toma el color de la sección, el carril de tareas y el histórico.
 * Al centro, el escenario monta la escena activa (contrato en Escenario.tsx).
 */
import '../estilo/escenario.css';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { fuenteEjemplo, slugDeLaLiga } from '../datos/fuente';
import type { Oferta, RespuestaCompleta } from '../datos/esquemas';
import { Orbe } from '../orbe/Orbe';
import { regresarOrbe, senalar, volarOrbeA } from '../orbe/vuelo';
import { useAsistente, type VistaPedida } from '../asistente/useAsistente';
import { Aviso } from '../aviso/Aviso';
import { Historico } from '../historico/Historico';
import { anotarCambio } from '../historico/registro';
import { CarrilTareas } from '../tareas/CarrilTareas';
import { Chispas } from '../tareas/Chispas';
import { iniciarTarea } from '../tareas/tareas';
import { palabras } from '../palabras';
import { Tema } from './Tema';
import { Fondo } from './Fondo';
import { Barrido } from './Barrido';
import { Lados } from './Lados';
import { Escenario } from './Escenario';
import { ESCENA_INICIO, rutaDe, useRuta } from './ruta';
import { secciones as armarSecciones, seccionDe, type IdEscena, type Seccion } from './secciones';

const SONDEO_MS = 20_000;

const ESCENA_DE_VISTA: Record<VistaPedida, IdEscena> = {
  agenda: 'citas.dia',
  clientes: 'clientes.todos',
  lista_espera: 'citas.espera',
  ventas: 'ventas.dia',
};

function saludoDelDia(nombre: string) {
  const h = new Date().getHours();
  const s = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return `${s}, ${nombre}`;
}

export function App() {
  const fuente = useMemo(() => fuenteEjemplo(slugDeLaLiga()), []);
  const negocio = fuente.negocio();
  const v = palabras(negocio.vocabulario);
  const secciones = useMemo(() => armarSecciones(v), [v.clientes, v.persona, v.lugar, v.lugares, v.servicio]); // eslint-disable-line react-hooks/exhaustive-deps
  const { escena, ir } = useRuta();
  const idSeccion = seccionDe(escena);
  const seccion = secciones.find((s) => s.id === idSeccion)!;

  const [respuesta, setRespuesta] = useState<{ r: RespuestaCompleta; pregunta: string } | null>(null);
  const [oferta, setOferta] = useState<Oferta | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const irA = useCallback((e: IdEscena) => { setRespuesta(null); ir(e); }, [ir]);
  const irSeccion = useCallback((s: Seccion) => irA(s.inicio), [irA]);

  // Sondeo de "Actualizar lista de espera" (R24): cada 20 s, en pausa si la pestaña no se ve.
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

  // Contestar el aviso es un cambio real: tarea en el carril + anotación en el histórico.
  const contestar = useCallback(async (o: Oferta, si: boolean, via: 'voz' | 'clic' = 'clic') => {
    const nombre = o.cliente.split(' ')[0];
    const tarea = iniciarTarea({ texto: si ? `Avisándole a ${nombre}` : 'Buscando a alguien más', seccion: 'citas', destino: document.querySelector('.aviso')?.getBoundingClientRect() });
    try {
      if (si) await fuente.aprobar(o.id); else await fuente.rechazar(o.id);
      tarea.terminada(si ? `Le avisamos a ${nombre}` : 'Listo, seguimos buscando');
      anotarCambio({ que: `Lugar liberado · ${nombre}`, antes: 'Pendiente', despues: si ? 'Avisado' : 'Rechazado', via });
    } catch {
      tarea.error('No se pudo contestar');
      return;
    }
    setOferta(null);
    setConfirmacion(si ? `Listo, le avisamos a ${nombre}. El lugar queda apartado.` : `Va. Le preguntamos a alguien más de la lista.`);
    setVersion((x) => x + 1);
    setTimeout(() => setConfirmacion(null), 5000);
  }, [fuente]);

  const ofertaRef = useRef<Oferta | null>(null);
  ofertaRef.current = oferta;

  const asistente = useAsistente(fuente.datos(), {
    mostrarRespuesta: (r, pregunta) => setRespuesta({ r, pregunta }),
    abrirVista: (vista) => { irA(ESCENA_DE_VISTA[vista]); return 'Listo, ya está en pantalla.'; },
    contestarReagendamiento: async (avisar) => {
      const o = ofertaRef.current;
      if (!o) return 'No hay ningún aviso pendiente.';
      await contestar(o, avisar, 'voz');
      return avisar ? `Listo, se le avisó a ${o.cliente.split(' ')[0]}.` : 'Va, no se le avisa.';
    },
  });

  // Escape regresa a Hoy.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && (escena !== ESCENA_INICIO || respuesta)) irA(ESCENA_INICIO); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [escena, respuesta, irA]);

  // Para probar desde la consola en desarrollo (y para las capturas): window.yakedo.iniciarTarea(...)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { yakedo: unknown }).yakedo = { iniciarTarea, anotarCambio, volarOrbeA, regresarOrbe, senalar, ir: irA };
  }, [irA]);

  const clicSub = (e: MouseEvent, id: IdEscena) => { e.preventDefault(); irA(id); };

  return (
    <div className="panel" data-seccion={idSeccion}>
      <Fondo seccion={idSeccion} />
      <a className="saltar" href="#escenario">Saltar al contenido</a>
      <header className="barra">
        <a href="/" className="barra__marca" onClick={(e) => { e.preventDefault(); irA(ESCENA_INICIO); }} aria-label="¡YAKéDO!, regresar a Hoy">
          ¡YAK<span className="barra__e">é</span>DO!
        </a>
        <div className="barra__der">
          <p className="barra__negocio">{negocio.nombre}<span className="barra__demo">ejemplo</span></p>
          <Tema />
        </div>
      </header>

      <Aviso oferta={escena === 'citas.espera' ? null : oferta} confirmacion={confirmacion} onContestar={(o, si) => contestar(o, si)} />

      <main className="principal">
        <Orbe
          estado={asistente.estado}
          modoVoz={asistente.modoVoz}
          dicho={asistente.dicho}
          oido={asistente.oido}
          volumen={asistente.volumen}
          onVoz={asistente.alternarVoz}
          onPreguntar={asistente.preguntarTexto}
          saludo={escena === ESCENA_INICIO && !respuesta ? saludoDelDia(negocio.dueno) : undefined}
          preguntas={seccion.preguntas}
          secciones={secciones}
          seccion={idSeccion}
          onSeccion={irSeccion}
        />

        <div id="escenario" className="escenario-zona" tabIndex={-1}>
          {seccion.subsecciones.length > 1 && (
            <nav className="subsecciones" aria-label={`${seccion.nombre}: subsecciones`} data-seccion={idSeccion}>
              <ul className="subsecciones__lista">
                {seccion.subsecciones.map((s) => (
                  <li key={s.escena}>
                    <a href={rutaDe(s.escena)} className="subsecciones__op" aria-current={s.escena === escena && !respuesta ? 'page' : undefined} onClick={(e) => clicSub(e, s.escena)}>
                      {s.nombre}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <Escenario
            escena={escena}
            seccion={seccion}
            fuente={fuente}
            version={version}
            onContestar={(o, si) => contestar(o, si)}
            respuesta={respuesta}
            onPreguntar={asistente.preguntarTexto}
          />
        </div>
      </main>

      <Lados secciones={secciones} actual={idSeccion} ir={irSeccion} />

      <footer className="pie">
        <CarrilTareas />
        <Historico />
      </footer>

      <Chispas />
      <Barrido seccion={idSeccion} />
    </div>
  );
}
