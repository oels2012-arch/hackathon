/**
 * Solo en desarrollo (y para las capturas): hace que el orbe "hable" o "piense" sin ElevenLabs.
 *   window.yakedoOrbe.hablar(8000)   // 8 s en estado hablando, con un volumen de voz sintético (sílabas)
 *   window.yakedoOrbe.pensar(4000)   // 4 s en estado pensando (como cuando el alta lee tu lista)
 * Junto con window.yakedo.hablar('…') (que mueve la respuesta), se ve todo el "orbe explica" sin gastar créditos.
 */
import { useSyncExternalStore } from 'react';

let hastaMs = 0;
let piensaHastaMs = 0;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export function hablarDeEnsayo(ms: number) {
  hastaMs = performance.now() + ms;
  avisar();
  setTimeout(avisar, ms + 20);
}

export function pensarDeEnsayo(ms: number) {
  piensaHastaMs = performance.now() + ms;
  avisar();
  setTimeout(avisar, ms + 20);
}

const ahoraHabla = () => performance.now() < hastaMs;
const ahora = (): 'hablando' | 'pensando' | null => (ahoraHabla() ? 'hablando' : performance.now() < piensaHastaMs ? 'pensando' : null);
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

/** true mientras dura el ensayo de habla. */
export function useEnsayoHabla(): boolean {
  return useSyncExternalStore(suscribir, ahoraHabla, () => false);
}

/** Estado de ensayo (habla o piensa), o null si no hay ensayo. */
export function useEnsayo(): 'hablando' | 'pensando' | null {
  return useSyncExternalStore(suscribir, ahora, () => null);
}

/** Volumen sintético: sílabas (~5 por segundo) con pausas entre frases. */
export function volumenDeEnsayo(): number {
  if (!ahoraHabla()) return 0;
  const t = performance.now() / 1000;
  const silaba = Math.max(0, Math.sin(t * Math.PI * 5.2)) ** 1.5;
  const frase = Math.sin(t * 0.9) > -0.75 ? 1 : 0.05;
  return (0.12 + 0.28 * silaba * (0.6 + 0.4 * Math.sin(t * 2.3))) * frase;
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { yakedoOrbe: unknown }).yakedoOrbe = { hablar: hablarDeEnsayo, pensar: pensarDeEnsayo };
}
