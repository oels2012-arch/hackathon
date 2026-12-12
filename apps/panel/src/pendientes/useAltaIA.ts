/**
 * T-056 · La IA conduce el onboarding: una sesión del agente de ElevenLabs (voz IQUORA por webrtc, o por escrito con
 * websocket `textOnly`) con el prompt de modo alta (override) y las herramientas de altaIA.ts.
 *   - Voz: saluda corto (first_message), pregunta lo que falta, guarda con herramientas; el orbe lee el volumen real.
 *   - Texto: la misma plática por escrito.
 * Si no hay pase, no conecta en 12 s, cuelga sola o no contesta: `caida` = true y la pantalla sigue con el flujo de
 * respaldo (frases fijas por /decir + Whisper, o el formulario). Dinero: tope de 4 min por plática de voz, cuelga en
 * silencio a los 20 s, tope de mensajes por escrito; nunca habla por su cuenta (turn timeout -1 en el agente).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Conversation } from '@elevenlabs/client'; // se carga al abrir la plática
import type { Vocabulario } from '@deskathon/shared';
import { DEMO } from '../app/demo';
import { AGENTE_ID, type EstadoAsistente } from '../asistente/useAsistente';
import { Fichero } from '../asistente/ficha';
import { pedirPase } from '../asistente/gastoDemo';
import { paseAlta } from '../alta/useVozPlatica';
import { desbloquearAudio } from '../voz/desbloquear';
import { conDetalle, ponerMicro, type Volumen } from '../voz/micro';
import type { TiendaPendientes } from './estado';
import type { ModoAlta } from './estado';
import { abrirConRespaldo, faltan, herramientasAlta, Oido, promptAlta, saludoAlta, SILENCIO_MS, TOPE_MENSAJES_TEXTO, TOPE_PLATICA_MS, type ManosAlta } from './altaIA';
import type { PreguntaAlta } from './preguntas';
import { saltar } from './estado';

type Sesion = Awaited<ReturnType<typeof Conversation.startSession>>;

const LIMITE_MS = 12_000;
const ESPERA_RESPUESTA_MS = 15_000;
const UMBRAL_VOZ = 0.06;
const PASO_VOZ_S = 5;
/** Token de voz propio del onboarding (un solo uso), pedido antes del toque. */
const fichero = new Fichero(AGENTE_ID);
export const precalentarAltaIA = () => fichero.precalentar();

interface Opciones {
  tienda: TiendaPendientes;
  preguntas: PreguntaAlta[];
  vocabulario: Vocabulario;
  manos: ManosAlta;
  /** true = no abrir (tope de la demo, /gratis): directo al respaldo. */
  bloqueado: boolean;
  alGastarVoz?: (segundos: number) => void;
}

