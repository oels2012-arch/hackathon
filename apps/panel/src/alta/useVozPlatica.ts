/**
 * T-041 / T-047 · Voz del onboarding. El cerebro es la pantalla (o la API en /alta); la voz solo pone boca y oído:
 *  - Boca (T-047): las frases del onboarding (src/pendientes/frases.ts) se piden a POST /decir → ElevenLabs TTS con la
 *    voz IQUORA (mp3 cacheado) y suenan por el AudioContext compartido (desbloqueado en el toque: Safari iPhone).
 *    El orbe se mueve con el volumen REAL del audio (AnalyserNode). La siguiente pregunta se precarga.
 *    Frases que no son del onboarding (la plática libre de /alta) siguen por el agente de ElevenLabs como antes.
 *    Si nada de eso contesta (sin créditos, sin red): la frase queda solo en pantalla. NUNCA la voz del navegador
 *    (Eddy 12 dic: sonaba robótica; solo voz IQUORA).
 *  - Oído (T-047): micrófono → MediaRecorder (webm en Chrome, mp4/aac en Safari) → corte por silencio (~1.2 s, tope 15 s)
 *    → WAV 16 kHz → Whisper en POST /oir. Sin sesión (401) en la demo, entra como el negocio de ejemplo y reintenta.
 *    Si /oir falla: lo que oyó el navegador en vivo (Chrome) o, desde ahí, el reconocimiento del navegador.
 * Tope de la demo: si se llegó, no se abre la voz (el alta sigue por escrito). Publicar NUNCA es por voz.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Conversation } from '@elevenlabs/client'; // T-053: se carga al abrir la plática
import { AGENTE_ID, pedirLectura, type EstadoAsistente } from '../asistente/useAsistente';
import { entrarDemo } from '../asistente/gastoDemo';
import { DEMO } from '../app/demo';
import { API } from '../config';
import { limpiarFrase, textoPermitido } from '../pendientes/frases';
import { contextoAudio, desbloquearAudio } from '../voz/desbloquear';
import { conDetalle, ponerMicro, type Volumen } from '../voz/micro';
import { aWav } from '../voz/wav';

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
const hayGrabadora = () => typeof MediaRecorder !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
/** ¿Hay forma de oír? Grabadora (→ Whisper) o el reconocimiento del navegador. */
export const hayOido = () => hayGrabadora() || reconocedor() !== null;

/** iPhone/iPad: el reconocimiento del navegador junto con la grabadora pelea por el micrófono. Ahí no va en paralelo. */
const esIOS = () => typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

// ── Sin voz del navegador (Eddy 12 dic: SOLO la voz IQUORA de ElevenLabs) ─────
/**
 * Si no hay audio IQUORA para una frase, NO se usa speechSynthesis (sonaba robótico): la frase queda solo en pantalla
 * (ya se arma palabra por palabra) y se da un respiro corto para leerla antes de escuchar.
 */
function sinVoz(frase: string): Promise<void> {
  return new Promise((ok) => setTimeout(ok, Math.min(1800, 400 + frase.length * 20)));
}

/** Pase de la pasarela con la sesión del alta (sin caer a la demo: eso cambiaría de negocio). */
export async function paseAlta(): Promise<string | null> {
  try {
    const r = await fetch(`${API}/ia/pase`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!r.ok) return null;
    const j = (await r.json()) as { pase?: unknown };
    return typeof j.pase === 'string' ? j.pase : null;
  } catch { return null; }
}

// ── Boca IQUORA (POST /decir) ────────────────────────────────────────────────
/** Audio ya pedido por frase (precarga). null = /decir no lo dio. Vive lo que la pestaña. */
const audios = new Map<string, Promise<ArrayBuffer | null>>();
/**
 * 12 dic · Las peticiones a /decir van de UNA en UNA: la precarga pedía 3–4 frases a la vez (la primera vez sin caché
 * cada una es una llamada a ElevenLabs, con límite de peticiones simultáneas) y una sola falla apagaba la voz IQUORA
 * para toda la plática → sonaba la del navegador. Cada frase tiene tope de 15 s y un reintento.
 */
