/**
 * Puerto hacia Stripe. Implementación con `fetch` a la API REST (sin SDK: el Worker queda ligero).
 * Embedded Checkout (`ui_mode=embedded_page`) con `redirect_on_completion=never`: el pago termina dentro de nuestra pantalla.
 */
import { FalloApi } from '../base';
import { DIAS_PRUEBA, LINEAS, MONEDA, PLAN_DE_COMPRA, type Compra } from './precios';
// Precios con IVA INCLUIDO (`tax_behavior=inclusive`): el monto que ve el dueño es el que paga.

/** Id de sesión de Checkout de Stripe (cs_…, cs_test_…, cs_live_…). Se valida ANTES de armar la URL de Stripe. */
export const ID_SESION_STRIPE = /^cs_(test_|live_)?[A-Za-z0-9]+$/;

/** Lo que usamos de una Checkout Session de Stripe. */
export interface SesionStripe {
  id: string;
  status: 'open' | 'complete' | 'expired' | null;
  payment_status: 'paid' | 'unpaid' | 'no_payment_required';
  amount_total: number | null;
  currency: string | null;
  livemode: boolean;
  mode: string;
  metadata: Record<string, string> | null;
  /** El negocio que pagó: lo pone el servidor al crear la sesión (`client_reference_id = negocio_id`). */
  client_reference_id?: string | null;
  customer: string | null;
  subscription: string | null;
  client_secret?: string | null;
}

/** Lo que usamos de una Subscription de Stripe (para reconocer una prueba legítima). */
export interface SuscripcionStripe {
  id: string;
  status: string;
  livemode: boolean;
  customer: string | null;
  metadata: Record<string, string> | null;
  trial_start: number | null;
  trial_end: number | null;
  items: { data: { quantity?: number | null; price: { unit_amount: number | null; currency: string; recurring: { interval: string; interval_count?: number } | null } }[] };
}

export interface Pasarela {
  crearSesion(p: { negocioId: string; compra: Compra }): Promise<{ id: string; client_secret: string }>;
  leerSesion(id: string): Promise<SesionStripe>;
  /** Lee la suscripción DESDE Stripe (con nuestra llave): es la fuente para reconocer una prueba de 14 días. */
  leerSuscripcion(id: string): Promise<SuscripcionStripe>;
  /** Suma un cargo a la SIGUIENTE factura de la suscripción (no cobra aparte). `clave` evita cargos dobles. */
  sumarASiguienteFactura(p: { cliente: string; suscripcion: string; centavos: number; descripcion: string; clave: string }): Promise<{ id: string }>;
  /**
   * Cancela YA una suscripción en Stripe (sobrante o sin cobro). Idempotente: si ya estaba cancelada (o expiró sin
   * activarse) no truena y dice 'ya_estaba'.
   */
  cancelarSuscripcion(id: string): Promise<'cancelada' | 'ya_estaba'>;
  /**
   * Devuelve (refund) el cobro de la última factura PAGADA de la suscripción (alta o ciclo, monto > 0). Para una
   * suscripción SOBRANTE (dos pestañas): que no se quede con un cobro sin plan. Una prueba no tiene factura pagada →
   * 'sin_cobro'. Idempotente (llave por factura): un reintento no devuelve dos veces.
   */
  reembolsarUltimoCobro(suscripcion: string): Promise<{ resultado: 'reembolsado' | 'sin_cobro'; factura?: string }>;
  /** Expira en Stripe las sesiones de pago ABIERTAS de ese negocio (antes de abrir otra: nunca dos Checkouts vivos). */
  expirarSesionesAbiertas(negocioId: string): Promise<string[]>;
}

/** Facturas que cobran el plan (no la final de una cancelación ni un ajuste). */
const RAZONES_DE_COBRO = new Set(['subscription_create', 'subscription_cycle']);

/** Estados de Stripe en los que una suscripción ya no cobra: cancelarla no hace falta. */
export const ESTADOS_TERMINADOS = new Set(['canceled', 'incomplete_expired']);

