/**
 * Cajón `plan/` — T-032, paywall con Stripe (MODO PRUEBA).
 * - `plan` (con sesión del dueño; pasa por CORS + candado CSRF de index.ts):
 *     GET  /plan              → ¿qué plan tengo?
 *     POST /plan/pago         → { compra } → client_secret de Embedded Checkout (el precio lo pone el servidor)
 *     GET  /plan/pago/:sesion → confirma con Stripe y activa (por si el webhook tarda)
 * - `stripeWebhook` (SIN sesión, SIN CSRF: Stripe no manda Origin; su candado es la firma):
 *     POST /stripe/webhook
 * Secretos: STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET (wrangler secret put). Nunca en código.
 */
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { FalloApi, registrarEn, requiereSesion, validarCuerpo, type Entorno } from '../base';
import { activarSiPagado } from './activar';
import { almacenMemoria, type AlmacenPlan } from './almacen';
import { firmaValida } from './firma';
import { pasarelaStripe, type Pasarela, type SesionStripe } from './pasarela';
import { CompraEsquema } from './precios';

export interface DepsPlan {
  almacen?: (c: Context<Entorno>) => AlmacenPlan;
  pasarela?: (c: Context<Entorno>) => Pasarela;
  ahoraS?: () => number;
}

// Mientras no exista la tabla (T-033): memoria. Con la tabla: `(c) => almacenNeon(c)`.
const memoriaCompartida = almacenMemoria();
const almacenPorDefecto = (): AlmacenPlan => memoriaCompartida;

const PagoEntradaEsquema = z.object({ compra: CompraEsquema }).strict();

export function crearPlan(deps: DepsPlan = {}) {
  const almacen = deps.almacen ?? almacenPorDefecto;
  const pasarela = deps.pasarela ?? ((c: Context<Entorno>) => pasarelaStripe(c.env.STRIPE_SECRET_KEY));
  const ahoraS = deps.ahoraS ?? (() => Math.floor(Date.now() / 1000));

  const plan = new Hono<Entorno>();
  plan.use('/plan', requiereSesion);
  plan.use('/plan/*', requiereSesion);

  plan.get('/plan', async (c) => c.json(await almacen(c).leer(c.get('negocioId'))));

  plan.post('/plan/pago', async (c) => {
    const { compra } = await validarCuerpo(c, PagoEntradaEsquema);
    const s = await pasarela(c).crearSesion({ negocioId: c.get('negocioId'), compra });
    registrarEn(c, 'info', 'plan.pago_creado', { sesion: s.id, compra });
    return c.json({ sesion_id: s.id, client_secret: s.client_secret }, 201);
  });

  plan.get('/plan/pago/:sesion', async (c) => {
    const negocioId = c.get('negocioId');
    const s = await pasarela(c).leerSesion(c.req.param('sesion'));
    // Solo el negocio que pagó puede confirmar su pago.
    if (s.metadata?.negocio_id !== negocioId) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese pago no existe.' });
    const r = await activarSiPagado(almacen(c), s, null);
    if (!r.activado) registrarEn(c, 'aviso', 'plan.no_activado', { sesion: s.id, motivo: r.motivo });
    return c.json({ confirmado: r.activado, ...(await almacen(c).leer(negocioId)) });
  });

  const stripeWebhook = new Hono<Entorno>();
  stripeWebhook.post('/stripe/webhook', async (c) => {
    const cuerpo = await c.req.text(); // crudo: la firma es sobre los bytes exactos
    const secreto = c.env.STRIPE_WEBHOOK_SECRET ?? '';
    if (!(await firmaValida(cuerpo, c.req.header('stripe-signature'), secreto, ahoraS()))) {
      registrarEn(c, 'aviso', 'stripe.firma_invalida');
      throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Firma inválida.' });
    }
    let evento: { id: string; type: string; livemode?: boolean; data: { object: Record<string, unknown> } };
    try {
      evento = JSON.parse(cuerpo);
    } catch {
      throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Aviso ilegible.' });
    }
    if (evento.livemode) {
      registrarEn(c, 'aviso', 'stripe.evento_real_ignorado', { evento: evento.id });
      return c.json({ recibido: true });
    }
    switch (evento.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const r = await activarSiPagado(almacen(c), evento.data.object as unknown as SesionStripe, evento.id);
        registrarEn(c, 'info', 'stripe.checkout', { evento: evento.id, ...(r.activado ? { repetido: r.repetido } : { motivo: r.motivo }) });
        break;
      }
      case 'customer.subscription.deleted': {
        const suscripcion = String(evento.data.object.id ?? '');
        if (suscripcion) {
          const r = await almacen(c).bajarAGratis({ eventoId: evento.id, suscripcion });
          registrarEn(c, 'info', 'stripe.suscripcion_cancelada', { evento: evento.id, resultado: r });
        }
        break;
      }
      default:
        break; // otros avisos: se reciben y se ignoran
    }
    return c.json({ recibido: true });
  });

  return { plan, stripeWebhook };
}

export const { plan, stripeWebhook } = crearPlan();
