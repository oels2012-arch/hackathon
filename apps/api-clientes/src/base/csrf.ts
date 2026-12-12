/**
 * Candado CSRF. La cookie de sesión es SameSite=None (las apps viven en subdominios workers.dev distintos),
 * así que toda petición que CAMBIA datos (POST/PUT/PATCH/DELETE) debe:
 *   1. traer `Origin` de la lista cerrada (ORIGENES, o localhost con DEMO=1 / API local), y
 *   2. traer `Content-Type: application/json` (un formulario o text/plain de otro sitio no pasa).
 * Si no → 403 PROHIBIDO con la forma única. GET/HEAD/OPTIONS no cambian datos y no se revisan.
 * Subir archivos (multipart) usará `contraCsrf({ tipos: ['multipart/form-data'] })` en su ruta.
 *
 * EXCEPCIÓN (T-033): POST /stripe/webhook lo llama Stripe (sin Origin, sin cookie). Su candado es la firma
 * `Stripe-Signature` (plan/firma.ts; además se monta antes del candado). Solo esa ruta exacta y solo POST; nada más se salta el CSRF.
 */
import { createMiddleware } from 'hono/factory';
import { origenPermitido } from './cors';
import { FalloApi } from './errores';
import type { Entorno } from './tipos';

const CAMBIAN_DATOS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const RUTA_STRIPE_WEBHOOK = '/stripe/webhook';

export function contraCsrf(opciones: { tipos?: string[] } = {}) {
  const tipos = opciones.tipos ?? ['application/json'];
  return createMiddleware<Entorno>(async (c, next) => {
    const webhookStripe = c.req.method === 'POST' && c.req.path === RUTA_STRIPE_WEBHOOK;
    if (CAMBIAN_DATOS.has(c.req.method) && !webhookStripe) {
      const origen = c.req.header('origin') ?? '';
      if (!origenPermitido(origen, c)) {
        throw new FalloApi('PROHIBIDO', { mensaje: 'Esta petición no viene de una de nuestras pantallas.' });
      }
      const tipo = (c.req.header('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      if (!tipos.includes(tipo)) {
        throw new FalloApi('PROHIBIDO', { mensaje: 'Esta petición debe enviarse como JSON.' });
      }
    }
    await next();
  });
}

/** El candado por defecto (JSON) que monta index.ts para toda la API. */
export const csrf = contraCsrf();
