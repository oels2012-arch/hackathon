/**
 * Puerto hacia Stripe. Implementación con `fetch` a la API REST (sin SDK: el Worker queda ligero).
 * Embedded Checkout (`ui_mode=embedded_page`) con `redirect_on_completion=never`: el pago termina dentro de nuestra pantalla.
 */
import { FalloApi } from '../base';
import { LINEAS, MONEDA, type Compra } from './precios';
// Precios con IVA INCLUIDO (`tax_behavior=inclusive`): el monto que ve el dueño es el que paga.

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

export interface Pasarela {
  crearSesion(p: { negocioId: string; compra: Compra }): Promise<{ id: string; client_secret: string }>;
  leerSesion(id: string): Promise<SesionStripe>;
  /** Suma un cargo a la SIGUIENTE factura de la suscripción (no cobra aparte). `clave` evita cargos dobles. */
  sumarASiguienteFactura(p: { cliente: string; suscripcion: string; centavos: number; descripcion: string; clave: string }): Promise<{ id: string }>;
}

const API = 'https://api.stripe.com/v1';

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
      });
      LINEAS[compra].forEach((l, i) => {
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
      if (!/^cs_[A-Za-z0-9_]+$/.test(id)) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese pago no existe.' });
      return (await pedir(`/checkout/sessions/${id}`)) as unknown as SesionStripe;
    },
    async sumarASiguienteFactura({ cliente, suscripcion, centavos, descripcion, clave }) {
      const p = new URLSearchParams({
        customer: cliente, subscription: suscripcion, amount: String(centavos), currency: MONEDA,
        description: descripcion, tax_behavior: 'inclusive',
      });
      const r = await pedir('/invoiceitems', { method: 'POST', body: p.toString(), headers: { 'Idempotency-Key': clave } });
      return { id: String(r.id) };
    },
  };
}
