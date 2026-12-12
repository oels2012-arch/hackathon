/**
 * Trabajo en segundo plano: la respuesta sale ya y la tarea sigue (Workers: `c.executionCtx.waitUntil`).
 * Reservar y cancelar usan esto para avisar a otros productos sin esperarlos (R12).
 * Nunca lanza ni deja promesas rechazadas sueltas: si la tarea falla, se registra con el rastreo.
 * En pruebas se pasa un ExecutionContext simulado (`simulados/segundo-plano.ts`) para esperar las tareas.
 */
import type { Context } from 'hono';
import { registrarEn } from './rastreo';
import type { Entorno } from './tipos';

export function enSegundoPlano(c: Context<Entorno>, nombre: string, tarea: () => Promise<void>): void {
  const p = (async () => {
    try {
      await tarea();
    } catch (e) {
      registrarEn(c, 'error', 'segundo_plano_falla', { tarea: nombre, detalle: e instanceof Error ? e.message : String(e) });
    }
  })();
  let ctx: { waitUntil(p: Promise<unknown>): void } | undefined;
  try {
    ctx = c.executionCtx; // Hono lanza si no hay ExecutionContext (pruebas sin él, Node local)
  } catch {
    ctx = undefined;
  }
  ctx?.waitUntil(p); // sin ExecutionContext la promesa corre sola (ya trae su catch)
}
