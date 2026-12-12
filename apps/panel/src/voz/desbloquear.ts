/**
 * T-039 · Safari (WebKit) solo deja sonar audio y medir el micrófono si el AudioContext se crea o se
 * reanuda DENTRO del toque del dueño. Por eso hay UN solo contexto para todo el panel y se desbloquea
 * de forma síncrona en el clic (antes de cualquier `await`), con un sonido mudo de 1 muestra.
 */
let ctx: AudioContext | null = null;

type ConWebkit = typeof globalThis & { webkitAudioContext?: typeof AudioContext };

/** El AudioContext compartido (se crea la primera vez). null si el navegador no tiene audio web. */
export function contextoAudio(): AudioContext | null {
  if (ctx && ctx.state !== 'closed') return ctx;
  const C = globalThis.AudioContext ?? (globalThis as ConWebkit).webkitAudioContext;
  if (!C) return null;
  try { ctx = new C(); } catch { ctx = null; }
  return ctx;
}

/** Llamar en el manejador del toque/clic/Enter, antes de cualquier `await`. No truena nunca. */
export function desbloquearAudio(): void {
  const c = contextoAudio();
  if (!c) return;
  try {
    if (c.state === 'suspended') void c.resume();
    const b = c.createBuffer(1, 1, c.sampleRate);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(0);
  } catch { /* sin audio: el panel sigue escrito */ }
}
