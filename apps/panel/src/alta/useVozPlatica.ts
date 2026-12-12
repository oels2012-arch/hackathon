/**
 * T-041 · Voz del onboarding (demo Pro). El cerebro es la API (/alta/platica); la voz solo pone boca y oído:
 *  - Boca: el agente de ElevenLabs con la voz IQUORA LEE la pregunta ya armada (micrófono silenciado, igual que /pro).
 *  - Oído: el reconocimiento de voz del navegador (es-MX). Si no existe (Firefox), se sigue por escrito.
 * Tope de la demo: si se llegó, no se abre ElevenLabs (el alta sigue por escrito). Publicar NUNCA es por voz: la voz
 * solo dice "toca Sí, publicar".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Conversation } from '@elevenlabs/client';
import { AGENTE_ID, pedirLectura, type EstadoAsistente } from '../asistente/useAsistente';
import { API } from '../config';

type Sesion = Awaited<ReturnType<typeof Conversation.startSession>>;
type Reconocedor = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null; start(): void; stop(): void; abort(): void;
};

function reconocedor(): Reconocedor | null {
  const w = globalThis as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}
export const hayOido = () => reconocedor() !== null;

/** Pase de la pasarela con la sesión del alta (sin caer a la demo: eso cambiaría de negocio). */
async function pase(): Promise<string | null> {
  try {
    const r = await fetch(`${API}/ia/pase`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!r.ok) return null;
    const j = (await r.json()) as { pase?: unknown };
    return typeof j.pase === 'string' ? j.pase : null;
  } catch { return null; }
}

interface Opciones {
  /** Lo que hay que decir ahora ("" = nada). */
  frase: () => string;
  /** true = después de decir la frase, escuchar la respuesta. */
  escuchar: () => boolean;
  /** Lo que se oyó (se manda como si lo hubiera escrito). Resuelve cuando ya hay pregunta nueva. */
  alOir: (texto: string) => Promise<unknown>;
  bloqueado: boolean;
  alGastarVoz?: (segundos: number) => void;
  /** T-046: false = sin boca (demo Gratis): la pregunta solo se muestra y se escucha la respuesta. */
  boca?: boolean;
  /** T-046: true mientras no hay que cortar por silencio (p. ej. la ventana de archivos está abierta). */
  paciencia?: () => boolean;
}

