/**
 * Voz gratis · reproductor. Dos modos:
 * - "grabada": junta los audios grabados con la voz IQUORA (5Fn67DOUB7bmJYb8tMaH) uno tras otro, sin huecos.
 *   Los audios viven en /voz/<clave>.mp3 y la lista en /voz/manifiesto.json (["f-va", "n-8", …]).
 * - Sin la voz del navegador (Eddy no la quiere): si a una respuesta le falta aunque sea un audio, NO se habla;
 *   solo se ve el texto animado (no se mezclan voces).
 * Encendido por defecto; VITE_VOZ_GRABADA=0 lo apaga.
 */
import { clavesPieza, type Respuesta } from './respuestas';
import { contextoAudio } from './desbloquear';

export const VOZ_IQUORA = '5Fn67DOUB7bmJYb8tMaH';
const BASE = '/voz';

// Encendido por defecto: solo los mp3 IQUORA. VITE_VOZ_GRABADA=0 lo apaga (y entonces el panel no habla).
let grabada = (import.meta.env?.VITE_VOZ_GRABADA as string | undefined) !== '0';
export function usarGrabada(si: boolean) { grabada = si; }
export function modoVoz(): 'grabada' | 'silencio' { return grabada ? 'grabada' : 'silencio'; }

let manifiesto: Promise<Set<string>> | null = null;
function cargarManifiesto(): Promise<Set<string>> {
  manifiesto ??= fetch(`${BASE}/manifiesto.json`).then((r) => (r.ok ? r.json() : [])).then((l: string[]) => new Set(l)).catch(() => new Set<string>());
  return manifiesto;
}

let ctx: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer>>();
function buffer(clave: string): Promise<AudioBuffer> {
  let b = buffers.get(clave);
  if (!b) {
    // El mismo contexto que se desbloquea en el toque (Safari no deja sonar uno creado fuera del toque).
    ctx ??= contextoAudio();
    if (!ctx) return Promise.reject(new Error('sin audio'));
    const c = ctx;
    b = fetch(`${BASE}/${clave}.mp3`).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a));
    buffers.set(clave, b);
  }
  return b;
}

export interface Hablando { termino: Promise<void>; callar: () => void }

/** Pide los audios por adelantado (por ejemplo, los arranques "¡Va!", "¡Listo!"). */
export async function precargar(claves: string[]) {
  if (!grabada) return;
  const hay = await cargarManifiesto();
  await Promise.allSettled(claves.filter((c) => hay.has(c)).map(buffer));
}

// Medidor de lo que suena (para que las partículas del orbe se muevan con la voz que contesta).
let medidor: { c: AudioContext; an: AnalyserNode; datos: Float32Array<ArrayBuffer> } | null = null;
function medidorSalida(c: AudioContext): AudioNode {
  if (medidor?.c !== c) {
    const an = c.createAnalyser();
    an.fftSize = 512;
    an.connect(c.destination);
    medidor = { c, an, datos: new Float32Array(an.fftSize) };
  }
  return medidor.an;
}

/** Nivel 0..1 de la voz grabada que está sonando (0 si no suena nada). */
export function nivelSalida(): number {
  if (!medidor || medidor.c.state !== 'running') return 0;
  medidor.an.getFloatTimeDomainData(medidor.datos);
  let suma = 0;
  for (let i = 0; i < medidor.datos.length; i++) suma += medidor.datos[i]! * medidor.datos[i]!;
  return Math.min(1, Math.sqrt(suma / medidor.datos.length) * 5);
}

async function conGrabadas(r: Respuesta): Promise<Hablando | null> {
  const claves = r.piezas.flatMap(clavesPieza);
  const hay = await cargarManifiesto();
  if (!claves.every((c) => hay.has(c))) return null;
  const bufs = await Promise.all(claves.map(buffer)).catch(() => null);
  if (!bufs || !ctx) return null;
  if (ctx.state === 'suspended') await ctx.resume();
  const c = ctx;
  const salida = medidorSalida(c);
  let t = c.currentTime + 0.05;
  const fuentes = bufs.map((b) => {
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(salida);
    s.start(t);
    t += b.duration;
    return s;
  });
  let fin!: () => void;
  const termino = new Promise<void>((ok) => { fin = ok; });
  fuentes[fuentes.length - 1]!.onended = () => fin();
  return { termino, callar: () => { fuentes.forEach((s) => { try { s.stop(); } catch { /* ya paró */ } }); fin(); } };
}

/**
 * Sin audio IQUORA para alguna pieza: el panel NO habla (Eddy no quiere la voz robot del navegador).
 * Solo se ve el texto animado; "termina" tras un rato de lectura para que la escena lleve su ritmo.
 */
function enSilencio(texto: string): Hablando {
  let fin!: () => void;
  const termino = new Promise<void>((ok) => { fin = ok; });
  const t = setTimeout(() => fin(), Math.min(4000, 600 + texto.length * 35));
  return { termino, callar: () => { clearTimeout(t); fin(); } };
}

/** Dice una respuesta. Devuelve cuándo termina y cómo callarla. */
export async function hablar(r: Respuesta): Promise<Hablando> {
  if (grabada) {
    const g = await conGrabadas(r).catch(() => null);
    if (g) return g;
  }
  return enSilencio(r.texto);
}
