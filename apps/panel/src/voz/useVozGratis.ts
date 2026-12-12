/**
 * useVozGratis(): el oído y la boca de la versión gratis.
 *   micrófono → (nivel en vivo + texto en vivo del navegador) → Whisper en /oir → entender() → respuesta hablada.
 * Se ve que escucha: `leerNivel()` (0..1) sale de un AnalyserNode, ~60 veces por segundo (sin re-render por cuadro).
 * Se corta solo cuando el dueño deja de hablar (~1.2 s de silencio) o a los 12 s.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { entender, type Contexto, type Entendido, type Intencion } from './entender';
import { hablar, type Hablando } from './hablar';
import { responder, type Hechos, FIJAS } from './respuestas';
import { aWav } from './wav';
import { contextoAudio, desbloquearAudio } from './desbloquear';

export type EstadoVoz = 'reposo' | 'escuchando' | 'pensando' | 'hablando';

export interface OpcionesVozGratis {
  /** Nombres del equipo, clientes, servicios, vocabulario, sección actual. */
  contexto: Contexto | (() => Contexto);
  /** Lo que la escena sabe para contestar ("8 citas, sigue Juan a las 4:30"). Sin esto, contesta corto. */
  hechos?: (i: Intencion) => Hechos | undefined | Promise<Hechos | undefined>;
  /** Se llama en cuanto se entiende la frase (antes de hablar): aquí la pantalla arma la escena. */
  alEntender?: (r: Entendido) => void;
  /** false = no habla (solo entiende). */
  conVoz?: boolean;
  /** Ruta de Whisper. */
  url?: string;
  /**
   * Primero lo que oyó el navegador (Web Speech, es-MX, gratis): si entender() lo entiende, no se llama a Whisper.
   * Si no lo entiende (o el navegador no oye), Whisper en /oir de respaldo.
   */
  preferirNavegador?: boolean;
  /** Si /oir responde 401: abre una sesión (la demo usa la del negocio de ejemplo). true = reintentar. */
  alSinSesion?: () => Promise<boolean>;
}

/**
 * ¿El 429 de /oir es el tope de voz del día? Regresa un aviso corto y amable (o null si no es eso).
 * El Worker manda { error: 'Llegaste al límite de voz de hoy', motivo: 'tope_negocio' | 'tope_global' }.
 */
export function avisoTopeVoz(status: number, cuerpo: unknown): string | null {
  if (status !== 429) return null;
  const e = (cuerpo as { error?: unknown } | null)?.error;
  const base = typeof e === 'string' && e.trim() ? e.trim().replace(/[.!]+$/, '') : 'Llegaste al límite de voz de hoy';
  return `${base}. Escríbeme y sigo contigo.`;
}

export interface Tiempos { oir?: number; whisper?: number; total?: number }

const SILENCIO_MS = 1200;
const MAX_MS = 12_000;
const SIN_VOZ_MS = 6000;
const UMBRAL_VOZ = 0.12;
const UMBRAL_SILENCIO = 0.06;

type Reconocedor = { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null; start(): void; stop(): void; abort(): void };

