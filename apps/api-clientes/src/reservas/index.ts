/**
 * Cajón `reservas/` — dueño: Diego. Disponibilidad, crear/cancelar cita, listar citas (T-020). Reservar/cancelar nunca esperan a la IA.
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'reservas').
 * Reglas: datos del negocio SOLO con `porNegocio(c, …)` tras `requiereSesion`; entradas con `validar`/`validarCuerpo`
 * y esquemas de @deskathon/shared; errores con `throw new FalloApi('CODIGO')`; IA solo con `llamarIA`.
 */
import { Hono } from 'hono';
import type { Entorno } from '../base';

export const reservas = new Hono<Entorno>();
// Vacío a propósito: lo llena Diego en su rama.
