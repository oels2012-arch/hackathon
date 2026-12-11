/**
 * CORS (R23): solo los orígenes de ORIGENES (separados por coma). localhost/127.0.0.1 se permiten
 * cuando DEMO=1 o cuando la propia API corre en local (wrangler dev).
 */
import { cors as corsHono } from 'hono/cors';
import type { Context } from 'hono';
import { HEADER_RASTREO } from './rastreo';
import type { Entorno } from './tipos';

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function origenesPermitidos(lista: string | undefined): string[] {
  return (lista ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function origenPermitido(origen: string, c: Context<Entorno>): string | null {
  if (!origen) return null;
  if (origenesPermitidos(c.env.ORIGENES).includes(origen)) return origen;
  const apiLocal = LOCAL.test(new URL(c.req.url).origin);
  if (LOCAL.test(origen) && (c.env.DEMO === '1' || apiLocal)) return origen;
  return null;
}

export const cors = corsHono({
  origin: (origen, c) => origenPermitido(origen, c as Context<Entorno>),
  credentials: true,
  allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', HEADER_RASTREO],
  exposeHeaders: [HEADER_RASTREO],
  maxAge: 600,
});
