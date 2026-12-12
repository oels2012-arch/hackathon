/**
 * La ÚNICA regla para subir de plan a un negocio (R10). La usan el webhook y la confirmación en pantalla.
 * Comunes: sesión completa + suscripción + modo prueba + negocio en `client_reference_id` (y, si viene, igual a
 * `metadata.negocio_id`). Luego, dos caminos y solo dos:
 *  1. PAGO: `payment_status = paid` y el plan sale del COBRO (moneda y total > 0 de una lista cerrada) → estado 'activa'.
 *  2. PRUEBA (total 0): NO se confía en el total ni en metadata. Se lee la suscripción DESDE Stripe con nuestra llave
 *     y debe estar en `trialing`, ser del mismo cliente y negocio, cobrar exactamente el precio de Pro (una línea,
 *     MXN, mensual) y durar como mucho 14 días. Además la base deja UNA prueba por negocio. → estado 'prueba'.
 * `metadata.compra` NO decide el plan (T-033). Cualquier otra cosa: no activa y dice por qué (para el log).
 */
import type { AlmacenPlan } from './almacen';
import type { Pasarela, SesionStripe, SuscripcionStripe } from './pasarela';
import { DIAS_PRUEBA, MONEDA, planPorCobro, totalEsperado } from './precios';

export type Resultado =
  | { activado: true; repetido: boolean; negocioId: string; prueba: boolean }
  | { activado: false; motivo: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Margen para el reloj de Stripe al medir la prueba (trial_end - trial_start). */
const HOLGURA_S = 60 * 60;

/** ¿Es una prueba de Pro legítima? Devuelve la fecha de fin o el motivo por el que no. */
export function pruebaLegitima(sub: SuscripcionStripe, s: SesionStripe, negocioId: string): { hasta: Date } | { motivo: string } {
  if (sub.id !== s.subscription) return { motivo: 'suscripción no cuadra' };
  if (sub.livemode) return { motivo: 'pago real (solo modo prueba)' };
  if (sub.status !== 'trialing') return { motivo: 'la suscripción no está en prueba' };
  if (!s.customer || sub.customer !== s.customer) return { motivo: 'cliente no cuadra' };
  if (sub.metadata?.negocio_id !== negocioId) return { motivo: 'negocio no cuadra' };
  const items = sub.items?.data ?? [];
  const linea = items[0];
  if (items.length !== 1 || !linea || (linea.quantity ?? 1) !== 1) return { motivo: 'la prueba no es de Pro' };
  const precio = linea.price;
  if (precio.currency !== MONEDA || precio.unit_amount !== totalEsperado('pro') || precio.recurring?.interval !== 'month'
      || (precio.recurring.interval_count ?? 1) !== 1) return { motivo: 'la prueba no es de Pro' };
  const { trial_start: ini, trial_end: fin } = sub;
  if (typeof ini !== 'number' || typeof fin !== 'number' || fin <= ini || fin - ini > DIAS_PRUEBA * 86_400 + HOLGURA_S) {
    return { motivo: 'la prueba no dura 14 días' };
  }
  return { hasta: new Date(fin * 1000) };
}

export async function activarSiPagado(almacen: AlmacenPlan, pasarela: Pasarela, s: SesionStripe, eventoId: string | null): Promise<Resultado> {
  if (s.livemode) return { activado: false, motivo: 'pago real (solo modo prueba)' };
  if (s.mode !== 'subscription') return { activado: false, motivo: 'no es suscripción' };
  if (s.status !== 'complete') return { activado: false, motivo: 'pago sin confirmar' };
  const negocioId = s.client_reference_id ?? '';
  if (!UUID.test(negocioId)) return { activado: false, motivo: 'sin negocio' };
  if (s.metadata?.negocio_id !== undefined && s.metadata.negocio_id !== negocioId) return { activado: false, motivo: 'negocio no cuadra' };

  if (s.amount_total === 0 && s.currency === MONEDA) {
    // Camino PRUEBA. Con prueba, Stripe marca la sesión `paid` (la factura de $0 se procesó) o `no_payment_required`.
    if (s.payment_status !== 'paid' && s.payment_status !== 'no_payment_required') return { activado: false, motivo: 'pago sin confirmar' };
    if (!s.subscription || !s.customer) return { activado: false, motivo: 'sin suscripción' };
    const v = pruebaLegitima(await pasarela.leerSuscripcion(s.subscription), s, negocioId);
    if ('motivo' in v) return { activado: false, motivo: v.motivo };
    const r = await almacen.activarPrueba({
      negocioId, sesionPago: s.id, eventoId, cliente: s.customer, suscripcion: s.subscription, hasta: v.hasta,
    });
    if (r === 'cancelada') return { activado: false, motivo: 'la suscripción ya se canceló' };
    if (r === 'prueba_usada' || r === 'ya_paga') {
      // Suscripción SOBRANTE (p. ej. dos pruebas abiertas en dos pestañas: la base activó solo una). Si se queda viva
      // en Stripe, al día 15 cobra $349 sin dar Pro → se cancela ya. Idempotente: si ya estaba cancelada, no truena.
      const c = await pasarela.cancelarSuscripcion(s.subscription);
      const motivo = r === 'prueba_usada' ? 'este negocio ya usó su prueba' : 'ya tiene un plan de paga';
      return { activado: false, motivo: `${motivo}; suscripción sobrante ${c === 'cancelada' ? 'cancelada' : 'ya estaba cancelada'} en Stripe` };
    }
    return { activado: true, repetido: r === 'repetido', negocioId, prueba: true };
  }

  if (s.payment_status !== 'paid') return { activado: false, motivo: 'pago sin confirmar' };
  const plan = planPorCobro(s.currency, s.amount_total);
  if (!plan) return { activado: false, motivo: 'monto distinto al del servidor' };
  const r = await almacen.activar({
    negocioId, plan, sesionPago: s.id, eventoId, cliente: s.customer, suscripcion: s.subscription,
  });
  // Dos pagos en dos pestañas (o de Pro a Negocio): la base decide cuál queda y aquí, en Stripe, a la que SOBRA se le
  // devuelve su último cobro pagado y se cancela (primero devolver, luego cancelar). Así no quedan dos cobrando ni un
  // cobro sin plan. Idempotente: un reintento del aviso vuelve a pedirlo sin devolver ni cancelar dos veces.
  if (r === 'cancelada' || r === 'sobrante') {
    if (!s.subscription) return { activado: false, motivo: 'la suscripción ya se canceló' };
    const d = await deshacerSobrante(pasarela, s.subscription);
    const motivo = r === 'sobrante' ? 'ya tenía un plan igual o más alto' : 'la suscripción ya se canceló';
    return { activado: false, motivo: `${motivo}; ${d}` };
  }
  if (r.startsWith('reemplazado:')) {
    const vieja = r.slice('reemplazado:'.length);
    if (/^sub_[A-Za-z0-9_]+$/.test(vieja)) await deshacerSobrante(pasarela, vieja);
    return { activado: true, repetido: false, negocioId, prueba: false };
  }
  return { activado: true, repetido: r === 'repetido', negocioId, prueba: false };
}

/** Suscripción sobrante: devuelve su último cobro pagado (una prueba no tiene) y la cancela. Texto para el log. */
async function deshacerSobrante(pasarela: Pasarela, suscripcion: string): Promise<string> {
  const d = await pasarela.reembolsarUltimoCobro(suscripcion);
  const c = await pasarela.cancelarSuscripcion(suscripcion);
  return `sobrante ${c === 'cancelada' ? 'cancelada' : 'ya estaba cancelada'} en Stripe, ${d.resultado === 'reembolsado' ? `cobro devuelto (${d.factura})` : 'sin cobro que devolver'}`;
}