let fila: Promise<unknown> = Promise.resolve();
const ESPERA_DECIR_MS = 15_000;
async function traerAudio(t: string, url: string): Promise<ArrayBuffer | null> {
  for (let intento = 0; intento < 2; intento++) {
    const corte = new AbortController();
    const tope = setTimeout(() => corte.abort(), ESPERA_DECIR_MS);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: t }), signal: corte.signal });
      if (r.ok && (r.headers.get('content-type') ?? '').includes('audio')) return await r.arrayBuffer();
      if (r.status === 403 || r.status === 404 || r.status === 413) return null; // no permitida / sin ruta: reintentar no sirve
    } catch { /* sin red o tardó: se reintenta una vez */ } finally { clearTimeout(tope); }
    if (intento === 0) await new Promise((ok) => setTimeout(ok, 700));
  }
  return null;
}
/** Pide (o reusa) el mp3 de una frase permitida. No truena: null si no hay. */
export function pedirAudio(frase: string, url = '/decir'): Promise<ArrayBuffer | null> {
  const t = limpiarFrase(frase);
  const ya = audios.get(t);
  if (ya) return ya;
  const p = fila.then(() => traerAudio(t, url)).then((b) => { if (!b) audios.delete(t); return b; });
  fila = p.catch(() => null);
  audios.set(t, p);
  return p;
}

/**
 * Frase suelta de cierre (≈1 s) que suena mientras el onboarding ya se fue y se ve el panel. Sin respaldo del navegador:
 * si no hay audio IQUORA, no dice nada (no hace esperar a nadie).
 */
export async function decirSuelto(frase: string, url = '/decir'): Promise<void> {
  if (!textoPermitido(frase)) return;
  const mp3 = await pedirAudio(frase, url);
  const ac = contextoAudio();
  if (!mp3 || !ac) return;
  try {
    const b = await ac.decodeAudioData(mp3.slice(0));
    const s = ac.createBufferSource();
    s.buffer = b;
    s.connect(ac.destination);
    s.start();
  } catch { /* sin audio: el panel ya está */ }
}

/** Nivel 0..1 de un AnalyserNode (RMS suavizado lo pone quien llama). */
function rms(an: AnalyserNode, datos: Float32Array<ArrayBuffer>): number {
  an.getFloatTimeDomainData(datos);
  let s = 0;
  for (let i = 0; i < datos.length; i++) s += datos[i]! * datos[i]!;
  return Math.min(1, Math.sqrt(s / datos.length) * 6);
}

// ── Oído ─────────────────────────────────────────────────────────────────────
const SILENCIO_MS = 1200;
const MAX_MS = 15_000;
const SIN_VOZ_MS = 8000;
const UMBRAL_VOZ = 0.12;
const UMBRAL_SILENCIO = 0.06;

interface Opciones {
  /** Lo que hay que decir ahora ("" = nada). */
  frase: () => string;
  /** T-047: lo que probablemente se dirá después (se precarga mientras la persona contesta). */
  siguiente?: () => string;
  /** true = después de decir la frase, escuchar la respuesta. */
  escuchar: () => boolean;
  /** Lo que se oyó (se manda como si lo hubiera escrito). Resuelve cuando ya hay pregunta nueva. */
  alOir: (texto: string) => Promise<unknown>;
  bloqueado: boolean;
  /** Segundos de plática con el agente (solo frases libres; el TTS del onboarding va cacheado). */
  alGastarVoz?: (segundos: number) => void;
  /** T-046: false = sin boca (demo Gratis): la pregunta solo se muestra y se escucha la respuesta. */
  boca?: boolean;
  /** T-046: true mientras no hay que cortar por silencio (p. ej. la ventana de archivos está abierta). */
  paciencia?: () => boolean;
  /** Rutas (pruebas). */
  urlDecir?: string;
  urlOir?: string;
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
  /** El agente falló o colgó: las frases libres quedan solo en pantalla (sin voz del navegador). */
  const bocaRota = useRef(false);
  /** /decir falló 3 veces seguidas (sin créditos, sin llave, sin red): el resto de la plática va solo en texto. */
  const ttsRoto = useRef(false);
  const fallasTts = useRef(0);
  /** /oir falló: el resto de la plática oye el reconocimiento del navegador. */
  const whisperRoto = useRef(false);
  /** El agente ya empezó a decir la frase en curso. */
  const hablando = useRef(false);
  /** Lo que está sonando o grabando ahora (para cortarlo al cerrar). */
  const sonando = useRef<AudioBufferSourceNode | null>(null);
  const grabando = useRef<{ stream: MediaStream; rec?: MediaRecorder; raf?: number; fuente?: MediaStreamAudioSourceNode; cortar: () => void } | null>(null);
  /** Niveles 0..1 para el orbe: mi voz (entrada) y la de IQUORA (salida). */
  const nivelEntrada = useRef(0);
  const nivelSalida = useRef(0);

