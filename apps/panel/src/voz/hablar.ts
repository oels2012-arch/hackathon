/**
 * Voz gratis · reproductor. Dos modos:
 * - "grabada": junta los audios grabados con la voz IQUORA (5Fn67DOUB7bmJYb8tMaH) uno tras otro, sin huecos.
 *   Los audios viven en /voz/<clave>.mp3 y la lista en /voz/manifiesto.json (["f-va", "n-8", …]).
 * - "navegador" (respaldo para probar mientras Eddy aprueba el guion): speechSynthesis en es-MX.
 * Si a una respuesta le falta aunque sea un audio, se dice completa con la voz del navegador (no se mezclan voces).
 * Interruptor: VITE_VOZ_GRABADA=1 (o `usarGrabada(true)`).
 */
import { clavesPieza, type Respuesta } from './respuestas';

export const VOZ_IQUORA = '5Fn67DOUB7bmJYb8tMaH';
const BASE = '/voz';

let grabada = (import.meta.env?.VITE_VOZ_GRABADA as string | undefined) === '1';
export function usarGrabada(si: boolean) { grabada = si; }
export function modoVoz(): 'grabada' | 'navegador' { return grabada ? 'grabada' : 'navegador'; }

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
    ctx ??= new AudioContext();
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

async function conGrabadas(r: Respuesta): Promise<Hablando | null> {
  const claves = r.piezas.flatMap(clavesPieza);
  const hay = await cargarManifiesto();
  if (!claves.every((c) => hay.has(c))) return null;
  const bufs = await Promise.all(claves.map(buffer)).catch(() => null);
  if (!bufs || !ctx) return null;
  if (ctx.state === 'suspended') await ctx.resume();
  const c = ctx;
  let t = c.currentTime + 0.05;
  const fuentes = bufs.map((b) => {
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(t);
    t += b.duration;
    return s;
  });
  let fin!: () => void;
  const termino = new Promise<void>((ok) => { fin = ok; });
  fuentes[fuentes.length - 1]!.onended = () => fin();
  return { termino, callar: () => { fuentes.forEach((s) => { try { s.stop(); } catch { /* ya paró */ } }); fin(); } };
}

function vozDelNavegador(): SpeechSynthesisVoice | undefined {
  const voces = speechSynthesis.getVoices();
  return voces.find((v) => v.lang === 'es-MX') ?? voces.find((v) => v.lang === 'es-US') ?? voces.find((v) => v.lang.startsWith('es'));
}

function conNavegador(texto: string): Hablando {
  if (typeof speechSynthesis === 'undefined') return { termino: Promise.resolve(), callar: () => {} };
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto.replace(/[¡¿]/g, ''));
  u.lang = 'es-MX';
  const v = vozDelNavegador();
  if (v) u.voice = v;
  u.rate = 1.05; // un poquito ágil, tono optimista
  u.pitch = 1.08;
  const termino = new Promise<void>((ok) => { u.onend = () => ok(); u.onerror = () => ok(); });
  speechSynthesis.speak(u);
  return { termino, callar: () => speechSynthesis.cancel() };
}

/** Dice una respuesta. Devuelve cuándo termina y cómo callarla. */
export async function hablar(r: Respuesta): Promise<Hablando> {
  if (grabada) {
    const g = await conGrabadas(r).catch(() => null);
    if (g) return g;
  }
  return conNavegador(r.texto);
}