export function useVozPlatica(op: Opciones) {
  const [activa, setActiva] = useState(false);
  const [estado, setEstado] = useState<EstadoAsistente>('reposo');
  const [oido, setOido] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const opRef = useRef(op);
  opRef.current = op;
  const sesion = useRef<Sesion | null>(null);
  const activaRef = useRef(false);
  const alCallar = useRef<(() => void) | null>(null);
  const oyendo = useRef<Reconocedor | null>(null);

  const cerrar = useCallback(async () => {
    activaRef.current = false;
    setActiva(false);
    setEstado('reposo');
    try { oyendo.current?.abort(); } catch { /* ya paró */ }
    oyendo.current = null;
    alCallar.current?.();
    const s = sesion.current;
    sesion.current = null;
    if (s) await s.endSession().catch(() => {});
  }, []);

  const abrirBoca = useCallback(async (): Promise<Sesion> => {
    if (sesion.current) return sesion.current;
    const p = await pase();
    const s = await Conversation.startSession({
      agentId: AGENTE_ID,
      ...(p ? { customLlmExtraBody: { pase: p } } : {}),
      connectionType: 'webrtc',
      dynamicVariables: { modo: 'alta', negocio: 'tu negocio', dueno: 'dueño', hoy: '', clientes: 'clientes', personas: 'personas', persona: 'persona', servicios: 'servicios', equipo: '', catalogo: '' },
      onModeChange: ({ mode }: { mode: 'speaking' | 'listening' }) => {
        if (mode === 'speaking') setEstado('hablando');
        else { alCallar.current?.(); alCallar.current = null; }
      },
      onDisconnect: () => { sesion.current = null; if (activaRef.current) void cerrar(); },
    } as Parameters<typeof Conversation.startSession>[0]);
    s.setMicMuted(true);
    sesion.current = s;
    return s;
  }, [cerrar]);

  /** Dice la frase con la voz IQUORA y espera a que termine (o un tiempo de sobra). */
  const decir = useCallback(async (frase: string) => {
    if (opRef.current.boca === false) { await new Promise((ok) => setTimeout(ok, 400)); return; }
    const s = await abrirBoca();
    const t0 = performance.now();
    await new Promise<void>((ok) => {
      const tope = setTimeout(ok, 3000 + frase.length * 90);
      alCallar.current = () => { clearTimeout(tope); ok(); };
      s.sendUserMessage(pedirLectura(frase));
    });
    opRef.current.alGastarVoz?.(Math.ceil((performance.now() - t0) / 1000));
  }, [abrirBoca]);

  /** Escucha UNA respuesta (hasta que el navegador la da por terminada o 15 s). '' = no oyó nada. */
  const oir = useCallback(() => new Promise<string>((ok) => {
    const r = reconocedor();
    if (!r) { ok(''); return; }
    oyendo.current = r;
    r.lang = 'es-MX'; r.interimResults = true; r.continuous = false;
    let texto = '';
    const fin = setTimeout(() => { try { r.stop(); } catch { /* ya paró */ } }, 15_000);
    r.onresult = (e) => {
      texto = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim();
      setOido(texto);
    };
    r.onerror = () => { clearTimeout(fin); ok(texto); };
    r.onend = () => { clearTimeout(fin); oyendo.current = null; ok(texto); };
    setEstado('escuchando');
    try { r.start(); } catch { clearTimeout(fin); ok(''); }
  }), []);

  const ciclo = useCallback(async () => {
    let dicha = '';
    let silencios = 0;
    while (activaRef.current) {
      const frase = opRef.current.frase();
      if (frase && frase !== dicha) {
        dicha = frase;
        await decir(frase);
        if (!activaRef.current) break;
      }
      if (!opRef.current.escuchar()) break;
      setOido('');
      const t = await oir();
      if (!activaRef.current) break;
      if (!t) {
        if (++silencios >= 2 && !opRef.current.paciencia?.()) break;
        await new Promise((ok) => setTimeout(ok, 500)); // si el oído se corta solo, no gira en vacío
        continue;
      }
      silencios = 0;
      setEstado('pensando');
      await opRef.current.alOir(t);
    }
    if (activaRef.current) { activaRef.current = false; setActiva(false); setEstado('reposo'); }
  }, [decir, oir]);

  /** Tocar el orbe: empieza a platicar por voz o la cierra. */
  const alternar = useCallback(async () => {
    if (activaRef.current) { await cerrar(); return; }
    if (opRef.current.bloqueado) { setAviso('La voz de la demo llegó a su tope. Sigamos por escrito.'); return; }
    setAviso(null);
    setEstado('conectando');
    activaRef.current = true;
    setActiva(true);
    try {
      if (hayOido()) {
        const permiso = await navigator.mediaDevices.getUserMedia({ audio: true });
        permiso.getTracks().forEach((x) => x.stop());
      }
      if (opRef.current.boca !== false) await abrirBoca();
      else if (!hayOido()) throw new Error('sin oído');
      void ciclo();
    } catch {
      await cerrar();
      setAviso('No pude abrir la voz. Sigamos por escrito.');
    }
  }, [abrirBoca, ciclo, cerrar]);

  const volumen = useCallback((): number => {
    try { return sesion.current ? Math.max(sesion.current.getInputVolume(), sesion.current.getOutputVolume()) : 0; } catch { return 0; }
  }, []);

  useEffect(() => { if (op.bloqueado && activaRef.current) void cerrar(); }, [op.bloqueado, cerrar]);
  useEffect(() => () => { void cerrar(); }, [cerrar]);

  return { activa, estado, oido, aviso, alternar, volumen, cerrar };
}