const API = 'https://api.stripe.com/v1';

interface FacturaStripe {
  id: string; created?: number; amount_paid?: number; billing_reason?: string | null; payment_intent?: string | null;
  payments?: { data?: { status?: string; payment?: { payment_intent?: string | null } }[] };
}

export function pasarelaStripe(llave: string | undefined, f: typeof fetch = fetch): Pasarela {
  const llaveOk = (): string => {
    if (!llave) throw new FalloApi('INTERNO', { causa: 'STRIPE_SECRET_KEY falta' });
    // Solo modo prueba en el hackathon (R7): una llave real NO cobra.
    if (!llave.startsWith('sk_test_') && !llave.startsWith('rk_test_')) throw new FalloApi('PROHIBIDO', { mensaje: 'El cobro está en modo prueba.' });
    return llave;
  };
  const pedir = async (ruta: string, init: RequestInit = {}): Promise<Record<string, unknown>> => {
    const r = await f(`${API}${ruta}`, { ...init, headers: { Authorization: `Bearer ${llaveOk()}`, 'Content-Type': 'application/x-www-form-urlencoded', ...init.headers } });
    const datos = (await r.json()) as Record<string, unknown>;
    if (!r.ok) throw new FalloApi('INTERNO', { causa: new Error(`Stripe ${r.status}: ${JSON.stringify((datos as { error?: { message?: string } }).error?.message ?? '')}`) });
    return datos;
  };
  return {
    async crearSesion({ negocioId, compra }) {
      const p = new URLSearchParams({
        mode: 'subscription',
        ui_mode: 'embedded_page',
        redirect_on_completion: 'never',
        locale: 'es-419',
        client_reference_id: negocioId,
        'metadata[negocio_id]': negocioId,
        'metadata[compra]': compra,
        'subscription_data[metadata][negocio_id]': negocioId,
        'subscription_data[metadata][compra]': compra,
        // Tarjeta SIEMPRE, también en la prueba ($0 hoy): al día 15 se cobra solo. Es el valor por defecto, se fija igual.
        payment_method_collection: 'always',
      });
      if (compra === 'prueba_pro') {
        p.set('subscription_data[trial_period_days]', String(DIAS_PRUEBA));
        // Respaldo: si por algo no hubiera tarjeta al terminar la prueba, la suscripción se cancela (no sigue gratis).
        p.set('subscription_data[trial_settings][end_behavior][missing_payment_method]', 'cancel');
      }
      LINEAS[PLAN_DE_COMPRA[compra]].forEach((l, i) => {
        p.set(`line_items[${i}][quantity]`, '1');
        p.set(`line_items[${i}][price_data][currency]`, MONEDA);
        p.set(`line_items[${i}][price_data][unit_amount]`, String(l.centavos));
        p.set(`line_items[${i}][price_data][recurring][interval]`, 'month');
        p.set(`line_items[${i}][price_data][tax_behavior]`, 'inclusive');
        p.set(`line_items[${i}][price_data][product_data][name]`, l.nombre);
      });
      const s = await pedir('/checkout/sessions', { method: 'POST', body: p.toString() });
      return { id: String(s.id), client_secret: String(s.client_secret) };
    },
    async leerSesion(id) {
      if (!ID_SESION_STRIPE.test(id)) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese pago no existe.' });
      return (await pedir(`/checkout/sessions/${id}`)) as unknown as SesionStripe;
    },
    async leerSuscripcion(id) {
      if (!/^sub_[A-Za-z0-9_]+$/.test(id)) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa suscripción no existe.' });
      return (await pedir(`/subscriptions/${id}`)) as unknown as SuscripcionStripe;
    },
    async sumarASiguienteFactura({ cliente, suscripcion, centavos, descripcion, clave }) {
      const p = new URLSearchParams({
        customer: cliente, subscription: suscripcion, amount: String(centavos), currency: MONEDA,
        description: descripcion, tax_behavior: 'inclusive',
      });
      const r = await pedir('/invoiceitems', { method: 'POST', body: p.toString(), headers: { 'Idempotency-Key': clave } });
      return { id: String(r.id) };
    },
    async cancelarSuscripcion(id) {
      if (!/^sub_[A-Za-z0-9_]+$/.test(id)) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa suscripción no existe.' });
      const estado = async () => String((await pedir(`/subscriptions/${id}`)).status ?? '');
      if (ESTADOS_TERMINADOS.has(await estado())) return 'ya_estaba';
      try {
        // invoice_now: los extras pendientes (paquetes sumados a la siguiente factura) se facturan ya, no se pierden.
        // prorate=false: no se acredita tiempo no usado (la sobrante se devuelve completa con reembolsarUltimoCobro).
        await pedir(`/subscriptions/${id}?invoice_now=true&prorate=false`, { method: 'DELETE', headers: { 'Idempotency-Key': `cancelar:${id}` } });
        return 'cancelada';
      } catch (e) {
        // Carrera (otro aviso la canceló entre la lectura y el DELETE): si ya quedó cancelada, está bien.
        if (ESTADOS_TERMINADOS.has(await estado())) return 'ya_estaba';
        throw e;
      }
    },
    async reembolsarUltimoCobro(suscripcion) {
      if (!/^sub_[A-Za-z0-9_]+$/.test(suscripcion)) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa suscripción no existe.' });
      const q = new URLSearchParams({ subscription: suscripcion, status: 'paid', limit: '20', 'expand[]': 'data.payments' });
      const lista = (await pedir(`/invoices?${q}`)) as { data?: FacturaStripe[] };
      const f = (lista.data ?? [])
        .filter((x) => (x.amount_paid ?? 0) > 0 && RAZONES_DE_COBRO.has(x.billing_reason ?? ''))
        .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0];
      if (!f) return { resultado: 'sin_cobro' };
      // Versiones viejas de la API: invoice.payment_intent. Nuevas (2025+): invoice.payments[].payment.payment_intent.
      const pi = typeof f.payment_intent === 'string' ? f.payment_intent
        : f.payments?.data?.find((p) => p.status === 'paid')?.payment?.payment_intent ?? null;
      if (!pi || !/^pi_[A-Za-z0-9_]+$/.test(pi)) throw new FalloApi('INTERNO', { causa: new Error(`Factura ${f.id} pagada sin PaymentIntent`) });
      const p = new URLSearchParams({ payment_intent: pi, reason: 'duplicate', 'metadata[suscripcion]': suscripcion, 'metadata[factura]': f.id });
      try {
        await pedir('/refunds', { method: 'POST', body: p.toString(), headers: { 'Idempotency-Key': `reembolso:${f.id}` } });
      } catch (e) {
        // Ya se había devuelto (p. ej. un reintento pasadas las 24 h de la llave de idempotencia): está bien.
        const txt = `${(e as Error).message} ${((e as Error).cause as Error | undefined)?.message ?? ''}`;
        if (!/already been refunded|charge_already_refunded/i.test(txt)) throw e;
      }
      return { resultado: 'reembolsado', factura: f.id };
    },
    async expirarSesionesAbiertas(negocioId) {
      const lista = (await pedir(`/checkout/sessions?status=open&limit=100`)) as { data?: { id: string; client_reference_id?: string | null }[] };
      const mias = (lista.data ?? []).filter((x) => x.client_reference_id === negocioId && /^cs_[A-Za-z0-9_]+$/.test(x.id));
      const hechas: string[] = [];
      for (const x of mias) {
        try {
          await pedir(`/checkout/sessions/${x.id}/expire`, { method: 'POST' });
          hechas.push(x.id);
        } catch {
          // Ya expiró o se completó en ese instante: si se completó, la regla de "sobrante" la cancela y la devuelve.
        }
      }
      return hechas;
    },
  };
}
