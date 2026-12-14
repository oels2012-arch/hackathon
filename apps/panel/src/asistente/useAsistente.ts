/**
 * Núcleo del Asistente del dueño (adr/0006): un solo agente de ElevenLabs (voz IQUORA), dos maneras de hablarle.
 * - Voz: sesión con micrófono; el agente escucha, llama herramientas del navegador y contesta en voz.
 * - Texto: sesión `textOnly`; mismas herramientas, contesta por escrito.
 * Si ElevenLabs no responde (sin internet, sin agente), cae al catálogo local: la demo nunca se queda muda.
 *
 * T-038 · Con `conVoz` (demo /pro) el asistente SIEMPRE contesta hablando con la voz IQUORA, también cuando el dueño
 * ESCRIBE: el texto se manda con sendUserMessage a la sesión de VOZ (webrtc) con el micrófono silenciado
 * (setMicMuted(true)) mientras el dueño no esté hablando. `decir(texto)` hace que el asistente lea en voz una frase
 * que ya armó el panel (respuestas del catálogo, aviso de la lista de espera). En /gratis nunca hay voz.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// T-053: el cliente de ElevenLabs (con LiveKit, ~1.5 MB) se descarga al abrir la primera plática, no al cargar el panel.
import type { Conversation } from '@elevenlabs/client';
import type { Datos } from '../datos/ejemplo';
import type { RespuestaCompleta } from '../datos/esquemas';
import { preguntar as preguntarLocal } from '../orbe/catalogo';
import { palabras } from '../palabras';
import { datosNegocio, ejecutarResponder, resumenParaVoz, type ParamsResponder } from './herramientas';
import { conDetalle, ponerMicro } from '../voz/micro';
import { Fichero } from './ficha';
import { anotarHecho, ejecutarConfigVoz, HERRAMIENTAS_CONFIG, type ParamsConfig } from './herramientasConfig';
import type { IdEscena } from '../app/secciones';
import { FIJAS } from '../voz/respuestas';
import { esConexiones, respuestaLocal } from './enrutar';

/**
 * Pendiente 10 (Eddy, 12 dic) · Saludo al abrir la voz con el orbe: la primera vez se PRESENTA (qué es y qué pedirle),
 * no pregunta "¿cómo estás?". Se manda como override del first_message (la config del agente no se toca:
 * el texto para ponerlo allá está en specs/T-050/saludo-v2.md). Las siguientes veces, sin saludo: escucha de una vez.
 */
export const SALUDO_VOZ = FIJAS.presentacion;
let presentado = false;

/**
 * Voz que actúa (14 dic) · Saludo repetido ("Hola, hola. Hola, don Beto, ¿cómo estás hoy?"). Causa: cuando la sesión de
 * voz se abría para LEER una frase del panel o contestar algo escrito, se mandaba first_message VACÍO pensando que así
 * no saludaba; ElevenLabs toma el vacío como "sin cambio" y decía el saludo de su configuración ("Hola, {{dueno}},
 * ¿cómo estás hoy?") encima de la presentación y de la frase. Ahora la primera frase de cada sesión NUNCA va vacía:
 *   - el dueño abre la voz con el orbe por primera vez → la presentación (una sola vez por página);
 *   - lo abre otra vez → "Te escucho." (corto, sin volver a presentarse);
 *   - se abre para decir una frase del panel → ESA frase es la primera (no se manda aparte: no se dice dos veces);
 *   - se abre para contestar algo escrito → "Déjame ver." mientras piensa.
 */
export function primerMensaje(o: { cual: 'voz' | 'texto'; microAbierto: boolean; presentado: boolean; frase?: string | null }): string {
  if (o.frase) return o.frase;
  if (o.cual === 'voz' && o.microAbierto) return o.presentado ? 'Te escucho.' : SALUDO_VOZ;
  return 'Déjame ver.';
}

/** T-043 · Con el micrófono en mute y el asistente callado tanto tiempo, la plática se cierra sola (no gasta de más). */
export const CIERRE_EN_MUTE_MS = 25_000;
/** 12 dic · Con el micrófono abierto y nadie hablando (ni el dueño ni el asistente) tanto tiempo, se cuelga en silencio. */
export const CIERRE_EN_SILENCIO_MS = 20_000;
/** Volumen del micrófono que cuenta como "el dueño está hablando" (para no colgarle a media frase). */
const UMBRAL_VOZ = 0.06;

