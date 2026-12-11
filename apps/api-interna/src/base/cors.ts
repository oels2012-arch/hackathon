// Solo nuestras direcciones (ORIGENES) y localhost cuando ENTORNO=local. /avisos no usa navegador, no necesita CORS.
import { cors } from 'hono/cors';
import type { Context } from 'hono';
import type { Bindings } from './tipos';
import { HEADER_RASTREO } from './rastreo';

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export function origenPermitido(origen: string, env: Bindings): string | null {
  if (!origen) return null;
  const lista = (env.ORIGENES ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (lista.includes(origen)) return origen;
  if (env.ENTORNO === 'local' && LOCALHOST.test(origen)) return origen;
  return null;
}

export const corsInterno = cors({
  origin: (origen: string, c: Context) => origenPermitido(origen, (c.env ?? {}) as Bindings),
  credentials: true,
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type', HEADER_RASTREO],
  exposeHeaders: [HEADER_RASTREO],
  maxAge: 600,
});
