/**
 * Cajón `ia/` — T-012 tarea 8 (Eddy). Pasarela de voz ElevenLabs → OpenRouter y pase del negocio.
 * Montar en src/index.ts: `app.route('/', pasarela);` (ver OBJECIÓN de CSRF en pasarela.ts / reporte).
 */
export { pasarela, crearPasarela, type OpcionesPasarela } from './pasarela';
export { firmarPase, verificarPase } from './pase';
export type { EnvPasarela } from './tipos';
