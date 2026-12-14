/**
 * T-031 · El asistente gratis, de punta a punta. Hablar y escribir hacen lo mismo:
 *   texto → entender() → pasos (acciones.ts) → cada paso: cambia la escena, el orbe vuela a lo que importa
 *   y dice su frase. Si hay varias órdenes, cada una es una tarea en el carril (corren en paralelo) y al
 *   terminar se anota en el histórico. Lo de paga abre el paywall.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVozGratis } from '../voz/useVozGratis';
import { entender, siONo, type Entendido } from '../voz/entender';
import { elegirOpcion } from '../voz/opciones';
import { propuestaActual } from '../datos/almacen';
import { responder, FIJAS, type Respuesta } from '../voz/respuestas';
import { hablar, nivelSalida, type Hablando } from '../voz/hablar';
import { conDetalle, ponerMicro, type EstadoMicro } from '../voz/micro';
import { senalarDe } from '../escenas';
import { senalar } from '../orbe/vuelo';
import { iniciarTarea } from '../tareas/tareas';
import { anotarCambio } from '../historico/registro';
import { abrirPaywall, type Plan } from '../plan';
import { contextoDemo, esDePaga, esperaActual, planearTodo, type Liberado } from './acciones';
import { entrarDemo } from '../asistente/gastoDemo';
import { enfocarCaja, estadoEdicion, estaEscribiendo, suscribirEdicion } from '../edicion/edicion';
import type { IdEscena, IdSeccion } from './secciones';

export type EstadoCerebro = 'reposo' | 'escuchando' | 'pensando' | 'hablando';

interface Manos {
  seccion: IdSeccion;
  plan: Plan;
  /** Pone la escena con sus datos (la escena anima el cambio). */
  mostrar: (escena: IdEscena, datos?: unknown) => void;
  /** Después de deshacer un cambio: la escena vuelve a leer los datos. */
  refrescar: () => void;
  abrirConexiones: () => void;
  /** T-051 · Configuración → Tu página de citas. */
  abrirPaginaCitas: () => void;
  alLiberar: (l: Liberado) => void;
  alCambiarPlan: (p: Plan) => void;
  /** false = respuestas solo escritas y animadas (demo gratis). */
  conVoz?: boolean;
  /** Oír primero con el navegador (Web Speech) y Whisper solo de respaldo. */
  preferirNavegador?: boolean;
  /** Boca propia (demo /pro): el asistente de ElevenLabs dice la frase con la voz IQUORA. */
  decir?: (texto: string) => Promise<Hablando>;
  /**
   * Pendiente 9 · Lo que la voz no entendió pero el catálogo de respuestas sí ("¿cuál fue mi mejor día?"):
   * la pantalla se arma con lo que se preguntó y regresa la frase para decirla. null = tampoco lo sabe.
   */
  consultar?: (texto: string) => string | null;
  /**
   * Voz que actúa · Hay un aviso con botones "Sí / No" (lista de espera): contestarlo hablando es picar el botón.
   * Regresa false si no había aviso.
   */
  contestarAviso?: (si: boolean) => boolean;
  /** ¿Hay un aviso con "Sí / No" en pantalla? */
  hayAviso?: () => boolean;
  /** Voz que actúa (/pro) · El panel ya hizo lo que el dueño dijo a la otra voz: se le cuenta al asistente. */
  alActuarSolo?: (dicho: string) => void;
}

/** Pendiente 8 · WhatsApp e Instagram: las dos ventanas de "Próximamente" (se descargan al pedirlas). */
const abrirProximamente = () => { void import('../conexiones/Proximamente').then((x) => x.abrirProximamente()); };

/** Sin voz: la frase se queda en pantalla el tiempo de leerla. */
const leer = (texto: string): Hablando => {
  let fin!: () => void;
  const termino = new Promise<void>((ok) => { fin = ok; });
  const t = setTimeout(() => fin(), Math.min(4000, 600 + texto.length * 35));
  return { termino, callar: () => { clearTimeout(t); fin(); } };
};

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lo que tarda la escena en armar su gráfico antes de que el orbe vuele a señalarlo. */
const ANTES_DE_SENALAR_MS = 900;
/** Mínimo en pantalla por paso cuando hay cambio (la escena anima el antes → después en ~3 s). */
const MIN_CAMBIO_MS = 3400;
const MIN_CONSULTA_MS = 1600;