  const soltarMicro = useCallback(() => {
    const g = grabando.current;
    grabando.current = null;
    if (!g) return;
    if (g.raf) cancelAnimationFrame(g.raf);
    g.stream.getTracks().forEach((t) => t.stop());
    try { g.fuente?.disconnect(); } catch { /* ya */ }
    nivelEntrada.current = 0;
  }, []);

  const cerrar = useCallback(async () => {
    activaRef.current = false;
    setActiva(false);
    setEstado('reposo');
    ponerMicro('apagado');
    try { oyendo.current?.abort(); } catch { /* ya paró */ }
    oyendo.current = null;
    const g = grabando.current;
    if (g?.rec && g.rec.state !== 'inactive') { g.rec.onstop = null; try { g.rec.stop(); } catch { /* ya */ } }
    g?.cortar();
    soltarMicro();
    try { sonando.current?.stop(); } catch { /* ya */ }
    sonando.current = null;
    nivelSalida.current = 0;
    alCallar.current?.();
    const s = sesion.current;
    sesion.current = null;
    if (s) await s.endSession().catch(() => {});
  }, [soltarMicro]);

  const abrirBoca = useCallback(async (): Promise<Sesion> => {
    if (sesion.current) return sesion.current;
    const p = await paseAlta();
    const { Conversation } = await import('@elevenlabs/client');
    const s = await Conversation.startSession({
      agentId: AGENTE_ID,
      ...(p ? { customLlmExtraBody: { pase: p } } : {}),
      connectionType: 'webrtc',
      dynamicVariables: { modo: 'alta', negocio: 'tu negocio', dueno: 'dueño', hoy: '', clientes: 'clientes', personas: 'personas', persona: 'persona', servicios: 'servicios', equipo: '', catalogo: '' },
      onModeChange: ({ mode }: { mode: 'speaking' | 'listening' }) => {
        if (mode === 'speaking') { hablando.current = true; setEstado('hablando'); }
        else { alCallar.current?.(); alCallar.current = null; }
      },
      // Si ElevenLabs cuelga (sin créditos, sin red), la plática NO se cierra: sigue en texto (sin voz del navegador).
      onDisconnect: () => { sesion.current = null; bocaRota.current = true; alCallar.current?.(); alCallar.current = null; },
    } as Parameters<typeof Conversation.startSession>[0]);
    s.setMicMuted(true);
    sesion.current = s;
    return s;
  }, []);

  /** Frase libre (no es del onboarding): el agente la lee como antes. */
  const decirConAgente = useCallback(async (frase: string) => {
    if (bocaRota.current) { await sinVoz(frase); return; }
    let s: Sesion;
    try { s = await abrirBoca(); } catch { bocaRota.current = true; await sinVoz(frase); return; }
    const t0 = performance.now();
    hablando.current = false;
    await new Promise<void>((ok) => {
      const tope = setTimeout(ok, 3000 + frase.length * 90);
      alCallar.current = () => { clearTimeout(tope); ok(); };
      setTimeout(() => { if (!hablando.current) { bocaRota.current = true; clearTimeout(tope); ok(); } }, 4000);
      try { s.sendUserMessage(pedirLectura(frase)); } catch { bocaRota.current = true; clearTimeout(tope); ok(); }
    });
    if (bocaRota.current && !hablando.current) {
      if (sesion.current) { const x = sesion.current; sesion.current = null; void x.endSession().catch(() => {}); }
      await sinVoz(frase);
      return;
    }
    opRef.current.alGastarVoz?.(Math.ceil((performance.now() - t0) / 1000));
  }, [abrirBoca]);

