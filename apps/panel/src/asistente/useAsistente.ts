/**
 * Núcleo del Asistente del dueño (adr/0006): un solo agente de ElevenLabs (voz IQUORA), dos maneras de hablarle.
 * - Voz: sesión con micrófono; el agente escucha, llama herramientas del navegador y contesta en voz.
 * - Texto: sesión `textOnly`; mismas herramientas, contesta por escrito.
 * Si ElevenLabs no responde (sin internet, sin agente), cae al catálogo local: la demo nunca se queda muda.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Conversation } from '@elevenlabs/client';
import type { Datos } from '../datos/ejemplo';
import type { RespuestaCompleta } from '../datos/esquemas';
import { preguntar as preguntarLocal } from '../orbe/catalogo';
import { palabras } from '../palabras';
import { ejecutarResponder, resumenParaVoz, type ParamsResponder } from './herramientas';

export const AGENTE_ID = (import.meta.env.VITE_ELEVENLABS_AGENTE as string | undefined) || 'agent_2801m9kr7mgheqrvwst1360z4yk8';
const LIMITE_MS = 12_000;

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
}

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
}

const PASO_VOZ_S = 5;

export function useAsistente(datos: Datos, manos: Manos, opciones: OpcionesAsistente = {}) {
  const [estado, setEstado] = useState<EstadoAsistente>('reposo');
  const [dicho, setDicho] = useState(''); // lo último que dijo el asistente
  const [oido, setOido] = useState(''); // lo último que entendió del dueño
  const [modoVoz, setModoVoz] = useState(false);
  const [sinRed, setSinRed] = useState(false);
  const voz = useRef<Sesion | null>(null);
  const texto = useRef<Sesion | null>(null);
  const ultimaPregunta = useRef('');
  const esperando = useRef<((ok: boolean) => void) | null>(null);
  const manosRef = useRef(manos);
  manosRef.current = manos;
  const opcionesRef = useRef(opciones);
  opcionesRef.current = opciones;

  const herramientas = useCallback(() => ({
    responder_en_pantalla: async (p: ParamsResponder) => {
      const r = ejecutarResponder(p, datos);
      manosRef.current.mostrarRespuesta(r, ultimaPregunta.current || r.titulo);
      esperando.current?.(true);
      return resumenParaVoz(r);
    },
    mostrar_vista: async ({ vista }: { vista: VistaPedida }) => {
      const resumen = manosRef.current.abrirVista(vista);
      esperando.current?.(true);
      return resumen;
    },
    contestar_reagendamiento: async ({ avisar }: { avisar: boolean }) => {
      esperando.current?.(true);
      return manosRef.current.contestarReagendamiento(avisar);
    },
  }), [datos]);

  const eventos = useCallback((cual: 'voz' | 'texto') => ({
    onMessage: ({ message, source, role }: { message: string; source?: string; role?: string }) => {
      const quien = role ?? source;
      if (quien === 'user') { setOido(message); ultimaPregunta.current = message; setEstado('pensando'); }
      else { setDicho(message); esperando.current?.(true); if (cual === 'texto') setEstado('reposo'); }
    },
    onModeChange: ({ mode }: { mode: 'speaking' | 'listening' }) => {
      if (cual === 'voz') setEstado(mode === 'speaking' ? 'hablando' : 'escuchando');
    },
    onDisconnect: () => {
      if (cual === 'voz') { voz.current = null; setModoVoz(false); setEstado('reposo'); }
      else texto.current = null;
    },
    onError: () => setSinRed(true),
  }), []);

  const iniciar = useCallback(async (cual: 'voz' | 'texto') => {
    if (opcionesRef.current.bloqueado) throw new Error('tope');
    const pase = opcionesRef.current.pase ? await opcionesRef.current.pase() : null;
    return Conversation.startSession({
      agentId: AGENTE_ID,
      ...(pase ? { customLlmExtraBody: { pase } } : {}),
      connectionType: cual === 'voz' ? 'webrtc' : 'websocket',
      textOnly: cual === 'texto',
      dynamicVariables: variables(datos),
      clientTools: herramientas(),
      ...eventos(cual),
    } as Parameters<typeof Conversation.startSession>[0]);
  }, [datos, herramientas, eventos]);

  /** Respaldo sin red: el catálogo local arma la misma pantalla. */
  const local = useCallback((pregunta: string) => {
    const r = preguntarLocal(pregunta, datos);
    manosRef.current.mostrarRespuesta(r, pregunta);
    setDicho(r.frase);
    setEstado('reposo');
  }, [datos]);

  const preguntarTexto = useCallback(async (pregunta: string) => {
    ultimaPregunta.current = pregunta;
    setOido(pregunta);
    setEstado('pensando');
    if (opcionesRef.current.bloqueado) { local(pregunta); return; }
    if (voz.current) { voz.current.sendUserMessage(pregunta); return; }
    try {
      if (!texto.current) texto.current = await Promise.race([iniciar('texto'), new Promise<never>((_, no) => setTimeout(() => no(new Error('tiempo')), LIMITE_MS))]);
      const llego = new Promise<boolean>((si) => { esperando.current = si; setTimeout(() => si(false), LIMITE_MS); });
      texto.current.sendUserMessage(pregunta);
      if (!(await llego)) { setSinRed(true); local(pregunta); }
      esperando.current = null;
    } catch {
      setSinRed(true);
      local(pregunta);
    }
  }, [iniciar, local]);

  const alternarVoz = useCallback(async () => {
    if (voz.current) { await voz.current.endSession(); voz.current = null; setModoVoz(false); setEstado('reposo'); return; }
    if (opcionesRef.current.bloqueado) return;
    setEstado('conectando');
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      voz.current = await iniciar('voz');
      setModoVoz(true);
      setSinRed(false);
      setEstado('escuchando');
    } catch {
      setSinRed(true);
      setEstado('reposo');
      setDicho('No pude abrir el micrófono o la conexión. Escribe tu pregunta.');
    }
  }, [iniciar]);

  /** Volumen 0–1 para que las partículas se muevan con la voz. */
  const volumen = useCallback((): number => {
    const s = voz.current;
    if (!s) return 0;
    try { return Math.max(s.getInputVolume(), s.getOutputVolume()); } catch { return 0; }
  }, []);

  useEffect(() => () => { void voz.current?.endSession(); void texto.current?.endSession(); }, []);

  // Mientras la voz está abierta, cuenta los segundos (el tope de la demo los suma).
  useEffect(() => {
    if (!modoVoz) return;
    const t = setInterval(() => opcionesRef.current.alGastarVoz?.(PASO_VOZ_S), PASO_VOZ_S * 1000);
    return () => clearInterval(t);
  }, [modoVoz]);

  // Al llegar al tope se cuelga lo que esté abierto.
  useEffect(() => {
    if (!opciones.bloqueado) return;
    if (voz.current) { void voz.current.endSession(); voz.current = null; setModoVoz(false); setEstado('reposo'); }
    if (texto.current) { void texto.current.endSession(); texto.current = null; }
  }, [opciones.bloqueado]);

  return { estado, dicho, oido, modoVoz, sinRed, preguntarTexto, alternarVoz, volumen };
}
