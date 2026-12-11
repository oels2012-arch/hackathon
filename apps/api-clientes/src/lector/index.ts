/**
 * Cajón `lector/` — dueño: Diego. Agente que lee fotos, PDF o Excel del alta.
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'lector').
 * Reglas: datos del negocio SOLO con `porNegocio(c, …)` tras `requiereSesion`; entradas con `validar`/`validarCuerpo`
 * y esquemas de @deskathon/shared; errores con `throw new FalloApi('CODIGO')`; IA solo con `llamarIA`.
 */
import { Hono } from 'hono';
import type { Entorno } from '../base';

export const lector = new Hono<Entorno>();
// Vacío a propósito: lo llena Diego en su rama.