export const AGENTE_ID = (import.meta.env.VITE_ELEVENLABS_AGENTE as string | undefined) || 'agent_2801m9kr7mgheqrvwst1360z4yk8';
const LIMITE_MS = 12_000;
/** Un token de ElevenLabs por página, pedido antes del toque (ver ficha.ts). */
const fichero = new Fichero(AGENTE_ID);

export type EstadoAsistente = 'reposo' | 'conectando' | 'escuchando' | 'pensando' | 'hablando';
type Sesion = Awaited<ReturnType<typeof Conversation.startSession>>;
export type VistaPedida = 'agenda' | 'clientes' | 'lista_espera' | 'ventas';

export interface Manos {
  /** La pantalla se transforma en una respuesta. */
  mostrarRespuesta: (r: RespuestaCompleta, pregunta: string) => void;
  /** Abre una vista completa. */
  abrirVista: (v: VistaPedida) => string;
  /** Contesta el aviso de reagendamiento pendiente. */
  contestarReagendamiento: (avisar: boolean) => Promise<string>;
  /** Lo que el asistente oyó decir al dueño por voz (para que el panel cambie la escena al instante). */
  alOir?: (texto: string) => void;
  /** T-054 · Pone una escena con sus datos (configurar y registrar venta). Sin ella, se abre la configuración por voz. */
  mostrarEscena?: (escena: IdEscena, datos?: unknown) => void;
}

/** Mensaje al agente para que lea una frase ya armada por el panel (no es una pregunta del dueño). */
const PREFIJO_LEER = 'Lee en voz alta exactamente esta frase, sin agregar nada y sin usar herramientas:';
export const pedirLectura = (texto: string) => `${PREFIJO_LEER} «${texto}»`;
export const esPedidoDeLectura = (m: string) => m.startsWith(PREFIJO_LEER);

export interface Boca { termino: Promise<void>; callar: () => void }

function variables(d: Datos) {
  const v = palabras(d.negocio.vocabulario);
  return {
    negocio: d.negocio.nombre,
    dueno: d.negocio.dueno,
    hoy: new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }),
    clientes: v.clientes,
    personas: v.personas,
    persona: v.persona,
    servicios: v.servicios,
    equipo: d.personas.map((p) => p.nombre).join(', '),
    catalogo: d.servicios.map((s) => `${s.nombre} ($${Math.round(s.precio_centavos / 100)})`).join(', '),
  };
}

/** Demo Pro (T-037): pase para la pasarela, tope de gasto y medición de la voz. Todo opcional. */
export interface OpcionesAsistente {
  /** Pase del negocio (/ia/pase) que se manda a ElevenLabs en `customLlmExtraBody`. null = sin pase. */
  pase?: () => Promise<string | null>;
  /** true = se llegó al tope: no se abre ElevenLabs; las preguntas las contesta el catálogo local. */
  bloqueado?: boolean;
  /** Cada 5 s de voz abierta se avisa (para el contador de gasto). */
  alGastarVoz?: (segundos: number) => void;
  /** T-038: true = todo se contesta en voz por la sesión webrtc (demo /pro), también lo escrito. */
  conVoz?: boolean;
}

const PASO_VOZ_S = 5;

