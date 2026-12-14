/**
 * Panel del dueño · T-031 "escenario", integrado.
 * Jerarquía (de lo más importante a lo menos):
 *   1. La ESCENA al centro (insight + gráfico). En reposo no hay escena: el orbe grande ocupa el centro.
 *   2. El orbe: grande en reposo; con escena se hace pequeño y baja al "dock" (orbe + una línea + caja de texto).
 *   3. Subsecciones como chips discretos arriba de la escena.
 *   4. Abajo, sin tapar nada: aviso de la lista de espera, carril de tareas y el dock. Histórico en su esquina.
 * Hablar (orbe → Hablar, o el micrófono de la caja) y escribir hacen lo mismo: useCerebro.
 */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { fuenteEjemplo, slugDeLaLiga } from '../datos/fuente';
import { SLUG_POR_DEFECTO } from '../datos/ejemplo';
import type { Oferta } from '../datos/esquemas';
import { base } from '../escenas/datos';
import { Orbe } from '../orbe/Orbe';
import { regresarOrbe, senalar, volarOrbeA } from '../orbe/vuelo';
import { Aviso, textoAviso } from '../aviso/Aviso';
import { Historico } from '../historico/Historico';
import { AltaEnPanel } from '../pendientes/AltaEnPanel';
import { anotarCambio } from '../historico/registro';
import { CarrilTareas } from '../tareas/CarrilTareas';
import { Chispas } from '../tareas/Chispas';
import { iniciarTarea } from '../tareas/tareas';
import { PaginaCitas } from '../paginaCitas/PaginaCitas';
import { abrirPaywall, miPlan, type Plan } from '../plan';
import type { IdOpcion } from '../escenas/Config';
import { palabras } from '../palabras';
import { Tema } from './Tema';
import { Logo } from './Logo';
import { Loader } from './Loader';
import type { Hablando } from '../voz/hablar';
import { Fondo } from './Fondo';
import { Lados } from './Lados';
import { Escenario } from './Escenario';
import { ESCENA_INICIO, rutaDe, useRuta } from './ruta';
import { secciones as armarSecciones, seccionDe, type IdEscena, type Seccion } from './secciones';
import { ocuparLugar, propuestaPara, type Liberado } from './acciones';
import { useCerebro } from './useCerebro';
import { DEMO } from './demo';
import { useAsistente, type VistaPedida } from '../asistente/useAsistente';
import { useGastoDemo } from '../asistente/useGastoDemo';
import { pedirPase } from '../asistente/gastoDemo';
import { ContadorGasto } from '../asistente/ContadorGasto';
import type { RespuestaCompleta } from '../datos/esquemas';
import { Respuesta } from '../vistas/Respuesta';
import { escenaDeSeccion, seccionDeRespuesta } from '../vistas/tema';
import { preguntar as preguntarAlCatalogo } from '../orbe/catalogo';
import { entender } from '../voz/entender';
import { respuestaConcreta } from '../vistas/formas/concreta';
import { contextoDemo, esDePaga } from './acciones';
import { respuestaLocal } from '../asistente/enrutar';
import { FIJAS } from '../voz/respuestas';
import { HAY_API } from '../config';
import { traerCitasReales } from '../datos/citasReales';
import { prepararAudioAlPrimerGesto } from '../voz/desbloquear';
// T-053 · Marco en vidrio líquido: va al final para ganarle a escenario.css (que trae el Orbe).
import '../estilo/marco.css';
import '../estilo/marca.css'; // manual de marca (14 dic): va al final para que mande
import '../estilo/marcaSecciones.css'; // la marca por dentro de Citas, Configuración e Histórico

// T-053: Conexiones se descarga solo cuando se abre (no en la carga inicial).
const Conexiones = lazy(() => import('../conexiones/Conexiones').then((m) => ({ default: m.Conexiones })));

