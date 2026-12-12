/**
 * Dos demos, un solo código (interruptor de plan por la liga):
 *   /gratis/…  → plan Gratis: oye con el navegador (Whisper de respaldo), contesta solo escrito y animado.
 *   /pro/…     → plan Pro: el asistente de ElevenLabs contesta hablando con la voz IQUORA y entiende preguntas libres.
 *   /…         → panel normal (sin distintivo de demo).
 */
export type Demo = 'gratis' | 'pro' | null;

export function demoDe(path: string): Demo {
  const p = path.split('/')[1];
  return p === 'gratis' || p === 'pro' ? p : null;
}

export const DEMO: Demo = typeof location === 'undefined' ? null : demoDe(location.pathname);

/** Prefijo de las rutas de la demo actual ('' sin demo). */
export const PREFIJO = DEMO ? `/${DEMO}` : '';

/** Quita el prefijo de la demo para leer la escena. */
export const sinPrefijo = (path: string) => (PREFIJO && path.startsWith(PREFIJO) ? path.slice(PREFIJO.length) || '/' : path);
