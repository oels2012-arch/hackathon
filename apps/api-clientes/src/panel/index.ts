/**
 * Cajón `panel/` — dueño: Eddy. Vistas del panel y el orbe (/panel/preguntar) (T-030).
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'panel').
 * Reglas: datos del negocio SOLO con `porNegocio(c, …)` tras `requiereSesion`; entradas con `validar`/`validarCuerpo`
 * y esquemas de @deskathon/shared; errores con `throw new FalloApi('CODIGO')`; IA solo con `llamarIA`.
 */
import { Hono } from 'hono';
import type { Entorno } from '../base';

export const panel = new Hono<Entorno>();
// Vacío a propósito: lo llena Eddy en su rama.