const ESCENA_DE_VISTA: Record<VistaPedida, IdEscena> = {
  agenda: 'citas.dia',
  clientes: 'clientes.todos',
  lista_espera: 'citas.espera',
  ventas: 'ventas.dia',
};
/** Pendiente 10 · Lo que se espera, ya asentado el panel, antes de presentarse. */
const PRESENTACION_MS = 1500;
/** Pendiente 9 · Órdenes que cambian algo: esas las hace siempre el panel (escena + confirmación), nunca el catálogo de respuestas. */
const ES_ORDEN = new Set(['citas.agendar', 'citas.reagendar', 'ventas.registrar']);
/** Créditos de IA del plan Pro al mes (plan/planes.ts). */
const CREDITOS_PRO = 180;

const SONDEO_MS = 20_000;
/** T-048 · Lo que tarda en entrar lo demás alrededor del orbe al irse el loader (escalera + barra + pie). */
const ENTRADA_RESTO_MS = 1100;

/** Cualquier color de CSS (oklab, oklch, rgb…) → #rrggbb, pintándolo en un lienzo de 1 px (lo entienden todas las barras). */
function aHex(color: string): string | null {
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const g = cv.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#010203';
    g.fillStyle = color;
    if (g.fillStyle === '#010203') return null; // el lienzo no entendió el color: no se toca nada
    g.fillRect(0, 0, 1, 1);
    const [r, v, a] = g.getImageData(0, 0, 1, 1).data;
    return '#' + [r, v, a].map((n) => (n ?? 0).toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

function saludoDelDia(nombre: string) {
  const h = new Date().getHours();
  const s = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  return `${s}, ${nombre}`;
}

function planInicial(): Plan {
  if (DEMO) return DEMO;
  const q = new URLSearchParams(location.search).get('plan');
  return q === 'pro' || q === 'negocio' ? q : 'gratis';
}

/**
 * Lo que la herramienta de voz `contestar_reagendamiento` le regresa a la IA. Nunca aprueba ni rechaza: el aviso queda
 * en pantalla esperando el toque del dueño. Pura (la prueba test/reagendamiento-dueno.test.ts).
 */
export function respuestaReagendamiento(o: Oferta | null): string {
  if (!o) return 'No hay ningún aviso pendiente.';
  return `El aviso está en pantalla: ${textoAviso(o)} Espera la confirmación del dueño: él toca "Sí, dáselo" o "No". `
    + 'Tú no lo apruebas ni lo rechazas; dile que lo tiene en pantalla.';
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
  /** T-051 · Configuración → Tu página de citas (ocupa el lugar de la escena). */
  const [paginaCitas, setPaginaCitas] = useState(false);
  /** Demo Pro: la pantalla que arma el asistente de ElevenLabs para una pregunta libre. */
  const [respuesta, setRespuesta] = useState<{ r: RespuestaCompleta; pregunta: string } | null>(null);
  /** T-052 · La respuesta pinta con el color de SU tema (preguntar por ventas desde Citas → naranja y su fondo). */
  const tema = respuesta ? seccionDeRespuesta(respuesta.r) : null;
  const colorSeccion = tema ?? idSeccion;
  /** Solo en desarrollo (capturas): simula que el asistente dice un texto, para ver qué se resalta. */
  const [ensayo, setEnsayo] = useState<string | null>(null);
  const [creditos, setCreditos] = useState(0);
  const [cargando, setCargando] = useState(true);
  /**
   * T-048 · Entrada: el loader es una capa encima del panel ya montado. El orbe grande es el mismo de la pantalla de
   * inicio: espera, se arma en su lugar y ahí se queda. Al irse el loader, lo demás entra alrededor (data-entrada) y,
   * ya asentado todo, se puede ofrecer el onboarding.
   */
  const [entradaOrbe, setEntradaOrbe] = useState<'espera' | 'arma' | undefined>('espera');
  const [entrando, setEntrando] = useState(false);
  const [asentado, setAsentado] = useState(false);
  useEffect(() => prepararAudioAlPrimerGesto(), []);
  const alArmarOrbe = useCallback(() => setEntradaOrbe((e) => (e === 'espera' ? 'arma' : e)), []);
  const alTerminarLoader = useCallback((saltado: boolean) => {
    setCargando(false);
    if (saltado) setEntradaOrbe(undefined);
  }, []);
  useEffect(() => {
    if (cargando) return;
    setEntrando(true);
    const t = setTimeout(() => { setEntrando(false); setAsentado(true); setEntradaOrbe(undefined); }, ENTRADA_RESTO_MS);
    return () => clearTimeout(t);
  }, [cargando]);
  // T-053 · Safari/Chrome del celular: sus barras y lo que queda detrás de ellas toman el color de la sección (día/noche).
  useEffect(() => {
    const pintar = () => {
      const panel = document.querySelector<HTMLElement>('.panel');
      if (!panel) return;
      const sonda = document.createElement('i');
      sonda.style.cssText = 'position:absolute;width:0;height:0;background:color-mix(in oklab, var(--color-fondo), var(--sec) var(--fondo-tinte))';
      panel.appendChild(sonda);
      const c = getComputedStyle(sonda).backgroundColor;
      sonda.remove();
      const hex = aHex(c);
      if (!hex) return;
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta); }
      meta.content = hex;
      document.documentElement.style.backgroundColor = hex;
      document.body.style.backgroundColor = hex;
    };
    const t = requestAnimationFrame(pintar);
    const obs = new MutationObserver(() => requestAnimationFrame(pintar));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    return () => { cancelAnimationFrame(t); obs.disconnect(); };
  }, [colorSeccion]);
  // T-053 · La barra de arriba toma su vidrio solo cuando ya se bajó (arriba del todo, sin franja).
  const [bajado, setBajado] = useState(false);
  useEffect(() => {
    const f = () => setBajado(scrollY > 8);
    f();
    addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  // T-053 · Ya asentado el panel, la voz de ElevenLabs (~1.5 MB, fuera de la carga inicial) se trae en segundo plano:
  // así el primer toque al orbe no espera la descarga.
  useEffect(() => {
    if (!asentado || DEMO === 'gratis') return;
    const traer = () => { void import('@elevenlabs/client').catch(() => {}); };
    const ric = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(traer, { timeout: 4000 }); else setTimeout(traer, 1500);
  }, [asentado]);
  const ofertaRef = useRef<Oferta | null>(null);
  /** Voz que actúa · El dueño contestó el aviso hablando (para que la IA no diga "no hay aviso"). */
  const avisoPorVoz = useRef<{ si: boolean; cuando: number } | null>(null);
  /** Voz que actúa · Avisarle al asistente de /pro lo que el panel ya hizo (se llena cuando existe el asistente). */
  const decirAgente = useRef<((t: string) => void) | null>(null);
  /** Demo Pro: la boca del asistente (voz IQUORA). Se llena cuando existe el asistente (más abajo). */
  const decirPro = useRef<((t: string) => Promise<Hablando>) | null>(null);
  /** El dueño ya tocó algo: desde aquí el asistente puede hablar solo (el navegador deja sonar el audio). */
  const interactuo = useRef(false);
  /** Cuándo el panel cambió la escena por su cuenta con lo que oyó (para no pisarla con mostrar_vista). */
  const ultimaLocal = useRef(0);

  useEffect(() => {
    // Sin api-clientes configurada (demo publicada) no se pregunta: el negocio de ejemplo arranca en Gratis.
    if (DEMO || new URLSearchParams(location.search).get('plan') || !HAY_API) return;
    miPlan().then((e) => setPlan(e.plan), () => {});
  }, []);

  // T-022: en la demo, las citas reales que se apartaron desde la página se suman al ejemplo (si la API falla o tarda >4 s, solo ejemplo).
  useEffect(() => {
    if (!DEMO || !HAY_API || slug !== SLUG_POR_DEFECTO) return;
    let vivo = true;
    // Solo `version` (no `clave`): la escena abierta no se reinicia; la siguiente que se abra ya trae las citas.
    traerCitasReales(fuente.datos()).then((n) => { if (vivo && n) setVersion((x) => x + 1); }, () => {});
    return () => { vivo = false; };
  }, [fuente, slug]);

  /** Cambiar de escena con un clic: sin datos (la escena usa el negocio de ejemplo). */
  const irA = useCallback((e: IdEscena | null) => {
    setDatos(undefined);
    setRespuesta(null);
    setConexiones(false);
    setPaginaCitas(false);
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
    // T-048: la primera revisión va de inmediato (antes 2.5 s): si el aviso llega a media entrada, el pie crece y el
    // orbe grande (centrado en lo que queda) brincaba ~45 px justo después de armarse. Así ya está desde el loader.
    const primera = setTimeout(revisar, 0);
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

  // Web (12 dic): los botones de precios llegan con ?pagar=pro|negocio y abren directo la pantalla de pago de ese plan.
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('pagar');
    if (q !== 'pro' && q !== 'negocio') return;
    const t = setTimeout(() => {
      void abrirPaywall(q === 'pro' ? 'Plan Pro' : 'Plan Negocio', { recomendado: q, escena: 'pago', compra: q }).then((p) => { if (p) setPlan(p); });
    }, 2200);
    return () => clearTimeout(t);
  }, []);

  const cerebro = useCerebro({
    seccion: idSeccion,
    plan,
    conVoz: DEMO !== 'gratis',
    preferirNavegador: DEMO === 'gratis',
    decir: DEMO === 'pro' ? (t: string) => decirPro.current!(t) : undefined,
    mostrar: (e, d) => { setDatos(d); setRespuesta(null); setConexiones(false); setPaginaCitas(false); setClave((c) => c + 1); ir(e); },
    refrescar: () => { setDatos(undefined); setClave((c) => c + 1); },
    abrirConexiones: () => { if (escena !== 'config.inicio') ir('config.inicio'); setConexiones(true); },
    abrirPaginaCitas: () => { if (escena !== 'config.inicio') ir('config.inicio'); setRespuesta(null); setConexiones(false); setPaginaCitas(true); },
    alLiberar: (l: Liberado) => { const p = propuestaPara(l); if (p) setOferta(p); },
    alCambiarPlan: setPlan,
    // Voz que actúa · "Sí, dáselo" / "No" dicho en voz al aviso de la lista de espera = picar su botón (lo dice el dueño).
    hayAviso: () => !!ofertaRef.current,
    contestarAviso: (si: boolean) => {
      const o = ofertaRef.current;
      if (!o) return false;
      avisoPorVoz.current = { si, cuando: Date.now() };
      void contestar(o, si, 'voz');
      return true;
    },
    // Voz que actúa (/pro) · Lo que el panel ya hizo con la voz del dueño se le cuenta al asistente (no dice "no pude").
    alActuarSolo: (dicho: string) => decirAgente.current?.(`El panel ya se encargó de lo que pidió el dueño y en pantalla dice: «${dicho}». Sí se puede hacer: no digas que no puedes. Dile eso mismo, corto.`),
    // Pendiente 9 · Lo que la voz no entendió pero sí tiene respuesta ("¿cuál fue mi mejor día?"): en pantalla, con su tema.
    consultar: (t: string) => {
      const r = respuestaLocal(t, fuente.datos());
      if (!r) return null;
      setRespuesta({ r, pregunta: t }); setConexiones(false); setPaginaCitas(false);
      if (escena === null) ir(ESCENA_INICIO);
      return r.frase;
    },
  });

  // Demo Pro: el asistente de ElevenLabs (voz IQUORA) contesta hablando y mueve las escenas con sus herramientas.
  ofertaRef.current = oferta;
  // Tope de gasto de toda la demo Pro (T-037): al llegar, sin IA ni voz; las escenas siguen.
  const demoGasto = useGastoDemo(DEMO === 'pro');
  const topado = DEMO === 'pro' && demoGasto.gasto.agotado;
  const [abrirGasto, setAbrirGasto] = useState(0);
  const asistente = useAsistente(fuente.datos(), {
    mostrarRespuesta: (r, pregunta) => { setRespuesta({ r, pregunta }); setConexiones(false); setPaginaCitas(false); if (escena === null) ir(ESCENA_INICIO); },
    abrirVista: (vista) => {
      // Si el panel ya armó la escena con lo que oyó (p. ej. "las ventas de ayer"), no se pisa.
      if (performance.now() - ultimaLocal.current > 5000) irA(ESCENA_DE_VISTA[vista]);
      return 'Listo, ya está en pantalla.';
    },
    alOir: (t) => {
      // Pendiente 6 (2.ª parte) · Lo que se oye y es una pregunta concreta se pinta con su forma (no la escena).
      const c = !esDePaga(t) ? respuestaConcreta(t, fuente.datos()) : null;
      if (c) { setRespuesta({ r: c.r, pregunta: t }); setConexiones(false); setPaginaCitas(false); if (escena === null) ir(ESCENA_INICIO); ultimaLocal.current = performance.now(); return; }
      if (cerebro.mostrarSolo(t)) ultimaLocal.current = performance.now();
    },
    mostrarEscena: (e, d) => { setDatos(d); setRespuesta(null); setConexiones(false); setPaginaCitas(false); setClave((c) => c + 1); ir(e); ultimaLocal.current = performance.now(); }, // T-054
    // Auditoría 11 dic (prompt injection): la voz NO contesta el aviso. Solo lo enseña; el sí o el no es un toque del
    // dueño en "Sí, dáselo" / "No" (los agentes proponen, el dueño decide). `avisar` se ignora a propósito.
    contestarReagendamiento: async () => {
      const o = ofertaRef.current;
      const v = avisoPorVoz.current;
      if (!o && v && Date.now() - v.cuando < 20_000) return `El dueño ya lo contestó con su voz (${v.si ? 'sí, que se lo den' : 'no'}). Ya quedó. Dile solo "Listo".`;
      if (o) {
        if (escena === 'citas.espera') ir(ESCENA_INICIO); // ahí el aviso no se pinta
        requestAnimationFrame(() => document.querySelector('.aviso')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      }
      return respuestaReagendamiento(o);
    },
  }, DEMO === 'pro' ? { conVoz: true, pase: () => pedirPase(), bloqueado: topado, alGastarVoz: (s) => demoGasto.sumar({ vozSegundos: s }) } : {});
  decirPro.current = asistente.decir;
  decirAgente.current = asistente.avisar;

  // Pro: el aviso de la lista de espera también se DICE (en /gratis solo se ve escrito).
  const avisoDicho = useRef<string | null>(null);
  useEffect(() => {
    if (DEMO !== 'pro' || !oferta || !interactuo.current || avisoDicho.current === oferta.id) return;
    avisoDicho.current = oferta.id;
    void asistente.decir(textoAviso(oferta));
  }, [oferta, asistente]);
  // Cada respuesta del asistente con IA gasta un crédito (en la demo se cuenta aquí).
  useEffect(() => {
    if (DEMO !== 'pro' || !asistente.dicho || topado) return;
    setCreditos((c) => c + 1);
    demoGasto.sumar({ respuestas: 1 });
    void demoGasto.refrescar();
  }, [asistente.dicho]); // eslint-disable-line react-hooks/exhaustive-deps
  const usaAgente = DEMO === 'pro' && !asistente.vozCaida && (asistente.modoVoz || asistente.estado !== 'reposo');
  // Si la voz IQUORA se cae (sin créditos o sin red), el orbe sigue escuchando con la voz propia del panel.
  useEffect(() => {
    if (DEMO === 'pro' && asistente.vozCaida && !cerebro.escuchando) cerebro.alternarVoz();
  }, [asistente.vozCaida]); // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * Pro: lo del catálogo lo hace el panel al instante; lo libre lo contesta la IA.
   * Pendiente 9 (Eddy, 12 dic) · Cada pregunta contesta LO QUE SE PREGUNTÓ: las órdenes y lo que la voz entiende
   * con su escena van al panel; lo que el catálogo de respuestas sabe (precios, horario, mejor día, "¿cuántos
   * clientes tengo?"…) se arma aquí con su tema y el asistente solo lo dice; a la IA llega lo que nadie sabe.
   */
  const preguntar = useCallback((t: string) => {
    interactuo.current = true;
    // Voz que actúa · Contesta un botón de la pantalla (Sí/No del aviso, "la segunda" de las opciones): como picarlo.
    if (cerebro.contestaBotones(t)) { cerebro.escribir(t); return; }
    const e = entender(t, contextoDemo(idSeccion));
    const paga = esDePaga(e.normal);
    const [i0] = e.intenciones;
    const orden = e.ok && e.intenciones.some((i) => ES_ORDEN.has(i.id) || (i.datos.accion !== undefined && i.datos.accion !== 'consultar'));
    // Pendiente 6 (2.ª parte) · La pregunta CONCRETA ("¿cuál es mi margen?", "¿quién vendió más?", "¿qué citas hay
    // hoy?", "¿cuál es mi día más fuerte?", "¿cómo voy?", "…contra la semana pasada") se contesta con SU forma, no con
    // la escena de la sección. Las órdenes y la navegación por secciones siguen igual.
    const concreta = !orden && !paga ? respuestaConcreta(t, fuente.datos()) : null;
    if (concreta) {
      setRespuesta({ r: concreta.r, pregunta: t }); setConexiones(false); setPaginaCitas(false);
      if (escena === null) ir(ESCENA_INICIO);
      if (DEMO === 'pro' && !topado && !asistente.vozCaida) void asistente.decir(concreta.r.frase);
      return;
    }
    if (DEMO !== 'pro') { cerebro.escribir(t); return; }
    // Configuración "a secas" (precios, horario, servicios): la escena dice "Aquí está tu configuración", no lo preguntado.
    const generica = e.ok && e.intenciones.length === 1 && i0?.id === 'config.inicio' && !i0.datos.accion
      && (!i0.datos.opcion || ['servicios', 'negocio', 'equipo'].includes(i0.datos.opcion)) && !(i0.datos.servicio && /\b(?:cuesta|vale|precio)/i.test(t));
    // T-044: precios y "este mes" no los explica bien la escena local.
    const libre = /cu[aá]nto (?:cuesta|vale|cobr)|precio|este mes|mes pasado/i.test(t);
    if (orden || i0?.datos.opcion === 'conexiones' || (e.ok && !paga && !libre && !generica)) { cerebro.escribir(t); return; }
    const r = paga ? null : respuestaLocal(t, fuente.datos());
    if (r) {
      setRespuesta({ r, pregunta: t }); setConexiones(false); setPaginaCitas(false);
      if (escena === null) ir(ESCENA_INICIO);
      if (!topado && !asistente.vozCaida) void asistente.decir(r.frase);
      return;
    }
    if (topado || asistente.vozCaida) cerebro.escribir(t);
    else void asistente.preguntarTexto(t);
  }, [cerebro, asistente, idSeccion, topado, fuente, escena, ir]);

  // Pendiente 10 · Al abrir, ya asentado el panel, se presenta una vez para quien nunca lo ha usado (qué es y qué pedirle).
  // Si al abrir sale primero el onboarding o un pago, espera a que se cierre (no se enciman).
  useEffect(() => {
    if (!asentado) return;
    const tapado = () => !!document.querySelector('.modo-alta, [data-paywall]');
    let t = 0;
    const revisar = window.setInterval(() => {
      if (tapado()) { clearTimeout(t); t = 0; return; }
      t ||= window.setTimeout(() => {
        clearInterval(revisar);
        if (!interactuo.current && !tapado()) cerebro.presentar(FIJAS.presentacion);
      }, PRESENTACION_MS);
    }, 250);
    return () => { clearInterval(revisar); clearTimeout(t); };
  }, [asentado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pulido (a) · Si llega una respuesta o cambia la escena mientras se presentaba, el saludo se va: nunca se encima.
  useEffect(() => { if (respuesta || escena !== null) cerebro.cancelarPresentacion(); }, [respuesta, escena]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opciones grandes de Configuración.
  const elegirOpcion = useCallback(async (id: IdOpcion) => {
    const gratis = plan === 'gratis';
    if (id === 'plan') { const p = await cerebro.pagar('Tu plan'); if (p) setPlan(p); return; }
    if (id === 'alma') { if (gratis) await cerebro.pagar('El alma de tu asistente'); else void asistente.preguntarTexto('¿Qué sabes de mi negocio?'); return; }
    if (id === 'conexiones') {
      if (!gratis) { setConexiones(true); return; }
      const p = await cerebro.pagar('Conectar tu WhatsApp e Instagram', 'negocio');
      if (p) setConexiones(true);
      return;
    }
    if (id === 'equipo') irA('equipo.horarios');
    else if (id === 'negocio') irA('hoy.lugares');
    else if (id === 'servicios') irA('ventas.servicio');
    else { setConexiones(false); setPaginaCitas(true); } // T-051 · 'reservas': Tu página de citas (Gratis y Pro)
  }, [plan, cerebro, irA, asistente]);

  const datosEscena = escena === 'config.inicio' ? { plan, onElegir: (id: IdOpcion) => void elegirOpcion(id) } : datos;

  // Al abrir Conexiones, se trae a la vista (no se queda escondida bajo el pie).
  useEffect(() => {
    if (!conexiones) return;
    const t = setTimeout(() => document.querySelector('.escenario-conexiones')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    return () => clearTimeout(t);
  }, [conexiones]);

  // Escape regresa al reposo.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !paginaCitas && !reposo && !document.querySelector('[data-paywall]')) irA(null); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [reposo, irA, paginaCitas]);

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
    (window as unknown as { yakedo: unknown }).yakedo = {
      iniciarTarea, anotarCambio, volarOrbeA, regresarOrbe, senalar, ir: irA, escribir: cerebro.escribir, cerebro,
      // T-052 · Arma la respuesta del catálogo como si la contestara el asistente, y simula que la dice.
      responder: (p: string) => { setRespuesta({ r: respuestaLocal(p, fuente.datos()) ?? preguntarAlCatalogo(p, fuente.datos()), pregunta: p }); if (escena === null) ir(ESCENA_INICIO); },
      hablar: (t: string, ms = 8000) => { setEnsayo(t); setTimeout(() => setEnsayo(null), ms); },
    };
  }, [irA, cerebro, fuente, escena, ir]);

  const clicSub = (e: MouseEvent, id: IdEscena) => { e.preventDefault(); irA(id); };

  // T-042 · La pestaña activa cambia cuando la escena nueva EMPIEZA a entrar (no antes de que salga la vieja).
  const [pestana, setPestana] = useState<IdEscena | null>(escena);
  const conEscenario = !reposo && !respuesta;
  useEffect(() => { if (!conEscenario) setPestana(escena); }, [conEscenario, escena]);
  const alEntrar = useCallback((id: IdEscena) => setPestana(id), []);
  // En el celular la tira de pestañas se desliza: la activa se trae al centro para que siempre se vea.
  const tira = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = tira.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el) return;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: quieto || cargando ? 'auto' : 'smooth' });
  }, [pestana, idSeccion, cargando]);

  const propsOrbe = {
    estado: usaAgente ? asistente.estado : cerebro.estado,
    modoVoz: usaAgente ? asistente.modoVoz : cerebro.escuchando,
    dicho: usaAgente ? asistente.dicho || cerebro.dicho : cerebro.dicho || (respuesta ? asistente.dicho : ''),
    oido: usaAgente ? asistente.oido : cerebro.oido,
    volumen: usaAgente ? asistente.volumen : cerebro.volumen,
    onVoz: DEMO === 'pro'
      ? () => { interactuo.current = true; if (asistente.vozCaida) { cerebro.alternarVoz(); return; } if (!asistente.modoVoz) cerebro.callar(); if (topado && !asistente.modoVoz) setAbrirGasto((n) => n + 1); else void asistente.alternarVoz(); }
      : () => { interactuo.current = true; cerebro.alternarVoz(); },
    onPreguntar: preguntar,
    preguntas: seccion.preguntas,
    sugeridas: cerebro.sugerencias,
    secciones,
    seccion: idSeccion,
    onSeccion: irSeccion,
  };

  return (
    <div className="panel" data-seccion={colorSeccion} data-modo={reposo ? 'reposo' : 'escena'} data-cargando={cargando || undefined} data-entrada={entrando || undefined} data-bajado={bajado || undefined} style={{ '--alto-pie': `${altoPie}px` } as CSSProperties}>
      <Fondo seccion={colorSeccion} escena={tema && tema !== idSeccion ? escenaDeSeccion(tema) : escena} />
      <a className="saltar" href="#escenario">Saltar al contenido</a>
      <header className="barra">
        <div className="barra__izq">
          {/* T-045 · Flecha para regresar a Inicio (conserva /pro o /gratis). Solo cuando hay escena. */}
          {!reposo && (
            <a href={rutaDe(null)} className="barra__atras" onClick={(e) => { e.preventDefault(); irA(null); }} aria-label="Regresar a Inicio">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12 H5 M11 5 L4 12 L11 19" /></svg>
            </a>
          )}
          <a href={rutaDe(null)} className="barra__marca" onClick={(e) => { e.preventDefault(); irA(null); }} aria-label="¡YAKéDO!, regresar al inicio">
            <Logo />
          </a>
        </div>
        <div className="barra__der">
          {DEMO ? (
            <div className="barra__plan" data-plan={DEMO}>
              <span className="barra__distintivo"><span className="barra__largo">Demo</span>{DEMO === 'pro' ? 'Pro' : 'gratis'}</span>
              {DEMO === 'pro' && <span className="barra__creditos" aria-label={`${creditos} de ${CREDITOS_PRO} créditos de IA usados`}>{creditos}/{CREDITOS_PRO} créditos IA</span>}
              {DEMO === 'pro' && <ContadorGasto gasto={demoGasto.gasto} abrir={abrirGasto} />}
              <a className="barra__saltar" href={DEMO === 'pro' ? '/gratis' : '/pro'}>{DEMO === 'pro' ? 'Ver gratis' : 'Ver Pro'}</a>
            </div>
          ) : (
            <p className="barra__negocio">{negocio.nombre}<span className="barra__demo">ejemplo</span></p>
          )}
          <Tema />
        </div>
      </header>

      {!reposo && seccion.subsecciones.length > 1 && (
        <nav className="subsecciones" aria-label={`${seccion.nombre}: subsecciones`} data-seccion={idSeccion}>
          <ul className="subsecciones__lista" ref={tira}>
            {seccion.subsecciones.map((s) => (
              <li key={s.escena}>
                <a href={rutaDe(s.escena)} className="subsecciones__op" aria-current={s.escena === pestana && !respuesta ? 'page' : undefined} onClick={(e) => clicSub(e, s.escena)}>
                  {s.nombre}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <main id="escenario" className="principal" tabIndex={-1}>
        {reposo ? (
          <Orbe {...propsOrbe} modo="grande" saludo={saludoDelDia(negocio.dueno)} entrada={entradaOrbe} />
        ) : (
          <>
            {respuesta
              ? <section className="escenario-marco" aria-label="Respuesta"><Respuesta respuesta={respuesta.r} pregunta={respuesta.pregunta} onPreguntar={preguntar} datos={fuente.datos()} hablando={ensayo !== null || propsOrbe.estado === 'hablando'} dicho={ensayo ?? propsOrbe.dicho} /></section>
              : escena === 'config.inicio' && paginaCitas
                ? <PaginaCitas slug={slug} onCerrar={() => setPaginaCitas(false)} />
                : <Escenario escena={escena} seccion={seccion} datos={datosEscena} clave={clave} vocabulario={negocio.vocabulario} alEntrar={alEntrar} />}
            {escena === 'config.inicio' && conexiones && (
              <div className="escenario-conexiones"><Suspense fallback={null}><Conexiones abiertoAlInicio /></Suspense></div>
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
      <AltaEnPanel vocabulario={negocio.vocabulario} listo={asentado} />

      <Chispas />
      {cargando && <Loader alOrbe={alArmarOrbe} alTerminar={alTerminarLoader} />}
    </div>
  );
}
