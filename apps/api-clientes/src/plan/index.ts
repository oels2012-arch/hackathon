/**
 * Cajón `plan/` — T-032, paywall con Stripe (MODO PRUEBA).
 * - `plan` (con sesión del dueño; pasa por CORS + candado CSRF de index.ts):
 *     GET  /plan              → ¿qué plan tengo?
 *     POST /plan/pago         → { compra } → client_secret de Embedded Checkout (el precio lo pone el servidor)
 *     GET  /plan/pago/:sesion → confirma con Stripe y activa (por si el webhook tarda)
 *     POST /plan/creditos-extra → { clave } → +100 créditos; $119 se SUMA a la siguiente factura (no cobro aparte)
 * - GET /demo/gasto (sin sesión, solo DEMO="1"): tope de gasto de la demo Pro (demo-gasto.ts, T-037).
 * - `stripeWebhook` (SIN sesión, SIN CSRF: Stripe no manda Origin; su candado es la firma):
 *     POST /stripe/webhook
 * Secretos: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET y DATABASE_URL_STRIPE (rol app_stripe: lo único que puede
 * activar/bajar/reiniciar un plan; T-033) con wrangler secret put. Nunca en código.
 */
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { FalloApi, registrarEn, requiereSesion, validarCuerpo, type Entorno } from '../base';
import { activarSiPagado } from './activar';
import { almacenMemoria, almacenNeon, type AlmacenPlan } from './almacen';
import { crearDemoGasto, type DepsDemoGasto } from './demo-gasto';
import { firmaValida } from './firma';
import { pasarelaStripe, type Pasarela, type SesionStripe } from './pasarela';
import { CompraEsquema, PAQUETE_EXTRA } from './precios';

export interface DepsPlan {
  almacen?: (c: Context<Entorno>) => AlmacenPlan;
  pasarela?: (c: Context<Entorno>) => Pasarela;
  ahoraS?: () => number;
  demoGasto?: DepsDemoGasto;
}

// Con base (DATABASE_URL en el Worker, o inyectada en local): la tabla de 0801 (T-033). Sin base: memoria.
const memoriaCompartida = almacenMemoria();
const almacenPorDefecto = (c: Context<Entorno>): AlmacenPlan => (c.get('sql') || c.env.DATABASE_URL ? almacenNeon(c) : memoriaCompartida);

/** Error permanente de datos de la base (PL422): reintentar no lo arregla. */
const esPermanente = (e: unknown) => (e as { code?: unknown } | null)?.code === 'PL422';

const PagoEntradaEsquema = z.object({ compra: CompraEsquema }).strict();
/** `clave`: la genera la pantalla una vez por oferta; dos clics = una sola compra. */
const ExtraEntradaEsquema = z.object({ clave: z.uuid() }).strict();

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
    // Ya paga: una segunda suscripción cobraría Pro dos veces. Cambiar de plan (actualizar la suscripción) aún no existe.
    if (await almacen(c).datosCobro(c.get('negocioId'))) throw new FalloApi('CONFLICTO', { mensaje: 'Ya tienes un plan de paga.' });
    const s = await pasarela(c).crearSesion({ negocioId: c.get('negocioId'), compra });
    registrarEn(c, 'info', 'plan.pago_creado', { sesion: s.id, compra });
    return c.json({ sesion_id: s.id, client_secret: s.client_secret }, 201);
  });

  plan.get('/plan/pago/:sesion', async (c) => {
    const negocioId = c.get('negocioId');
    const s = await pasarela(c).leerSesion(c.req.param('sesion'));
    // Solo el negocio que pagó puede confirmar su pago.
    if (s.client_reference_id !== negocioId) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese pago no existe.' });
    const r = await activarSiPagado(almacen(c), s, null);
    if (!r.activado) registrarEn(c, 'aviso', 'plan.no_activado', { sesion: s.id, motivo: r.motivo });
    return c.json({ confirmado: r.activado, ...(await almacen(c).leer(negocioId)) });
  });

  plan.post('/plan/creditos-extra', async (c) => {
    const negocioId = c.get('negocioId');
    const { clave } = await validarCuerpo(c, ExtraEntradaEsquema);
    const cobro = await almacen(c).datosCobro(negocioId);
    if (!cobro) throw new FalloApi('PROHIBIDO', { mensaje: 'Los créditos extra son para Pro.' });
    const llave = `extra:${negocioId}:${clave}`;
    // Primero Stripe (con llave de idempotencia: un reintento no cobra doble), luego el tope.
    await pasarela(c).sumarASiguienteFactura({ ...cobro, centavos: PAQUETE_EXTRA.centavos, descripcion: PAQUETE_EXTRA.nombre, clave: llave });
    const r = await almacen(c).agregarPaquete(negocioId, { clave: llave, creditos: PAQUETE_EXTRA.creditos });
    registrarEn(c, 'info', 'plan.paquete_extra', { resultado: r });
    return c.json(await almacen(c).leer(negocioId), r === 'agregado' ? 201 : 200);
  });

  // Demo Pro (T-037): GET /demo/gasto, sin sesión, solo con DEMO="1". Fuera de /plan/* a propósito.
  plan.route('/', crearDemoGasto(deps.demoGasto));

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
      try {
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
        case 'invoice.paid': {
          // Nuevo mes de la suscripción: créditos y mensajes vuelven a cero. (La primera factura no reinicia nada.)
          const f = evento.data.object as { billing_reason?: string; subscription?: string; parent?: { subscription_details?: { subscription?: string } } };
          const suscripcion = f.subscription ?? f.parent?.subscription_details?.subscription;
          if (f.billing_reason === 'subscription_cycle' && suscripcion) {
            const r = await almacen(c).reiniciarMes({ eventoId: evento.id, suscripcion });
            registrarEn(c, 'info', 'stripe.mes_nuevo', { evento: evento.id, resultado: r });
          }
          break;
        }
        default:
          break; // otros avisos: se reciben y se ignoran
      }
    } catch (e) {
      // Datos inválidos (PL422): 200 y al log, o Stripe reintentaría sin fin. Lo demás (negocio que no existe PL404,
      // base caída, falta DATABASE_URL_STRIPE) sale como error y Stripe reintenta.
      if (!esPermanente(e)) throw e;
      registrarEn(c, 'error', 'stripe.datos_invalidos', { evento: evento.id, tipo: evento.type });
    }
    return c.json({ recibido: true });
  });

  return { plan, stripeWebhook };
}

export const { plan, stripeWebhook } = crearPlan();
