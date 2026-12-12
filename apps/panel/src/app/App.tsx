/**
 * Panel del dueño · T-031 "escenario", integrado.
 * Jerarquía (de lo más importante a lo menos):
 *   1. La ESCENA al centro (insight + gráfico). En reposo no hay escena: el orbe grande ocupa el centro.
 *   2. El orbe: grande en reposo; con escena se hace pequeño y baja al "dock" (orbe + una línea + caja de texto).
 *   3. Subsecciones como chips discretos arriba de la escena.
 *   4. Abajo, sin tapar nada: aviso de la lista de espera, carril de tareas y el dock. Histórico en su esquina.
 * Hablar (orbe → Hablar, o el micrófono de la caja) y escribir hacen lo mismo: useCerebro.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { fuenteEjemplo, slugDeLaLiga } from '../datos/fuente';
import { SLUG_POR_DEFECTO } from '../datos/ejemplo';
import type { Oferta } from '../datos/esquemas';
import { base } from '../escenas/datos';
import { Orbe } from '../orbe/Orbe';
import { regresarOrbe, senalar, volarOrbeA } from '../orbe/vuelo';
import { Aviso } from '../aviso/Aviso';
import { Historico } from '../historico/Historico';
import { anotarCambio } from '../historico/registro';
import { CarrilTareas } from '../tareas/CarrilTareas';
import { Chispas } from '../tareas/Chispas';
import { iniciarTarea } from '../tareas/tareas';
import { Conexiones } from '../conexiones/Conexiones';
import { miPlan, type Plan } from '../plan';
import type { IdOpcion } from '../escenas/Config';
import { palabras } from '../palabras';
import { Tema } from './Tema';
import { Fondo } from './Fondo';
import { Barrido } from './Barrido';
import { Lados } from './Lados';
import { Escenario } from './Escenario';
import { ESCENA_INICIO, rutaDe, useRuta } from './ruta';
import { secciones as armarSecciones, seccionDe, type IdEscena, type Seccion } from './secciones';
import { ocuparLugar, propuestaPara, type Liberado } from './acciones';
import { useCerebro } from './useCerebro';

const SONDEO_MS = 20_000;

function saludoDelDia(nombre: string) {
  const h = new Date().getHours();
  const s = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return `${s}, ${nombre}`;
}

function planInicial(): Plan {
  const q = new URLSearchParams(location.search).get('plan');
  return q === 'pro' || q === 'pro_recepcionista' ? q : 'gratis';
}

export function App() {
  const slug = useMemo(() => slugDeLaLiga(), []);
  // Un solo negocio de ejemplo para todo: las escenas, la voz y el aviso de la lista de espera ven los mismos datos.
  const fuente = useMemo(() => fuenteEjemplo(slug, slug === SLUG_POR_DEFECTO ? base().d : undefined), [slug]);
  const negocio = fuente.negocio();
  const v = palabras(negocio.vocabulario);
  const secciones = useMemo(() => armarSecciones(v), [v.clientes, v.persona, v.lugar, v.lugares, v.servicio]); // eslint-disable-line react-hooks/exhaustive-deps
  const { escena, ir } = useRuta();
  const reposo = escena === null;
  const idSeccion = seccionDe(escena ?? ESCENA_INICIO);
  const seccion = secciones.find((s) => s.id === idSeccion)!;

  const [datos, setDatos] = useState<unknown>(undefined);
  const [clave, setClave] = useState(0);
  const [oferta, setOferta] = useState<Oferta | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [plan, setPlan] = useState<Plan>(planInicial);
  const [conexiones, setConexiones] = useState(false);

  useEffect(() => {
    // Sin api-clientes configurada (demo publicada) no se pregunta: el negocio de ejemplo arranca en Gratis.
    if (new URLSearchParams(location.search).get('plan') || !import.meta.env.VITE_API) return;
    miPlan().then((e) => setPlan(e.plan), () => {});
  }, []);

  /** Cambiar de escena con un clic: sin datos (la escena usa el negocio de ejemplo). */
  const irA = useCallback((e: IdEscena | null) => {
    setDatos(undefined);
    setConexiones(false);
    setClave((c) => c + 1);
    ir(e);
  }, [ir]);
  const irSeccion = useCallback((s: Seccion) => irA(s.inicio), [irA]);

  // Sondeo de "Actualizar lista de espera" (R24): cada 20 s, en pausa si la pestaña no se ve.
  useEffect(() => {
    let vivo = true;
    const revisar = () => {
      if (document.hidden) return;
      fuente.ofertas().then((os) => vivo && setOferta((o) => (o?.id.startsWith('local-') ? o : os[0] ?? null)), () => {});
    };
    const primera = setTimeout(revisar, 2500);
    const t = setInterval(revisar, SONDEO_MS);
    document.addEventListener('visibilitychange', revisar);
    return () => { vivo = false; clearTimeout(primera); clearInterval(t); document.removeEventListener('visibilitychange', revisar); };
  }, [fuente, version]);

  // Contestar el aviso es un cambio real: tarea en el carril + anotación en el histórico.
  const contestar = useCallback(async (o: Oferta, si: boolean, via: 'voz' | 'clic' = 'clic') => {
    const nombre = o.cliente.split(' ')[0];
    setOferta(null);
    const tarea = iniciarTarea({ texto: si ? `Avisándole a ${nombre}` : 'Buscando a alguien más', seccion: 'citas' });
    try {
      let deshacer: (() => void) | undefined;
      if (o.id.startsWith('local-')) { await new Promise((r) => setTimeout(r, 900)); if (si) deshacer = ocuparLugar(o); }
      else if (si) await fuente.aprobar(o.id); else await fuente.rechazar(o.id);
      tarea.terminada(si ? `Le avisamos a ${nombre}` : 'Listo, seguimos buscando');
      anotarCambio({ que: `Lugar liberado · ${nombre}`, antes: 'Pendiente', despues: si ? 'Avisado' : 'Rechazado', via, deshacer: deshacer ? () => { deshacer!(); setClave((c) => c + 1); } : undefined });
    } catch {
      tarea.error('No se pudo contestar');
      return;
    }
    setConfirmacion(si ? `Listo: ${nombre} tiene el lugar.` : 'Va. Le preguntamos a alguien más.');
    setVersion((x) => x + 1);
    setClave((c) => c + 1);
    setTimeout(() => setConfirmacion(null), 4000);
  }, [fuente]);

  const cerebro = useCerebro({
    seccion: idSeccion,
    plan,
    mostrar: (e, d) => { setDatos(d); setConexiones(false); setClave((c) => c + 1); ir(e); },
    refrescar: () => { setDatos(undefined); setClave((c) => c + 1); },
    abrirConexiones: () => { if (escena !== 'config.inicio') ir('config.inicio'); setConexiones(true); },
    alLiberar: (l: Liberado) => { const p = propuestaPara(l); if (p) setOferta(p); },
    alCambiarPlan: setPlan,
  });

  // Opciones grandes de Configuración.
  const elegirOpcion = useCallback(async (id: IdOpcion) => {
    const gratis = plan === 'gratis';
    if (id === 'plan') { const p = await cerebro.pagar('Tu plan'); if (p) setPlan(p); return; }
    if (id === 'alma') { if (gratis) await cerebro.pagar('El alma de tu asistente'); return; }
    if (id === 'conexiones') {
      if (!gratis) { setConexiones(true); return; }
      const p = await cerebro.pagar('Conectar tu WhatsApp e Instagram', 'pro_recepcionista');
      if (p) setConexiones(true);
      return;
    }
    if (id === 'equipo') irA('equipo.horarios');
    else if (id === 'negocio') irA('hoy.lugares');
    else if (id === 'servicios') irA('ventas.servicio');
    else cerebro.escribir('¿Cuál es la liga de mis reservas?');
  }, [plan, cerebro, irA]);

  const datosEscena = escena === 'config.inicio' ? { plan, onElegir: (id: IdOpcion) => void elegirOpcion(id) } : datos;

  // Al abrir Conexiones, se trae a la vista (no se queda escondida bajo el pie).
  useEffect(() => {
    if (!conexiones) return;
    const t = setTimeout(() => document.querySelector('.escenario-conexiones')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    return () => clearTimeout(t);
  }, [conexiones]);

  // Escape regresa al reposo.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !reposo && !document.querySelector('[data-paywall]')) irA(null); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [reposo, irA]);

  // El pie (aviso + tareas + dock) es fijo: su alto se reserva abajo para que nunca tape la escena.
  const pie = useRef<HTMLElement>(null);
  const [altoPie, setAltoPie] = useState(0);
  useLayoutEffect(() => {
    const el = pie.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAltoPie(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Para probar desde la consola en desarrollo (y para las capturas): window.yakedo.escribir('…')
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { yakedo: unknown }).yakedo = { iniciarTarea, anotarCambio, volarOrbeA, regresarOrbe, senalar, ir: irA, escribir: cerebro.escribir, cerebro };
  }, [irA, cerebro]);

  const clicSub = (e: MouseEvent, id: IdEscena) => { e.preventDefault(); irA(id); };

  const propsOrbe = {
    estado: cerebro.estado,
    modoVoz: cerebro.escuchando,
    dicho: cerebro.dicho,
    oido: cerebro.oido,
    volumen: cerebro.volumen,
    onVoz: cerebro.alternarVoz,
    onPreguntar: cerebro.escribir,
    preguntas: seccion.preguntas,
    sugeridas: cerebro.sugerencias,
    secciones,
    seccion: idSeccion,
    onSeccion: irSeccion,
  };

  return (
    <div className="panel" data-seccion={idSeccion} data-modo={reposo ? 'reposo' : 'escena'} style={{ '--alto-pie': `${altoPie}px` } as CSSProperties}>
      <Fondo seccion={idSeccion} />
      <a className="saltar" href="#escenario">Saltar al contenido</a>
      <header className="barra">
        <a href="/" className="barra__marca" onClick={(e) => { e.preventDefault(); irA(null); }} aria-label="¡YAKéDO!, regresar al inicio">
          ¡YAK<span className="barra__e">é</span>DO!
        </a>
        <div className="barra__der">
          <p className="barra__negocio">{negocio.nombre}<span className="barra__demo">ejemplo</span></p>
          <Tema />
        </div>
      </header>

      {!reposo && seccion.subsecciones.length > 1 && (
        <nav className="subsecciones" aria-label={`${seccion.nombre}: subsecciones`} data-seccion={idSeccion}>
          <ul className="subsecciones__lista">
            {seccion.subsecciones.map((s) => (
              <li key={s.escena}>
                <a href={rutaDe(s.escena)} className="subsecciones__op" aria-current={s.escena === escena ? 'page' : undefined} onClick={(e) => clicSub(e, s.escena)}>
                  {s.nombre}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <main id="escenario" className="principal" tabIndex={-1}>
        {reposo ? (
          <Orbe {...propsOrbe} modo="grande" saludo={saludoDelDia(negocio.dueno)} />
        ) : (
          <>
            <Escenario escena={escena} seccion={seccion} datos={datosEscena} clave={clave} vocabulario={negocio.vocabulario} />
            {escena === 'config.inicio' && conexiones && (
              <div className="escenario-conexiones"><Conexiones abiertoAlInicio /></div>
            )}
          </>
        )}
      </main>

      <Lados secciones={secciones} actual={reposo ? null : idSeccion} ir={irSeccion} />

      <footer ref={pie} className="pie">
        <Aviso oferta={escena === 'citas.espera' ? null : oferta} confirmacion={confirmacion} onContestar={(o, si) => contestar(o, si)} />
        <CarrilTareas />
        {!reposo && <Orbe {...propsOrbe} modo="dock" />}
      </footer>
      <Historico />

      <Chispas />
      <Barrido seccion={idSeccion} />
    </div>
  );
}
