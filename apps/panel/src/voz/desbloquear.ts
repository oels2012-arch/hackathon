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

/**
 * Pulido (trabones) · Crear el AudioContext tarda ~90 ms. Si se crea en el Enter de la primera pregunta, la respuesta
 * arranca con un tirón. Se crea antes, en el primer toque o tecla sobre la caja o el orbe (sigue siendo un gesto: Safari lo deja
 * sonar y Chrome no se queja); el Enter después solo lo reanuda.
 */
export function prepararAudioAlPrimerGesto(): () => void {
  if (typeof window === 'undefined') return () => {};
  const quitar = () => {
    removeEventListener('pointerdown', listo, true);
    removeEventListener('keydown', listo, true);
  };
  // Solo cuando el toque va a la caja de escribir o al orbe (lo que termina en voz): tocar una sección no paga el
  // costo a media animación de la escena.
  function listo(e: Event) {
    const t = e.target as Element | null;
    if (!t?.closest?.('.orbe__entrada, .orbe__micro, .orbe__bola, .modo-alta')) return;
    quitar();
    desbloquearAudio();
  }
  addEventListener('pointerdown', listo, { capture: true, passive: true });
  addEventListener('keydown', listo, { capture: true, passive: true });
  return quitar;
}
