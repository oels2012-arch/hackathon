/**
 * Pone en c.var los puertos inyectados (solo local y pruebas). Con `{}` no pone nada: producción igual que antes.
 */
import { createMiddleware } from 'hono/factory';
import type { PuertosInyectables } from './puertos';
import type { Entorno } from './tipos';

export function inyectarPuertos(p: PuertosInyectables) {
  return createMiddleware<Entorno>(async (c, next) => {
    if (p.sql) c.set('sql', p.sql);
    if (p.sqlStripe) c.set('sqlStripe', p.sqlStripe);
    if (p.reloj) c.set('reloj', p.reloj);
    if (p.ia) c.set('ia', p.ia);
    if (p.archivos) c.set('archivos', p.archivos);
    if (p.mensajes) c.set('mensajes', p.mensajes);
    if (p.avisoInterno) c.set('avisoInterno', p.avisoInterno);
    await next();
  });
}
