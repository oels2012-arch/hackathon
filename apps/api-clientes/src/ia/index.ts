/**
 * Cajón `ia/` — T-012 tarea 8 (Eddy). Pasarela de voz ElevenLabs → OpenRouter y pase del negocio.
 * Montar en src/index.ts: `app.route('/', pasarela);` y exentar de CSRF con `exentoDeCsrf(c.req.path)`.
 */
export { pasarela, crearPasarela, exentoDeCsrf, RUTA_PASARELA, type OpcionesPasarela } from './pasarela';
export { firmarPase, verificarPase } from './pase';
export type { EnvPasarela } from './tipos';
