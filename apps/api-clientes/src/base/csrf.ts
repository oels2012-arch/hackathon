/**
 * Candado CSRF. La cookie de sesión es SameSite=None (las apps viven en subdominios workers.dev distintos),
 * así que toda petición que CAMBIA datos (POST/PUT/PATCH/DELETE) debe:
 *   1. traer `Origin` de la lista cerrada (ORIGENES, o localhost con DEMO=1 / API local), y
 *   2. traer `Content-Type: application/json` (un formulario o text/plain de otro sitio no pasa).
 * Si no → 403 PROHIBIDO con la forma única. GET/HEAD/OPTIONS no cambian datos y no se revisan.
 * Subir archivos (multipart) usará `contraCsrf({ tipos: ['multipart/form-data'] })` en su ruta.
 *
 * EXCEPCIONES (T-033): webhooks que llaman servicios externos (sin Origin, sin cookie). Su candado es la firma:
 *   - POST /stripe/webhook → `Stripe-Signature` con STRIPE_WEBHOOK_SECRET (plan/firma.ts; index.ts además lo monta
 *     antes de CORS/CSRF, así que esta excepción es solo un respaldo).
 *   - POST /meta/webhook   → `X-Hub-Signature-256` con META_APP_SECRET (conexiones/meta.ts, T-034).
 * Solo esas rutas EXACTAS y solo POST. Agregar otra aquí exige que su ruta verifique una firma antes de leer nada.
 * (Aparte, src/index.ts salta este candado para /ia/v1* con `exentoDeCsrf` de src/ia: su candado es la llave Bearer.)
 */
import { createMiddleware } from 'hono/factory';
import { origenPermitido } from './cors';
import { FalloApi } from './errores';
import type { Entorno } from './tipos';

const CAMBIAN_DATOS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const RUTA_STRIPE_WEBHOOK = '/stripe/webhook';
export const RUTA_META_WEBHOOK = '/meta/webhook';
/** POST sin CSRF: solo webhooks firmados (ver arriba). */
export const WEBHOOKS_FIRMADOS: ReadonlySet<string> = new Set([RUTA_STRIPE_WEBHOOK, RUTA_META_WEBHOOK]);

export function contraCsrf(opciones: { tipos?: string[] } = {}) {
  const tipos = opciones.tipos ?? ['application/json'];
  return createMiddleware<Entorno>(async (c, next) => {
    const webhookFirmado = c.req.method === 'POST' && WEBHOOKS_FIRMADOS.has(c.req.path);
    if (CAMBIAN_DATOS.has(c.req.method) && !webhookFirmado) {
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