export function useAltaIA(op: Opciones) {
  const [estado, setEstado] = useState<EstadoAsistente>('reposo');
  const [modo, setModo] = useState<ModoAlta | null>(null);
  const [dicho, setDicho] = useState('');
  const [oido, setOido] = useState('');
  const [caida, setCaida] = useState(false);
  /** Lo último que se guardó (para pintarlo al instante): la pregunta y lo entendido (null = para después). */
  const [guardado, setGuardado] = useState<{ p: PreguntaAlta; texto: string | null; n: number } | null>(null);
  const opRef = useRef(op);
  opRef.current = op;
  const sesion = useRef<Sesion | null>(null);
  const modoRef = useRef<ModoAlta | null>(null);
  const hablaDesde = useRef(0);
  const calladoDesde = useRef(0);
  const inicioMs = useRef(0);
  const mensajes = useRef(0);
  const esperando = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** terminar(): la sesión se deja terminar su última frase y luego cuelga (aunque la pantalla ya se fue). */
  const despidiendo = useRef(false);
  const alCallar = useRef<(() => void) | null>(null);
  const dejadas = useRef(new Set<string>());
  const primerMensaje = useRef(false);
  /** v2 · Lo que el dueño dijo de verdad: sin esto, las herramientas no guardan (la IA no avanza sola ni inventa). */
  const loDicho = useRef(new Oido());
  /** v2 · Ya se saludó en esta pantalla: al volver a abrir la plática no se repite el "¡Hola!". */
  const yaSaludo = useRef(false);

  const caer = useCallback(() => {
    if (despidiendo.current) return;
    setCaida(true);
    setEstado('reposo');
    ponerMicro('apagado');
    const s = sesion.current;
    sesion.current = null;
    if (s) void s.endSession().catch(() => {});
  }, []);

  const cerrar = useCallback(async () => {
    if (esperando.current) clearTimeout(esperando.current);
    const s = sesion.current;
    sesion.current = null;
    modoRef.current = null;
    setModo(null);
    setEstado('reposo');
    ponerMicro('apagado');
    if (s) await s.endSession().catch(() => {});
  }, []);

  /** Deja que la IA termine de decir su despedida (máx. 3.5 s) y cuelga. La pantalla no espera. */
  const despedir = useCallback(() => {
    despidiendo.current = true;
    const s = sesion.current;
    sesion.current = null;
    ponerMicro('apagado');
    if (!s) return;
    try { s.setMicMuted(true); } catch { /* texto: sin micrófono */ }
    const fin = () => { alCallar.current = null; void s.endSession().catch(() => {}); };
    const t = setTimeout(fin, 3500);
    alCallar.current = () => { clearTimeout(t); setTimeout(fin, 300); };
  }, []);

  const herramientas = useMemo(() => herramientasAlta(op.tienda, op.preguntas, {
    alGuardar: (p, texto) => { setGuardado((g) => ({ p, texto, n: (g?.n ?? 0) + 1 })); opRef.current.manos.alGuardar?.(p, texto); },
    pedirArchivo: (p) => opRef.current.manos.pedirArchivo(p),
    terminar: () => { despedir(); opRef.current.manos.terminar(); },
  }, dejadas.current, loDicho.current), [op.tienda, op.preguntas, despedir]);

  const responder = () => { if (esperando.current) { clearTimeout(esperando.current); esperando.current = null; } };

  /** Abre la plática. false = no se pudo (sin pase, sin red, tope): quien llama sigue con el respaldo. */
  const iniciar = useCallback(async (m: ModoAlta): Promise<boolean> => {
    if (opRef.current.bloqueado) { setCaida(true); return false; }
    if (sesion.current) { if (modoRef.current === m) return true; await cerrar(); }
    if (m === 'voz') desbloquearAudio(); // dentro del toque (Safari)
    modoRef.current = m;
    setModo(m);
    setCaida(false);
    setEstado('conectando');
    despidiendo.current = false;
    mensajes.current = 0;
    primerMensaje.current = false;
    loDicho.current.limpiar();
    try {
      const abrir = async (pase: string) => {
        const [ficha, { Conversation }] = await Promise.all([
          m === 'voz' ? fichero.tomar() : Promise.resolve(null),
          import('@elevenlabs/client'),
        ]);
        const { tienda, preguntas, vocabulario: v } = opRef.current;
        const pend = faltan(tienda, preguntas, dejadas.current);
        return Conversation.startSession({
          ...(ficha ? { conversationToken: ficha } : { agentId: AGENTE_ID }),
          customLlmExtraBody: { pase },
          connectionType: m === 'voz' ? 'webrtc' : 'websocket',
          textOnly: m === 'texto',
          dynamicVariables: {
            modo: 'alta', negocio: 'tu negocio', dueno: '', hoy: new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }),
            clientes: v.clientes, personas: v.personas, persona: v.persona, servicios: v.servicios, equipo: '', catalogo: '',
          },
          overrides: { agent: { prompt: { prompt: promptAlta(v, pend) }, firstMessage: saludoAlta(pend, yaSaludo.current) } },
          clientTools: herramientas,
          onMessage: ({ message, source, role }: { message: string; source?: string; role?: string }) => {
            const quien = role ?? source;
            if (quien === 'user') { loDicho.current.oir(message); setOido(message); setEstado('pensando'); calladoDesde.current = performance.now(); return; }
            responder();
            primerMensaje.current = true;
            setDicho(message);
            if (modoRef.current === 'texto') setEstado('reposo');
          },
          onModeChange: ({ mode }: { mode: 'speaking' | 'listening' }) => {
            if (modoRef.current !== 'voz' && !despidiendo.current) return;
            if (mode === 'speaking') { hablaDesde.current = performance.now(); setEstado('hablando'); return; }
            hablaDesde.current = 0;
            calladoDesde.current = performance.now();
            setEstado('escuchando');
            alCallar.current?.();
          },
          onDisconnect: (d?: { reason?: string }) => {
            if (despidiendo.current) return;
            if (sesion.current === null) return; // la cerramos nosotros
            sesion.current = null;
            ponerMicro('apagado');
            setEstado('reposo');
            // Colgó sola (sin créditos, sin red): respaldo. Si fue por silencio o tope, ya se marcó antes.
            if (d?.reason && d.reason !== 'user') setCaida(true);
          },
          onError: () => { if (!sesion.current) return; caer(); },
        } as Parameters<typeof Conversation.startSession>[0]);
      };
      const s = await abrirConRespaldo(() => (DEMO ? pedirPase() : paseAlta()), abrir, LIMITE_MS, (tarde) => { void tarde.endSession().catch(() => {}); });
      if (!s) throw new Error('sin plática');
      if (modoRef.current !== m) { void s.endSession().catch(() => {}); return false; }
      sesion.current = s;
      yaSaludo.current = true;
      inicioMs.current = performance.now();
      calladoDesde.current = performance.now();
      if (m === 'voz') { ponerMicro('abierto'); setEstado((e) => (e === 'hablando' ? e : 'escuchando')); }
      else {
        setEstado((e) => (e === 'conectando' ? 'pensando' : e));
        // Por escrito, si el saludo no llega, al respaldo.
        if (!primerMensaje.current) esperando.current = setTimeout(() => { esperando.current = null; if (!primerMensaje.current) caer(); }, ESPERA_RESPUESTA_MS);
      }
      return true;
    } catch {
      modoRef.current = null;
      setModo(null);
      setCaida(true);
      setEstado('reposo');
      ponerMicro('apagado');
      return false;
    }
  }, [cerrar, caer, herramientas]);

  /** Lo que el dueño escribe (o toca en pantalla, entre paréntesis). false = no hay plática. */
  const enviar = useCallback((texto: string): boolean => {
    const s = sesion.current;
    const t = texto.trim();
    if (!s || !t) return false;
    if (++mensajes.current > TOPE_MENSAJES_TEXTO) { despedir(); opRef.current.manos.terminar(); return true; }
    loDicho.current.oir(t);
    setOido(t);
    setEstado('pensando');
    calladoDesde.current = performance.now();
    try { s.sendUserMessage(t.slice(0, 500)); } catch { caer(); return false; }
    responder();
    esperando.current = setTimeout(() => { esperando.current = null; caer(); }, ESPERA_RESPUESTA_MS);
    return true;
  }, [caer, despedir]);

  /** El dueño tocó "Para después" en la pantalla: se salta aquí mismo (no depende de la IA) y se le avisa. */
  const dejar = useCallback((p: PreguntaAlta) => {
    if (!dejadas.current.has(p.id)) {
      opRef.current.tienda.cambiar((e) => saltar(e, p.id));
      dejadas.current.add(p.id);
      setGuardado((g) => ({ p, texto: null, n: (g?.n ?? 0) + 1 }));
      opRef.current.manos.alGuardar?.(p, null);
    }
    enviar(`(${p.texto}: eso lo dejo para después)`);
  }, [enviar]);

  /** Algo que pasó en la pantalla (subió un archivo, tocó "para después"): le llega a la IA como lo que dijo el dueño. */
  const avisar = useCallback((que: string) => enviar(`(${que})`), [enviar]);

  // Voz: reloj de gasto, tope por plática y cuelgue en silencio.
  useEffect(() => {
    if (modo !== 'voz') return;
    const gasto = setInterval(() => { if (sesion.current) opRef.current.alGastarVoz?.(PASO_VOZ_S); }, PASO_VOZ_S * 1000);
    const vigia = setInterval(() => {
      const s = sesion.current;
      if (!s || despidiendo.current) return;
      const ahora = performance.now();
      if (ahora - inicioMs.current > TOPE_PLATICA_MS) { despedir(); opRef.current.manos.terminar(); return; }
      if (hablaDesde.current) return;
      let vol = 0;
      try { vol = s.getInputVolume(); } catch { /* sin medidor */ }
      if (vol > UMBRAL_VOZ) { calladoDesde.current = ahora; return; }
      if (ahora - calladoDesde.current > SILENCIO_MS) {
        // En silencio: se cuelga sin decir nada. La pantalla queda con "Toca para hablar".
        sesion.current = null;
        modoRef.current = 'voz';
        ponerMicro('apagado');
        setEstado('reposo');
        void s.endSession().catch(() => {});
      }
    }, 250);
    return () => { clearInterval(gasto); clearInterval(vigia); };
  }, [modo, despedir]);

  useEffect(() => () => {
    if (esperando.current) clearTimeout(esperando.current);
    if (despidiendo.current) return; // la despedida cuelga sola
    const s = sesion.current;
    sesion.current = null;
    ponerMicro('apagado');
    if (s) void s.endSession().catch(() => {});
  }, []);

  const volumen: Volumen = useMemo(() => {
    const leer = (f: 'getInputVolume' | 'getOutputVolume') => () => { try { return sesion.current && modoRef.current === 'voz' ? sesion.current[f]() : 0; } catch { return 0; } };
    const entrada = leer('getInputVolume');
    const salida = leer('getOutputVolume');
    return conDetalle(() => Math.max(entrada(), salida()), entrada, salida);
  }, []);

  /** ¿Hay plática abierta ahora? */
  const activa = estado !== 'reposo' || !!sesion.current;

  return { estado, modo, activa, dicho, oido, caida, guardado, dejadas: dejadas.current, iniciar, enviar, avisar, dejar, cerrar, volumen };
}
