/**
 * La ÚNICA regla para volver Pro a un negocio (R10). La usan el webhook y la confirmación en pantalla.
 * Activa solo si: sesión completa + pagada + suscripción + modo prueba + negocio en `client_reference_id`
 * (y, si viene, igual a `metadata.negocio_id`) + el plan sale del COBRO (moneda y total de una lista cerrada).
 * `metadata.compra` NO decide el plan (T-033): si dice Recepcionista pero se cobró Pro, queda Pro.
 * Cualquier otra cosa: no activa y dice por qué (para el log).
 */
import type { AlmacenPlan } from './almacen';
import type { SesionStripe } from './pasarela';
import { compraPorCobro } from './precios';

export type Resultado =
  | { activado: true; repetido: boolean; negocioId: string }
  | { activado: false; motivo: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function activarSiPagado(almacen: AlmacenPlan, s: SesionStripe, eventoId: string | null): Promise<Resultado> {
  if (s.livemode) return { activado: false, motivo: 'pago real (solo modo prueba)' };
  if (s.mode !== 'subscription') return { activado: false, motivo: 'no es suscripción' };
  if (s.status !== 'complete' || s.payment_status !== 'paid') return { activado: false, motivo: 'pago sin confirmar' };
  const negocioId = s.client_reference_id ?? '';
  if (!UUID.test(negocioId)) return { activado: false, motivo: 'sin negocio' };
  if (s.metadata?.negocio_id !== undefined && s.metadata.negocio_id !== negocioId) return { activado: false, motivo: 'negocio no cuadra' };
  const compra = compraPorCobro(s.currency, s.amount_total);
  if (!compra) return { activado: false, motivo: 'monto distinto al del servidor' };
  const r = await almacen.activar({
    negocioId, plan: compra, sesionPago: s.id, eventoId, cliente: s.customer, suscripcion: s.subscription,
  });
  if (r === 'cancelada') return { activado: false, motivo: 'la suscripción ya se canceló' };
  return { activado: true, repetido: r === 'repetido', negocioId };
}