function reconocedorDelNavegador(): Reconocedor | null {
  const w = globalThis as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

function pistaParaWhisper(c: Contexto): string {
  const lista = [...(c.personas ?? []), ...(c.servicios ?? []), ...(c.clientes ?? []).slice(0, 30)];
  return lista.join(', ').slice(0, 400);
}

export function useVozGratis(op: OpcionesVozGratis) {
  const [estado, setEstado] = useState<EstadoVoz>('reposo');
  /** Nivel del micrófono 0..1. En un ref: el orbe lo lee en su propio cuadro (no re-dibuja todo el panel). */
  const nivel = useRef(0);
  const leerNivel = useCallback(() => nivel.current, []);
  const [textoOido, setTextoOido] = useState('');
  const [intenciones, setIntenciones] = useState<Intencion[]>([]);
  const [sugerencias, setSugerencias] = useState<string[]>([]);
  const [dicho, setDicho] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** Aviso para el dueño (hoy: tope de voz del día). Se muestra tal cual. */
  const [aviso, setAviso] = useState<string | null>(null);
  const [tiempos, setTiempos] = useState<Tiempos>({});

  const opRef = useRef(op);
  opRef.current = op;
  const r = useRef<{
    stream?: MediaStream; fuente?: MediaStreamAudioSourceNode; rec?: MediaRecorder; trozos: Blob[]; raf?: number; vivo?: Reconocedor | null;
    textoVivo: string; inicio: number; ultimaVoz: number; huboVoz: boolean; boca?: Hablando; cancelado: boolean;
  }>({ trozos: [], textoVivo: '', inicio: 0, ultimaVoz: 0, huboVoz: false, cancelado: false });

  const soltarMicro = useCallback(() => {
    const s = r.current;
    if (s.raf) cancelAnimationFrame(s.raf);
    s.raf = undefined;
    s.stream?.getTracks().forEach((t) => t.stop());
    s.stream = undefined;
    try { s.fuente?.disconnect(); } catch { /* ya se soltó */ }
    s.fuente = undefined;
    try { s.vivo?.abort(); } catch { /* ya paró */ }
    s.vivo = null;
    nivel.current = 0;
  }, []);

  const procesar = useCallback(async (grabado: Blob, fin: number) => {
    const s = r.current;
    const ctx = typeof opRef.current.contexto === 'function' ? opRef.current.contexto() : opRef.current.contexto;
    setEstado('pensando');
    let texto = '';
    let msWhisper: number | undefined;
    let tope: string | null = null;
    const delNavegador = s.textoVivo.trim();
    const yaEntendido = opRef.current.preferirNavegador && delNavegador ? entender(delNavegador, ctx) : null;
    if (yaEntendido?.ok) texto = delNavegador;
    else try {
      const wav = await aWav(grabado);
      const t0 = performance.now();
      const oir = () => fetch(opRef.current.url ?? '/oir', {
        method: 'POST',
        headers: { 'content-type': 'audio/wav', 'x-pista': encodeURIComponent(pistaParaWhisper(ctx)) },
        body: wav,
      });
      let resp = await oir();
      // Sin sesión (401): la demo entra como el negocio de ejemplo y reintenta UNA vez.
      if (resp.status === 401 && opRef.current.alSinSesion && (await opRef.current.alSinSesion())) resp = await oir();
      msWhisper = Math.round(performance.now() - t0);
      if (resp.status === 429) tope = avisoTopeVoz(429, await resp.json().catch(() => null));
      if (!resp.ok) throw new Error(`oir ${resp.status}`);
      texto = ((await resp.json()) as { texto?: string }).texto?.trim() ?? '';
    } catch (e) {
      // Sin red o sin Whisper: usa lo que oyó el navegador (si oyó algo).
      texto = s.textoVivo.trim();
      if (!texto) setError(e instanceof Error ? e.message : 'no se pudo oír');
    }
    if (s.cancelado) return;
    // Tope de voz del día y el navegador no oyó nada: aviso amable en vez de "no te escuché".
    if (tope && !texto) {
      setError(tope);
      setAviso(tope);
      setEstado('reposo');
      return;
    }
    setTextoOido(texto);
    const entendido = yaEntendido?.ok ? yaEntendido : entender(texto, ctx);
    setTiempos({ oir: Math.round(fin - s.inicio), whisper: msWhisper, total: Math.round(performance.now() - fin) });
    setIntenciones(entendido.intenciones);
    setSugerencias(entendido.sugerencias);
    opRef.current.alEntender?.(entendido);

    if (opRef.current.conVoz === false) { setEstado('reposo'); return; }
    setEstado('hablando');
    const frases: string[] = [];
    try {
      if (!texto) {
        const resp = { piezas: [{ t: 'f' as const, id: 'no_te_escuche' as const }], texto: FIJAS.no_te_escuche };
        frases.push(resp.texto);
        setDicho(resp.texto);
        s.boca = await hablar(resp);
        await s.boca.termino;
      } else {
        for (const i of entendido.intenciones) {
          if (s.cancelado) break;
          const hechos = (await opRef.current.hechos?.(i)) ?? {};
          const resp = responder(i, hechos, ctx.vocabulario);
          frases.push(resp.texto);
          setDicho(frases.join(' '));
          s.boca = await hablar(resp);
          await s.boca.termino;
        }
      }
    } finally {
      s.boca = undefined;
      if (!s.cancelado) setEstado('reposo');
    }
  }, []);

  const parar = useCallback(() => {
    const s = r.current;
    if (s.rec && s.rec.state !== 'inactive') s.rec.stop(); // onstop → procesar
    else soltarMicro();
  }, [soltarMicro]);

  /** Calla al asistente y suelta el micrófono sin procesar nada. */
  const cancelar = useCallback(() => {
    const s = r.current;
    s.cancelado = true;
    s.boca?.callar();
    if (s.rec && s.rec.state !== 'inactive') { s.rec.onstop = null; s.rec.stop(); }
    soltarMicro();
    setEstado('reposo');
  }, [soltarMicro]);

  const empezar = useCallback(async () => {
    const s = r.current;
    s.boca?.callar();
    s.cancelado = false;
    setError(null);
    setAviso(null);
    setTextoOido('');
    setDicho('');
    setIntenciones([]);
    // Safari: el audio se desbloquea aquí, todavía dentro del toque (antes del primer await).
    desbloquearAudio();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      setError('Sin permiso de micrófono');
      return;
    }
    s.stream = stream;
    s.trozos = [];
    s.textoVivo = '';
    s.inicio = performance.now();
    s.ultimaVoz = s.inicio;
    s.huboVoz = false;

    // Nivel del micrófono (AnalyserNode sobre el contexto compartido, ya desbloqueado en el toque).
    const ac = contextoAudio();
    let an: AnalyserNode | null = null;
    if (ac) {
      if (ac.state === 'suspended') void ac.resume().catch(() => {});
      an = ac.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0.6;
      s.fuente = ac.createMediaStreamSource(stream);
      s.fuente.connect(an);
    }
    const datos = new Float32Array(an?.fftSize ?? 1024);
    let suave = 0;
    const medir = () => {
      an?.getFloatTimeDomainData(datos);
      let suma = 0;
      for (let i = 0; i < datos.length; i++) suma += datos[i]! * datos[i]!;
      const rms = Math.sqrt(suma / datos.length);
      const n = Math.min(1, rms * 6);
      suave = n > suave ? n * 0.6 + suave * 0.4 : n * 0.15 + suave * 0.85;
      nivel.current = suave;
      const ahora = performance.now();
      // Sin audio web no hay nivel: se corta al tope de tiempo o cuando el dueño vuelve a tocar.
      if (!an) { s.huboVoz = true; s.ultimaVoz = ahora; }
      if (suave > UMBRAL_VOZ) { s.huboVoz = true; s.ultimaVoz = ahora; }
      else if (suave > UMBRAL_SILENCIO) s.ultimaVoz = ahora;
      const largo = ahora - s.inicio;
      if ((s.huboVoz && ahora - s.ultimaVoz > SILENCIO_MS) || largo > MAX_MS) { parar(); return; }
      if (!s.huboVoz && largo > SIN_VOZ_MS) { cancelar(); return; }
      s.raf = requestAnimationFrame(medir);
    };
    s.raf = requestAnimationFrame(medir);

    // Grabación para Whisper.
    const rec = new MediaRecorder(stream);
    s.rec = rec;
    rec.ondataavailable = (e) => { if (e.data.size) s.trozos.push(e.data); };
    rec.onstop = () => {
      const fin = performance.now();
      const blob = new Blob(s.trozos, { type: rec.mimeType || 'audio/webm' });
      soltarMicro();
      if (!s.cancelado) void procesar(blob, fin);
    };
    rec.start(250);

    // Texto en vivo (si el navegador lo trae; Chrome sí). Lo definitivo lo dice Whisper.
    const vivo = reconocedorDelNavegador();
    if (vivo) {
      vivo.lang = 'es-MX';
      vivo.interimResults = true;
      vivo.continuous = true;
      vivo.onresult = (e) => {
        let t = '';
        for (let i = 0; i < e.results.length; i++) t += e.results[i]![0]!.transcript;
        s.textoVivo = t;
        setTextoOido(t);
      };
      vivo.onerror = () => {};
      try { vivo.start(); s.vivo = vivo; } catch { /* sin texto en vivo */ }
    }
    setEstado('escuchando');
  }, [parar, cancelar, procesar, soltarMicro]);

  useEffect(() => () => { r.current.cancelado = true; r.current.boca?.callar(); soltarMicro(); }, [soltarMicro]);

  return { empezar, parar, cancelar, estado, leerNivel, textoOido, intenciones, sugerencias, dicho, error, aviso, tiempos };
}