export function useAsistente(datos: Datos, manos: Manos, opciones: OpcionesAsistente = {}) {
  const conVoz = !!opciones.conVoz;
  const [estado, setEstado] = useState<EstadoAsistente>('reposo');
  const [dicho, setDicho] = useState(''); // lo último que dijo el asistente
  const [oido, setOido] = useState(''); // lo último que entendió del dueño
  const [modoVoz, setModoVoz] = useState(false);
  const [sinRed, setSinRed] = useState(false);
  /** ElevenLabs colgó solo (sin créditos, sin red): el panel sigue con su propia voz (cerebro), como /gratis. */
  const [vozCaida, setVozCaida] = useState(false);
  /** Hay sesión de voz (webrtc) abierta, con o sin plática (también cuando solo lee lo escrito). */
  const [vozAbierta, setVozAbierta] = useState(false);
  const voz = useRef<Sesion | null>(null);
  const texto = useRef<Sesion | null>(null);
  const ultimaPregunta = useRef('');
  const esperando = useRef<((ok: boolean) => void) | null>(null);
  const manosRef = useRef(manos);
  manosRef.current = manos;
  const opcionesRef = useRef(opciones);
  opcionesRef.current = opciones;
  /** El dueño está hablando (micrófono abierto). Si no, la sesión de voz solo se usa para que el asistente hable. */
  const microAbierto = useRef(false);
  /** Quien espera a que el asistente termine de hablar (decir). */
  const alCallar = useRef<(() => void) | null>(null);
  const abriendo = useRef<Promise<Sesion> | null>(null);
  const cola = useRef<Promise<void>>(Promise.resolve());
  /** La frase que el panel quiere decir y abre la sesión: va como su primer mensaje (no se repite después). */
  const fraseInicial = useRef<string | null>(null);
  /** Frases del panel que el asistente está leyendo (sus mensajes no reemplazan el texto en pantalla). */
  const leyendo = useRef(0);
  /** Desde cuándo habla el asistente (para el contador de gasto de voz cuando el micrófono está cerrado). */
  const hablaDesde = useRef(0);
  /** T-043 · El dueño abrió la plática por voz (tocó el orbe). Desde ahí, tocar = mute / activar, no colgar. */
  const platica = useRef(false);
  /** Desde cuándo el micrófono está en mute con el asistente callado (para cerrar la plática sola). */
  const calladoDesde = useRef(0);

  const herramientas = useCallback(() => ({
    responder_en_pantalla: async (p: ParamsResponder) => {
      const r = ejecutarResponder(p, datos);
      manosRef.current.mostrarRespuesta(r, ultimaPregunta.current || r.titulo);
      esperando.current?.(true);
      return resumenParaVoz(r);
    },
    // T-044: respaldo para lo que no encaje en responder_en_pantalla (no cambia la pantalla).
    datos_negocio: async () => { esperando.current?.(true); return datosNegocio(datos); },
    mostrar_vista: async ({ vista }: { vista: VistaPedida }) => {
      const resumen = manosRef.current.abrirVista(vista);
      esperando.current?.(true);
      return resumen;
    },
    contestar_reagendamiento: async ({ avisar }: { avisar: boolean }) => {
      esperando.current?.(true);
      return manosRef.current.contestarReagendamiento(avisar);
    },
    // T-054 · Configurar y registrar: proponen (pregunta) y, con confirmado, guardan (histórico con deshacer).
    ...Object.fromEntries(HERRAMIENTAS_CONFIG.map((nombre) => [nombre, async (p: ParamsConfig) => {
      const r = ejecutarConfigVoz(nombre, p ?? {});
      if (r.hecho) anotarHecho(r.hecho);
      const m = manosRef.current;
      if (r.escena) {
        if (m.mostrarEscena) m.mostrarEscena(r.escena, r.datos);
        else if (r.escena === 'config.inicio') m.alOir?.('abre la configuración');
      }
      esperando.current?.(true);
      return r.texto;
    }])),
  }), [datos]);

  const eventos = useCallback((cual: 'voz' | 'texto') => ({
    onMessage: ({ message, source, role }: { message: string; source?: string; role?: string }) => {
      const quien = role ?? source;
      if (quien === 'user') {
        if (esPedidoDeLectura(message)) return;
        setOido(message); ultimaPregunta.current = message; setEstado('pensando'); calladoDesde.current = performance.now();
        if (cual === 'voz' && microAbierto.current) manosRef.current.alOir?.(message);
      }
      // Si el asistente solo está leyendo una frase del panel, en pantalla queda la del panel (con cifras, no en letras).
      else if (cual === 'voz' && leyendo.current > 0) leyendo.current--;
      else { setDicho(message); esperando.current?.(true); if (cual === 'texto') setEstado('reposo'); }
    },
    onModeChange: ({ mode }: { mode: 'speaking' | 'listening' }) => {
      if (cual !== 'voz') return;
      if (mode === 'speaking') { setEstado('hablando'); hablaDesde.current = performance.now(); return; }
      // Con el micrófono cerrado (contesta lo escrito) la voz también cuesta: se suma lo que habló.
      // (Con la plática abierta ya cuenta el reloj de modoVoz: no se suma dos veces.)
      if (hablaDesde.current && !microAbierto.current && !platica.current) opcionesRef.current.alGastarVoz?.(Math.ceil((performance.now() - hablaDesde.current) / 1000));
      hablaDesde.current = 0;
      calladoDesde.current = performance.now();
      setEstado(microAbierto.current ? 'escuchando' : 'reposo');
      alCallar.current?.();
      alCallar.current = null;
    },
    onDisconnect: (d?: { reason?: string }) => {
      if (cual === 'voz' && d?.reason && d.reason !== 'user') setVozCaida(true);
      if (cual === 'voz') { fichero.precalentar(); setVozAbierta(false); voz.current = null; microAbierto.current = false; platica.current = false; ponerMicro('apagado'); setModoVoz(false); setEstado('reposo'); alCallar.current?.(); alCallar.current = null; }
      else texto.current = null;
    },
    onError: () => setSinRed(true),
  }), []);

  const iniciar = useCallback(async (cual: 'voz' | 'texto') => {
    if (opcionesRef.current.bloqueado) throw new Error('tope');
    // 12 dic · Pase y token juntos (los dos ya vienen pedidos desde que cargó la página): el toque no espera en fila.
    const [pase, ficha] = await Promise.all([
      opcionesRef.current.pase ? opcionesRef.current.pase() : Promise.resolve(null),
      cual === 'voz' ? fichero.tomar() : Promise.resolve(null),
    ]);
    const { Conversation } = await import('@elevenlabs/client');
    return Conversation.startSession({
      ...(ficha ? { conversationToken: ficha } : { agentId: AGENTE_ID }),
      ...(pase ? { customLlmExtraBody: { pase } } : {}),
      connectionType: cual === 'voz' ? 'webrtc' : 'websocket',
      textOnly: cual === 'texto',
      dynamicVariables: variables(datos),
      // T-050 · El agente saluda solo cuando el dueño abre la voz tocando el orbe (micrófono abierto). Si la sesión se
      // abre para leer una frase del panel o contestar algo escrito, va sin saludo (first_message vacío).
      // Pendiente 10 · Ese saludo ya no es "¿cómo estás?": la primera vez se presenta; después, nada.
      overrides: { agent: { firstMessage: (() => {
        const primero = primerMensaje({ cual, microAbierto: microAbierto.current, presentado, frase: cual === 'voz' ? fraseInicial.current : null });
        if (primero === SALUDO_VOZ) presentado = true;
        return primero;
      })() } },
      clientTools: herramientas(),
      ...eventos(cual),
    } as Parameters<typeof Conversation.startSession>[0]);
  }, [datos, herramientas, eventos]);

  /** Respaldo sin red: el catálogo local arma la misma pantalla (con el tema de lo que se preguntó: Pendiente 9). */
  const local = useCallback((pregunta: string) => {
    if (esConexiones(pregunta)) {
      void import('../conexiones/Proximamente').then((x) => x.abrirProximamente());
      setDicho(FIJAS.proximamente_conexiones);
      setEstado('reposo');
      return;
    }
    const r = respuestaLocal(pregunta, datos) ?? preguntarLocal(pregunta, datos);
    manosRef.current.mostrarRespuesta(r, pregunta);
    setDicho(r.frase);
    setEstado('reposo');
  }, [datos]);

  /** Sesión de VOZ (webrtc) lista para hablar; si el dueño no está hablando, con el micrófono silenciado. */
  const abrirBoca = useCallback(async (): Promise<Sesion> => {
    if (voz.current) return voz.current;
    abriendo.current ??= (async () => {
      setEstado('conectando');
      const s = await Promise.race([iniciar('voz'), new Promise<never>((_, no) => setTimeout(() => no(new Error('tiempo')), LIMITE_MS))]);
      if (!microAbierto.current) s.setMicMuted(true);
      voz.current = s;
      calladoDesde.current = performance.now();
      setVozAbierta(true);
      setSinRed(false);
      return s;
    })().finally(() => { abriendo.current = null; });
    return abriendo.current;
  }, [iniciar]);

  const preguntarTexto = useCallback(async (pregunta: string) => {
    ultimaPregunta.current = pregunta;
    setOido(pregunta);
    setEstado('pensando');
    if (opcionesRef.current.bloqueado) { local(pregunta); return; }
    try {
      let s: Sesion;
      if (voz.current) s = voz.current;
      else if (conVoz) s = await abrirBoca();
      else {
        if (!texto.current) texto.current = await Promise.race([iniciar('texto'), new Promise<never>((_, no) => setTimeout(() => no(new Error('tiempo')), LIMITE_MS))]);
        s = texto.current;
      }
      setEstado('pensando');
      const llego = new Promise<boolean>((si) => { esperando.current = si; setTimeout(() => si(false), LIMITE_MS); });
      s.sendUserMessage(pregunta);
      if (!(await llego)) { setSinRed(true); local(pregunta); }
      esperando.current = null;
    } catch {
      setSinRed(true);
      local(pregunta);
    }
  }, [iniciar, local, abrirBoca, conVoz]);

  /**
   * El asistente dice en voz una frase que ya armó el panel. Termina cuando el agente deja de hablar
   * (o a los pocos segundos si no hay red). Sin `conVoz` no hace nada.
   */
  const decir = useCallback(async (frase: string): Promise<Boca> => {
    const silencio = (): Boca => {
      let fin!: () => void;
      const termino = new Promise<void>((ok) => { fin = ok; });
      const t = setTimeout(() => fin(), Math.min(4000, 600 + frase.length * 35));
      return { termino, callar: () => { clearTimeout(t); fin(); } };
    };
    if (!conVoz || opcionesRef.current.bloqueado) return silencio();
    // Una frase a la vez: si el asistente aún está diciendo otra, espera su turno (no se enciman).
    const antes = cola.current;
    let soltar!: () => void;
    cola.current = new Promise<void>((ok) => { soltar = ok; });
    await antes;
    try {
      // Si no hay sesión abierta, la frase va como el primer mensaje de la sesión nueva (no se manda aparte).
      const nueva = !voz.current && !abriendo.current;
      if (nueva) { fraseInicial.current = frase; leyendo.current++; }
      const s = await abrirBoca().catch((x) => { if (nueva) leyendo.current = Math.max(0, leyendo.current - 1); throw x; }).finally(() => { fraseInicial.current = null; });
      alCallar.current?.();
      let fin!: () => void;
      const termino = new Promise<void>((ok) => { fin = ok; });
      // Por si el agente no avisa que terminó: tiempo de sobra según el largo de la frase.
      const tope = setTimeout(() => { leyendo.current = 0; fin(); }, 2500 + frase.length * 90);
      alCallar.current = () => { clearTimeout(tope); fin(); };
      void termino.then(soltar);
      setDicho('');
      if (!nueva) { leyendo.current++; s.sendUserMessage(pedirLectura(frase)); }
      return { termino, callar: () => { clearTimeout(tope); fin(); } };
    } catch {
      soltar();
      setSinRed(true);
      setEstado('reposo');
      return silencio();
    }
  }, [abrirBoca, conVoz]);

  /**
   * T-043 · Tocar el orbe:
   * - Sin plática abierta → se abre (micrófono activo, partículas prendidas).
   * - Con plática abierta → silencia / activa MI micrófono (setMicMuted). NUNCA cuelga ni corta al asistente:
   *   termina sus oraciones. En mute ElevenLabs recibe silencio (la pista va apagada), así que el ruido no lo interrumpe.
   */
  const alternarVoz = useCallback(async () => {
    const s0 = voz.current;
    if (s0 && platica.current) {
      if (microAbierto.current) {
        microAbierto.current = false;
        s0.setMicMuted(true);
        calladoDesde.current = performance.now();
        ponerMicro('silenciado');
        setEstado((e) => (e === 'escuchando' ? 'reposo' : e));
      } else {
        microAbierto.current = true;
        s0.setMicMuted(false);
        ponerMicro('abierto');
        setEstado((e) => (e === 'reposo' ? 'escuchando' : e));
      }
      return;
    }
    if (opcionesRef.current.bloqueado) return;
    if (!s0) setEstado('conectando');
    microAbierto.current = true;
    ponerMicro('abierto');
    try {
      // 12 dic · Sin pedir el micrófono aparte: el SDK lo pide lo primero en el mismo toque (antes eran dos permisos
      // en fila). Pase y token ya vienen pre-calentados, así que la sala se abre sin esperas.
      // Si la sesión ya existía (el asistente leía algo escrito), se reutiliza: no se corta lo que está diciendo.
      const s = s0 ?? await abrirBoca();
      s.setMicMuted(false);
      platica.current = true;
      calladoDesde.current = performance.now();
      setModoVoz(true);
      setSinRed(false);
      setEstado((e) => (e === 'hablando' ? e : 'escuchando'));
    } catch {
      microAbierto.current = false;
      ponerMicro('apagado');
      setSinRed(true);
      setEstado('reposo');
      setDicho('No pude abrir el micrófono o la conexión. Escribe tu pregunta.');
    }
  }, [abrirBoca]);

  /** Volumen 0–1 para que las partículas se muevan con la voz; con detalle de quién habla (T-043). */
  const volumen = useMemo(() => {
    const leer = (f: (s: Sesion) => number) => () => {
      const s = voz.current;
      if (!s) return 0;
      try { return f(s); } catch { return 0; }
    };
    const entrada = leer((s) => (microAbierto.current ? s.getInputVolume() : 0));
    const salida = leer((s) => s.getOutputVolume());
    return conDetalle(() => Math.max(entrada(), salida()), entrada, salida);
  }, []);

  /**
   * Voz que actúa · Le cuenta al asistente lo que el panel ya hizo con lo que oyó (sin que lo lea ni conteste a eso):
   * así no dice "no pude" de algo que el panel sí hizo.
   */
  const avisar = useCallback((texto: string) => {
    try { voz.current?.sendContextualUpdate(texto); } catch { /* sin sesión: nada */ }
  }, []);

  useEffect(() => () => { ponerMicro('apagado'); void voz.current?.endSession(); void texto.current?.endSession(); }, []);

  // Mientras la voz está abierta, cuenta los segundos (el tope de la demo los suma).
  useEffect(() => {
    if (!modoVoz) return;
    const t = setInterval(() => opcionesRef.current.alGastarVoz?.(PASO_VOZ_S), PASO_VOZ_S * 1000);
    return () => clearInterval(t);
  }, [modoVoz]);

  // T-043 · Si el micrófono lleva rato en mute con el asistente callado, la sesión se cierra sola.
  // 12 dic · Y con el micrófono abierto, si nadie habla 20 s, también: se cuelga EN SILENCIO (el agente no pregunta
  // "¿sigues ahí?"; cada segundo abierto gasta). Vale también para la sesión que solo leyó lo escrito.
  useEffect(() => {
    if (!vozAbierta) return;
    const vigia = setInterval(() => {
      const s = voz.current;
      if (!s || hablaDesde.current) return;
      const ahora = performance.now();
      if (microAbierto.current) {
        let vol = 0;
        try { vol = s.getInputVolume(); } catch { /* sin medidor */ }
        if (vol > UMBRAL_VOZ) { calladoDesde.current = ahora; return; }
      }
      if (!calladoDesde.current) { calladoDesde.current = ahora; return; }
      if (ahora - calladoDesde.current < (microAbierto.current ? CIERRE_EN_SILENCIO_MS : CIERRE_EN_MUTE_MS)) return;
      platica.current = false;
      ponerMicro('apagado');
      void s.endSession();
    }, 250);
    return () => clearInterval(vigia);
  }, [vozAbierta]);

  // 12 dic · Pre-calentado: pase de la pasarela y token de ElevenLabs listos ANTES del toque (al cargar y en cada
  // toque/tecla si ya no hay uno fresco). Además se abre la conexión con la sala de voz (preconnect).
  useEffect(() => {
    if (!conVoz) return;
    let paseMs = -Infinity;
    const calentar = () => {
      if (opcionesRef.current.bloqueado) return;
      // El pase ya se guarda en memoria (gastoDemo); si la API falla, no se insiste en cada toque.
      if (performance.now() - paseMs > 30_000) { paseMs = performance.now(); void opcionesRef.current.pase?.(); }
      fichero.precalentar();
    };
    calentar();
    try {
      for (const href of ['https://livekit.rtc.elevenlabs.io', 'https://api.elevenlabs.io']) {
        if (document.head.querySelector(`link[rel="preconnect"][href="${href}"]`)) continue;
        const l = document.createElement('link');
        l.rel = 'preconnect'; l.href = href; l.crossOrigin = 'anonymous';
        document.head.appendChild(l);
      }
    } catch { /* sin DOM: nada */ }
    const op = { capture: true, passive: true } as const;
    window.addEventListener('pointerdown', calentar, op);
    window.addEventListener('keydown', calentar, op);
    return () => { window.removeEventListener('pointerdown', calentar, op); window.removeEventListener('keydown', calentar, op); };
  }, [conVoz]);

  // Al llegar al tope se cuelga lo que esté abierto.
  useEffect(() => {
    if (!opciones.bloqueado) return;
    if (voz.current) { void voz.current.endSession(); voz.current = null; microAbierto.current = false; platica.current = false; ponerMicro('apagado'); setModoVoz(false); setEstado('reposo'); }
    if (texto.current) { void texto.current.endSession(); texto.current = null; }
  }, [opciones.bloqueado]);

  return { estado, dicho, oido, modoVoz, sinRed, vozCaida, preguntarTexto, alternarVoz, volumen, decir, avisar };
}