  /** Suena el mp3 por el AudioContext compartido; el orbe lee su volumen. false = no se pudo (decodificar/sonar). */
  const sonar = useCallback(async (mp3: ArrayBuffer): Promise<boolean> => {
    const ac = contextoAudio();
    if (!ac) return false;
    try {
      if (ac.state === 'suspended') await ac.resume().catch(() => {});
      const buf = await ac.decodeAudioData(mp3.slice(0));
      if (!activaRef.current) return true;
      const src = ac.createBufferSource();
      src.buffer = buf;
      const an = ac.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      an.connect(ac.destination);
      sonando.current = src;
      const datos = new Float32Array(an.fftSize);
      let raf = 0;
      let suave = 0;
      const medir = () => {
        const n = rms(an, datos);
        suave = n > suave ? n * 0.6 + suave * 0.4 : n * 0.2 + suave * 0.8;
        nivelSalida.current = suave;
        raf = requestAnimationFrame(medir);
      };
      await new Promise<void>((ok) => {
        const tope = setTimeout(ok, buf.duration * 1000 + 1500);
        const fin = () => { clearTimeout(tope); ok(); };
        src.onended = fin;
        alCallar.current = fin;
        src.start();
        raf = requestAnimationFrame(medir);
      });
      cancelAnimationFrame(raf);
      try { src.disconnect(); an.disconnect(); } catch { /* ya */ }
      if (sonando.current === src) sonando.current = null;
      alCallar.current = null;
      nivelSalida.current = 0;
      return true;
    } catch {
      nivelSalida.current = 0;
      return false;
    }
  }, []);

  /** Dice la frase con la voz IQUORA y espera a que termine. */
  const decir = useCallback(async (frase: string) => {
    if (opRef.current.boca === false) { await new Promise((ok) => setTimeout(ok, 400)); return; }
    setEstado('hablando');
    ponerMicro('silenciado');
    if (!textoPermitido(frase)) { await decirConAgente(frase); return; }
    if (!ttsRoto.current) {
      const mp3 = await pedirAudio(frase, opRef.current.urlDecir);
      if (!activaRef.current) return;
      if (mp3 && (await sonar(mp3))) { fallasTts.current = 0; return; }
      // Una falla suelta ya no apaga la voz para siempre (antes sí, y todo lo demás sonaba con el navegador).
      if (++fallasTts.current >= 3) ttsRoto.current = true;
    }
    await sinVoz(frase);
  }, [decirConAgente, sonar]);

  /** Respaldo: el reconocimiento del navegador (una respuesta, tope 15 s). '' = no oyó nada. */
  const oirNavegador = useCallback(() => new Promise<string>((ok) => {
    const r = reconocedor();
    if (!r) { ok(''); return; }
    oyendo.current = r;
    r.lang = 'es-MX'; r.interimResults = true; r.continuous = false;
    let texto = '';
    const fin = setTimeout(() => { try { r.stop(); } catch { /* ya paró */ } }, MAX_MS);
    r.onresult = (e) => {
      texto = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim();
      setOido(texto);
    };
    r.onerror = () => { clearTimeout(fin); ok(texto); };
    r.onend = () => { clearTimeout(fin); oyendo.current = null; ok(texto); };
    setEstado('escuchando');
    ponerMicro('abierto');
    try { r.start(); } catch { clearTimeout(fin); ok(''); }
  }), []);

