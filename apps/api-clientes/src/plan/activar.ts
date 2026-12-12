/**
 * La ÚNICA regla para volver Pro a un negocio (R10). La usan el webhook y la confirmación en pantalla.
 * Activa solo si: sesión completa + pagada + suscripción + modo prueba + compra válida + monto y moneda
 * exactamente los que el servidor cobra. Cualquier otra cosa: no activa y dice por qué (para el log).
 */
import type { AlmacenPlan } from './almacen';
import type { SesionStripe } from './pasarela';
import { CompraEsquema, MONEDA, totalEsperado } from './precios';

export type Resultado =
  | { activado: true; repetido: boolean; negocioId: string }
  | { activado: false; motivo: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function activarSiPagado(almacen: AlmacenPlan, s: SesionStripe, eventoId: string | null): Promise<Resultado> {
  if (s.livemode) return { activado: false, motivo: 'pago real (solo modo prueba)' };
  if (s.mode !== 'subscription') return { activado: false, motivo: 'no es suscripción' };
  if (s.status !== 'complete' || s.payment_status !== 'paid') return { activado: false, motivo: 'pago sin confirmar' };
  const negocioId = s.metadata?.negocio_id ?? '';
  if (!UUID.test(negocioId)) return { activado: false, motivo: 'sin negocio' };
  const compra = CompraEsquema.safeParse(s.metadata?.compra);
  if (!compra.success) return { activado: false, motivo: 'compra desconocida' };
  if (s.currency !== MONEDA || s.amount_total !== totalEsperado(compra.data)) return { activado: false, motivo: 'monto distinto al del servidor' };
  const r = await almacen.activar({
    negocioId, plan: compra.data, sesionPago: s.id, eventoId, cliente: s.customer, suscripcion: s.subscription,
  });
  return { activado: true, repetido: r === 'repetido', negocioId };
}