export function useCerebro(manos: Manos) {
  const m = useRef(manos);
  m.current = manos;
  const [estado, setEstado] = useState<EstadoCerebro>('reposo');
  const [dicho, setDicho] = useState('');
  const [sugerencias, setSugerencias] = useState<string[]>([]);
  /** Las opciones que están en pantalla para picar (decir "la segunda" elige esa). */
  const opciones = useRef<string[]>([]);
  opciones.current = sugerencias;
  /** ms desde que se entendió la frase hasta que la escena cambió. */
  const [demora, setDemora] = useState<number | null>(null);
  const boca = useRef<Hablando | null>(null);
  const turno = useRef(0);
  /** Turno de la presentación del inicio (0 = no se está presentando). */
  const presentacion = useRef(0);
  /** Lo que dice la línea ahora (para no repetir el "listo" si la voz ya lo dijo). */
  const dichoRef = useRef('');
  dichoRef.current = dicho;

  /**
   * Voz que actúa · Lo dicho contesta los botones de la pantalla: el "Sí / No" del aviso (si no hay un cambio esperando
   * su sí, que va primero) o una de las opciones para picar ("la segunda"). null = no contesta ningún botón.
   */
  const respuestaABotones = (texto: string): { tipo: 'aviso'; si: boolean } | { tipo: 'opcion'; texto: string } | null => {
    const sn = propuestaActual() ? null : siONo(texto);
    if (sn && m.current.contestarAviso?.(sn === 'si')) return { tipo: 'aviso', si: sn === 'si' };
    const k = elegirOpcion(texto, opciones.current);
    return k !== null ? { tipo: 'opcion', texto: opciones.current[k]! } : null;
  };

  const decir = useCallback(async (r: Respuesta, mio: number) => {
    if (mio !== turno.current) return;
    dichoRef.current = r.texto;
    setDicho(r.texto);
    setEstado('hablando');
    boca.current?.callar();
    const b = m.current.decir ? await m.current.decir(r.texto) : m.current.conVoz === false ? leer(r.texto) : await hablar(r);
    boca.current = b;
    await b.termino;
  }, []);

  /** Termina el turno: el orbe descansa y, al rato, la línea vuelve a las preguntas de ejemplo. */
  const terminar = useCallback((mio: number) => {
    if (mio !== turno.current) return;
    setEstado('reposo');
    setTimeout(() => { if (mio === turno.current) setDicho(''); }, 6000);
  }, []);

  const pagar = useCallback(async (motivo: string, recomendado?: 'pro' | 'negocio') => {
    const p = await abrirPaywall(motivo, recomendado ? { recomendado } : {});
    if (p) m.current.alCambiarPlan(p);
    return p;
  }, []);

  const procesar = useCallback(async (e0: Entendido, via: 'voz' | 'clic'): Promise<void> => {
    let e = e0;
    const mio = ++turno.current;
    const t0 = performance.now();
    // Voz que actúa · Contestar hablando = picar el botón que está en pantalla.
    const dicho0 = e.intenciones.map((i) => i.frase).join(' ');
    const r = respuestaABotones(dicho0);
    if (r?.tipo === 'aviso') {
      setSugerencias([]);
      await decir({ piezas: [], texto: r.si ? 'Va, le aviso.' : 'Va, le preguntamos a alguien más.' }, mio);
      terminar(mio);
      return;
    }
    if (r?.tipo === 'opcion') e = entender(r.texto, contextoDemo(m.current.seccion));
    setSugerencias([]);

    // "¿Por qué…?", "¿qué me recomiendas?": análisis libre = IA de Pro (aunque toque un tema del catálogo).
    if (esDePaga(e.normal) && m.current.plan === 'gratis') {
      await decir({ piezas: [], texto: 'Eso lo analiza la IA de Pro.' }, mio);
      terminar(mio);
      await pagar('Análisis con IA');
      return;
    }
    if (!e.ok) {
      const frase = e.intenciones[0]?.frase ?? '';
      const otra = frase ? m.current.consultar?.(frase) : null;
      if (otra) { await decir({ piezas: [], texto: otra }, mio); terminar(mio); return; }
      setSugerencias(e.sugerencias);
      const texto = frase ? FIJAS.no_entendi : FIJAS.no_te_escuche;
      await decir({ piezas: [{ t: 'f', id: frase ? 'no_entendi' : 'no_te_escuche' }], texto }, mio);
      terminar(mio);
      return;
    }

    const pasos = planearTodo(e, { plan: m.current.plan });
    const vocab = contextoDemo().vocabulario;

    // Tareas en el carril: todas arrancan juntas y cada una termina por su lado.
    const conTarea = pasos.filter((p) => pasos.length > 1 || p.cambio);
    // Arrancan cuando la primera escena ya está montada: así la chispa del orbe vuela hasta lo que cambia.
    const arrancar = () => conTarea.forEach((p, k) => {
      const t = iniciarTarea({ texto: p.tarea.trabajando, seccion: p.tarea.seccion, destino: p === pasos[0] ? senalarDe(p.escena) : undefined });
      const dura = 1100 + k * 650 + Math.random() * 500;
      const paso0 = performance.now();
      const avance = setInterval(() => t.avance(Math.min(0.92, (performance.now() - paso0) / dura)), 120);
      setTimeout(() => {
        clearInterval(avance);
        t.terminada(p.tarea.lista);
        if (p.cambio) {
          anotarCambio({
            ...p.cambio, via,
            deshacer: p.deshacer ? () => { p.deshacer!(); m.current.refrescar(); } : undefined,
          });
        }
      }, dura);
    });
    setTimeout(arrancar, 500);

    for (const [k, p] of pasos.entries()) {
      if (mio !== turno.current) return;
      m.current.mostrar(p.escena, p.datos);
      if (p.abrir === 'pagina-citas') m.current.abrirPaginaCitas();
      if (p.abrir === 'proximamente') abrirProximamente();
      if (k === 0) setDemora(Math.round(performance.now() - t0));
      // Lo escribió: con la escena nueva, la caja de abajo es otra; el foco pasa a ella para seguir escribiendo.
      if (k === 0 && via === 'clic' && estaEscribiendo()) setTimeout(() => enfocarCaja(), 0);
      const r = responder(p.intencion, p.hechos, vocab);
      const hablando = decir(r, mio);
      // El orbe vuela a lo que importa cuando la escena ya armó su gráfico.
      const vuelo = espera(ANTES_DE_SENALAR_MS).then(() => (mio === turno.current ? senalar(senalarDe(p.escena), 1400) : undefined));
      await Promise.all([hablando, vuelo, espera(p.cambio ? MIN_CAMBIO_MS : MIN_CONSULTA_MS)]);
      if (mio !== turno.current) return;
      if (p.liberado) m.current.alLiberar(p.liberado);
      if (p.abrir === 'conexiones') m.current.abrirConexiones();
      if (p.paga) {
        setEstado('reposo');
        const plan = await pagar(p.paga.motivo, p.paga.recomendado);
        if (plan && p.intencion.datos.opcion === 'conexiones') m.current.abrirConexiones();
      }
    }
    // Voz que actúa · Se le preguntó algo hablando ("¿Lo guardo?", "¿A cuánto?"): al terminar de decirlo, escucha la
    // respuesta sin tener que tocar el micrófono (que además queda detrás de la ventana del cambio).
    if (via === 'voz' && (propuestaActual() || esperaActual())) setArmado(true);
    terminar(mio);
    // Y si lo escribió, la caja vuelve a tener el foco para contestar escribiendo (se apagó mientras pensaba).
    if (via === 'clic' && (propuestaActual() || esperaActual()) && estaEscribiendo()) setTimeout(() => enfocarCaja(), 0);
  }, [decir, pagar, terminar]);

  const voz = useVozGratis({
    contexto: () => contextoDemo(m.current.seccion),
    conVoz: false,
    preferirNavegador: manos.preferirNavegador,
    alEntender: (e) => { void procesar(e, 'voz'); },
    alSinSesion: () => entrarDemo(),
  });

  // Tope de voz del día: el aviso amable queda en la línea del asistente.
  useEffect(() => { if (voz.aviso) { turno.current++; setDicho(voz.aviso); setEstado('reposo'); } }, [voz.aviso]);

  /** Lo que el dueño dijo por voz a otro oído (el asistente de /pro): solo cambia la escena, sin contestar (contesta el asistente). */
  const mostrarSolo = useCallback((texto: string) => {
    // Voz que actúa · "Sí, dáselo" al aviso o "la segunda" a las opciones: igual que picar.
    const b = respuestaABotones(texto);
    if (b?.tipo === 'aviso') return true;
    const e = entender(b?.tipo === 'opcion' ? b.texto : texto, contextoDemo(m.current.seccion));
    if (!e.ok || esDePaga(e.normal)) return false;
    const [p] = planearTodo(e, { plan: m.current.plan });
    if (!p) return false;
    m.current.mostrar(p.escena, p.datos);
    if (p.abrir === 'pagina-citas') m.current.abrirPaginaCitas();
    if (p.abrir === 'proximamente') abrirProximamente();
    setTimeout(() => senalar(senalarDe(p.escena), 1400), ANTES_DE_SENALAR_MS);
    if (p.liberado) setTimeout(() => m.current.alLiberar(p.liberado!), MIN_CAMBIO_MS);
    if (p.cambio) anotarCambio({ ...p.cambio, via: 'voz', deshacer: p.deshacer ? () => { p.deshacer!(); m.current.refrescar(); } : undefined });
    // Lo de Configuración lo hizo el panel (proponer, preguntar el dato que falta o guardar): el asistente lo sabe.
    if (p.escena === 'config.inicio' && p.hechos.dicho) m.current.alActuarSolo?.(p.hechos.dicho);
    return true;
  }, []);

  /** ¿Lo que se dijo contesta un botón que está en pantalla? (sin hacer nada todavía). */
  const contestaBotones = useCallback((texto: string) => {
    if (!propuestaActual() && siONo(texto) && m.current.hayAviso?.()) return true;
    return elegirOpcion(texto, opciones.current) !== null;
  }, []);

  /** Escribir en la caja hace lo mismo que hablar. */
  const escribir = useCallback((texto: string) => {
    void procesar(entender(texto, contextoDemo(m.current.seccion)), 'clic');
  }, [procesar]);

  /**
   * Pendiente 10 · Presentación al abrir el panel: la frase se arma en la línea del orbe (escrita, sin voz: el
   * navegador no deja sonar nada antes del primer toque). Si el dueño ya hizo algo, no se encima.
   */
  const presentar = useCallback((texto: string) => {
    if (turno.current !== 0 || estado !== 'reposo') return;
    const mio = ++turno.current;
    presentacion.current = mio;
    setDicho(texto);
    setEstado('hablando');
    const b = leer(texto);
    boca.current = b;
    void b.termino.then(() => { if (presentacion.current === mio) presentacion.current = 0; terminar(mio); });
  }, [estado, terminar]);

  /** Pulido · Llegó una respuesta mientras se presentaba: el saludo se va (nunca se encima con lo que se preguntó). */
  const cancelarPresentacion = useCallback(() => {
    if (!presentacion.current || presentacion.current !== turno.current) { presentacion.current = 0; return; }
    presentacion.current = 0;
    turno.current++;
    boca.current?.callar();
    setDicho('');
    setEstado('reposo');
  }, []);

  // Pulido · Se guardó desde la ventana de edición (botón Guardar): la línea dice el "Listo: …" y no se queda en la
  // pregunta. Si fue con la voz ("sí"), el turno ya lo dice: no se pisa.
  useEffect(() => suscribirEdicion(() => {
    const e = estadoEdicion();
    if (e.fase !== 'aplicada' || !e.vista) return;
    const listo = e.vista.listo;
    setTimeout(() => {
      if (dichoRef.current === listo) return;
      const mio = ++turno.current;
      boca.current?.callar();
      setDicho(listo);
      setEstado('reposo');
      setTimeout(() => { if (mio === turno.current) setDicho(''); }, 6000);
    }, 0);
  }), []);

  const callar = useCallback(() => {
    turno.current++;
    boca.current?.callar();
    setEstado('reposo');
  }, []);

  /** T-043 · El dueño tocó el orbe mientras el asistente hablaba: escuchará en cuanto termine (sin cortarlo). */
  const [armado, setArmado] = useState(false);

  const alternarVoz = useCallback(() => {
    if (voz.estado === 'escuchando') { voz.parar(); return; }
    if (voz.estado === 'pensando') return;
    // Mientras contesta, tocar NO lo corta: arma (o desarma) el micrófono para escuchar al terminar.
    if (estado === 'hablando') { setArmado((a) => !a); return; }
    setArmado(false);
    callar();
    void voz.empezar();
  }, [voz, callar, estado]);

  // Terminó de hablar con el micrófono armado: escucha de una vez (el audio ya se desbloqueó en el toque).
  useEffect(() => {
    if (estado === 'hablando' || !armado) return;
    setArmado(false);
    if (voz.estado === 'reposo') void voz.empezar();
  }, [estado, armado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cómo pinta el orbe mi micrófono: abierto mientras escucha o está armado. Solo escribe cuando cambia
  // (en /pro el que manda es useAsistente y aquí no se toca).
  const microPuesto = useRef<EstadoMicro>('apagado');
  useEffect(() => {
    const v: EstadoMicro = voz.estado === 'escuchando' || armado ? 'abierto' : 'apagado';
    if (v !== microPuesto.current) { microPuesto.current = v; ponerMicro(v); }
  }, [voz.estado, armado]);

  // Volumen para el orbe (0..1), sin re-render por cuadro: mi micrófono (entrada) y la voz que contesta (salida).
  const leerMicro = voz.leerNivel;
  const volumen = useMemo(() => conDetalle(() => Math.max(leerMicro(), nivelSalida()), leerMicro, nivelSalida), [leerMicro]);

  useEffect(() => () => { boca.current?.callar(); }, []);

  const estadoVisible: EstadoCerebro = voz.estado === 'escuchando' || voz.estado === 'pensando' ? voz.estado : estado;
  return {
    estado: estadoVisible,
    escuchando: voz.estado === 'escuchando',
    oido: voz.textoOido,
    dicho: voz.estado === 'escuchando' ? '' : dicho,
    sugerencias,
    error: voz.error,
    tiempos: voz.tiempos,
    demora,
    volumen,
    escribir,
    mostrarSolo,
    contestaBotones,
    alternarVoz,
    callar,
    presentar,
    cancelarPresentacion,
    pagar,
  };
}