  /** Manda el audio a Whisper (/oir). null = /oir falló (no es "no dijo nada"). */
  const aWhisper = useCallback(async (grabado: Blob): Promise<string | null> => {
    try {
      const wav = await aWav(grabado);
      const url = opRef.current.urlOir ?? '/oir';
      const mandar = () => fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'audio/wav' }, body: wav });
      let r = await mandar();
      // Sin sesión (401): la demo entra como el negocio de ejemplo y reintenta UNA vez.
      if (r.status === 401 && DEMO && (await entrarDemo())) r = await mandar();
      // 429 (tope de voz del día) o cualquier falla: null → el resto lo oye el navegador (gratis).
      if (!r.ok) return null;
      return ((await r.json()) as { texto?: string }).texto?.trim() ?? '';
    } catch {
      return null;
    }
  }, []);

  /**
   * Escucha UNA respuesta con Whisper: graba hasta ~1.2 s de silencio (o 15 s). '' = no habló.
   * null = no hay grabadora o falló el micrófono (que siga el navegador).
   */
  const oirWhisper = useCallback(async (): Promise<string | null> => {
    if (!hayGrabadora()) return null;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch { return null; }
    if (!activaRef.current) { stream.getTracks().forEach((t) => t.stop()); return ''; }

    let terminar: (b: Blob | null) => void = () => {};
    const grabado = new Promise<Blob | null>((ok) => { terminar = ok; });
    const g: NonNullable<typeof grabando.current> = { stream, cortar: () => terminar(null) };
    grabando.current = g;

    // Volumen del micrófono (AnalyserNode sobre el contexto compartido, desbloqueado en el toque).
    const ac = contextoAudio();
    let an: AnalyserNode | null = null;
    if (ac) {
      if (ac.state === 'suspended') void ac.resume().catch(() => {});
      try {
        an = ac.createAnalyser();
        an.fftSize = 1024;
        an.smoothingTimeConstant = 0.6;
        g.fuente = ac.createMediaStreamSource(stream);
        g.fuente.connect(an);
      } catch { an = null; }
    }
    const datos = new Float32Array(an?.fftSize ?? 1024);
    const inicio = performance.now();
    let ultimaVoz = inicio;
    let huboVoz = false;
    let suave = 0;

    // Texto en vivo del navegador (Chrome/Android; en iPhone pelea con la grabadora y no va): de respaldo si /oir falla.
    let vivo = '';
    const r = !esIOS() ? reconocedor() : null;
    if (r) {
      r.lang = 'es-MX'; r.interimResults = true; r.continuous = true;
      r.onresult = (e) => { vivo = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim(); setOido(vivo); };
      r.onerror = () => {}; r.onend = () => {};
      try { r.start(); oyendo.current = r; } catch { /* sin texto en vivo */ }
    }

    let rec: MediaRecorder;
    try { rec = new MediaRecorder(stream); } catch { soltarMicro(); return null; }
    g.rec = rec;
    const trozos: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
    rec.onstop = () => terminar(huboVoz ? new Blob(trozos, { type: rec.mimeType || 'audio/webm' }) : null);
    const parar = () => { if (rec.state !== 'inactive') rec.stop(); };

    const medir = () => {
      if (grabando.current !== g) return;
      const ahora = performance.now();
      if (an) {
        const n = rms(an, datos);
        suave = n > suave ? n * 0.6 + suave * 0.4 : n * 0.15 + suave * 0.85;
        nivelEntrada.current = suave;
        if (suave > UMBRAL_VOZ) { huboVoz = true; ultimaVoz = ahora; } else if (suave > UMBRAL_SILENCIO) ultimaVoz = ahora;
      } else { huboVoz = true; ultimaVoz = ahora; } // sin audio web: se corta al tope
      const largo = ahora - inicio;
      if ((huboVoz && ahora - ultimaVoz > SILENCIO_MS) || largo > MAX_MS) { parar(); return; }
      if (!huboVoz && largo > SIN_VOZ_MS) { parar(); return; }
      g.raf = requestAnimationFrame(medir);
    };

    setEstado('escuchando');
    ponerMicro('abierto');
    rec.start(250);
    g.raf = requestAnimationFrame(medir);

    const blob = await grabado;
    try { r?.stop(); } catch { /* ya */ }
    if (oyendo.current === r) oyendo.current = null;
    soltarMicro();
    if (!blob || !activaRef.current) return '';
    setEstado('pensando');
    ponerMicro('silenciado');
    const texto = await aWhisper(blob);
    if (texto !== null) { if (texto) setOido(texto); return texto; }
    whisperRoto.current = true;
    return vivo; // lo que oyó el navegador (puede ser '')
  }, [aWhisper, soltarMicro]);

  /** Escucha UNA respuesta. '' = no oyó nada. */
  const oir = useCallback(async (): Promise<string> => {
    if (!whisperRoto.current) {
      const t = await oirWhisper();
      if (t !== null) return t;
      whisperRoto.current = true;
    }
    return oirNavegador();
  }, [oirWhisper, oirNavegador]);

  const ciclo = useCallback(async () => {
    let dicha = '';
    let silencios = 0;
    while (activaRef.current) {
      const frase = opRef.current.frase();
      if (frase && frase !== dicha) {
        dicha = frase;
        // Mientras dice esta, precarga la que sigue (así no hay espera entre preguntas).
        const sig = opRef.current.boca !== false && !ttsRoto.current ? opRef.current.siguiente?.() : '';
        if (sig && textoPermitido(sig)) void pedirAudio(sig, opRef.current.urlDecir);
        await decir(frase);
        if (!activaRef.current) break;
      }
      if (!opRef.current.escuchar()) break;
      setOido('');
      const roto = whisperRoto.current;
      const t = await oir();
      if (!activaRef.current) break;
      if (!t) {
        // Si justo se rompió Whisper, no cuenta como silencio: vuelve a oír con el navegador.
        if (!roto && whisperRoto.current) continue;
        if (++silencios >= 2 && !opRef.current.paciencia?.()) break;
        await new Promise((ok) => setTimeout(ok, 500)); // si el oído se corta solo, no gira en vacío
        continue;
      }
      silencios = 0;
      setEstado('pensando');
      ponerMicro('silenciado');
      await opRef.current.alOir(t);
    }
    if (activaRef.current) { activaRef.current = false; setActiva(false); setEstado('reposo'); ponerMicro('apagado'); }
  }, [decir, oir]);

  /** Tocar el orbe: empieza a platicar por voz o la cierra. */
  const alternar = useCallback(async () => {
    if (activaRef.current) { await cerrar(); return; }
    if (opRef.current.bloqueado) { setAviso('La voz de la demo llegó a su tope. Sigamos por escrito.'); return; }
    setAviso(null);
    // Dentro del toque, antes de cualquier await: Safari deja sonar el audio (IQUORA).
    desbloquearAudio();
    bocaRota.current = false;
    ttsRoto.current = false;
    fallasTts.current = 0;
    whisperRoto.current = false;
    setEstado('conectando');
    activaRef.current = true;
    setActiva(true);
    const conBoca = opRef.current.boca !== false;
    const primera = opRef.current.frase();
    // La primera frase se pide ya (mientras se da permiso al micrófono).
    if (conBoca && primera && textoPermitido(primera)) void pedirAudio(primera, opRef.current.urlDecir);
    try {
      if (!hayOido()) throw new Error('sin oído');
      const permiso = await navigator.mediaDevices.getUserMedia({ audio: true });
      permiso.getTracks().forEach((x) => x.stop());
      // Solo la plática libre usa al agente: se abre de una vez para que no tarde la primera frase.
      if (conBoca && primera && !textoPermitido(primera)) await abrirBoca().catch(() => { bocaRota.current = true; });
      void ciclo();
    } catch {
      await cerrar();
      setAviso('No pude abrir la voz. Sigamos por escrito.');
    }
  }, [abrirBoca, ciclo, cerrar]);

  const volumen: Volumen = useMemo(() => {
    const agente = (f: 'getInputVolume' | 'getOutputVolume') => { try { return sesion.current ? sesion.current[f]() : 0; } catch { return 0; } };
    const entrada = () => Math.max(nivelEntrada.current, agente('getInputVolume'));
    const salida = () => Math.max(nivelSalida.current, agente('getOutputVolume'));
    return conDetalle(() => Math.max(entrada(), salida()), entrada, salida);
  }, []);

  useEffect(() => { if (op.bloqueado && activaRef.current) void cerrar(); }, [op.bloqueado, cerrar]);
  useEffect(() => () => { void cerrar(); }, [cerrar]);

  return { activa, estado, oido, aviso, alternar, volumen, cerrar };
}
