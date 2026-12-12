/**
 * Catálogo de planes (T-032 → planes finales T-037, PRODUCT.md "Cómo gana dinero"). ÚNICA fuente de precios:
 * el navegador solo dice QUÉ compra, nunca cuánto. Centavos de MXN, cobro mensual, IVA INCLUIDO.
 *   Gratis $0 · Prueba Pro 14 días (con tarjeta) · Pro $349 (180 créditos) · Negocio $899 (todo Pro + chatbot
 *   WhatsApp/Instagram 1,500 mensajes + 350 créditos). "Recepcionista" ya NO es un extra: es parte de Negocio.
 * OJO: los topes de créditos también viven en la base (0803, plan_gastar_creditos). Si cambian aquí, cambian allá.
 */
import { z } from 'zod';

export const MONEDA = 'mxn' as const;

export const PLANES = ['gratis', 'pro', 'negocio'] as const;
export type Plan = (typeof PLANES)[number];
export type PlanPaga = Exclude<Plan, 'gratis'>;

/** Lo que se puede comprar desde el paywall. `prueba_pro` = Pro con 14 días de prueba (cobra al día 15). */
export const CompraEsquema = z.enum(['prueba_pro', 'pro', 'negocio']);
export type Compra = z.infer<typeof CompraEsquema>;

interface Linea { nombre: string; centavos: number }

const PRO: Linea = { nombre: '¡YAKéDO! Pro', centavos: 34_900 };
const NEGOCIO: Linea = { nombre: '¡YAKéDO! Negocio', centavos: 89_900 };

/** Lo que se cobra cada mes por plan (una sola línea por plan). */
export const LINEAS: Record<PlanPaga, Linea[]> = {
  pro: [PRO],
  negocio: [NEGOCIO],
};

/** Plan que se cobra en cada compra. La prueba es de Pro. */
export const PLAN_DE_COMPRA: Record<Compra, PlanPaga> = { prueba_pro: 'pro', pro: 'pro', negocio: 'negocio' };

/** Días de la prueba de Pro (Stripe: `subscription_data[trial_period_days]`). Una por negocio. */
export const DIAS_PRUEBA = 14;

/** Total mensual que el servidor espera cobrar por cada plan. */
export function totalEsperado(plan: PlanPaga): number {
  return LINEAS[plan].reduce((s, l) => s + l.centavos, 0);
}

/**
 * El plan sale de lo que Stripe COBRÓ (moneda + total de la sesión), con esta lista cerrada. Nunca de `metadata`:
 * los precios se crean en línea (`price_data`) desde LINEAS, así que el total identifica el precio. null = no cuadra.
 * Un total de 0 NUNCA da plan aquí: la prueba se reconoce aparte, por la suscripción en `trialing` (activar.ts).
 */
export function planPorCobro(moneda: string | null, total: number | null): PlanPaga | null {
  if (moneda !== MONEDA || total === null || total <= 0) return null;
  return (Object.keys(LINEAS) as PlanPaga[]).find((p) => totalEsperado(p) === total) ?? null;
}

/** Créditos de IA incluidos al mes por plan. Gratis no usa IA de paga. 1 crédito = costo máximo $0.10 MXN. */
export const CREDITOS_POR_PLAN: Record<PlanPaga, number> = { pro: 180, negocio: 350 };
/** Mensajes al mes del chatbot de WhatsApp/Instagram (solo Negocio). */
export const MENSAJES_POR_PLAN: Record<PlanPaga, number | null> = { pro: null, negocio: 1_500 };

/** Costo máximo de un crédito, en centavos de MXN. */
export const CENTAVOS_POR_CREDITO = 10;
/** Tope de gasto de IA + voz durante la prueba: $40 MXN. */
export const TOPE_PRUEBA_CENTAVOS = 4_000;
/**
 * Créditos durante la prueba = min($40 / $0.10 = 400, créditos del plan).
 * Por qué el mínimo: la prueba es "todo Pro", y Pro trae 180 créditos; regalar 400 en la prueba sería dar MÁS que
 * el plan pagado. Así el tope de $40 nunca se alcanza por IA (180 × $0.10 = $18). La voz gratis (Whisper) corre
 * dentro de la cuota diaria gratis de Cloudflare (tope global de voz/), así que tampoco suma al gasto.
 * En la prueba no se pueden comprar paquetes extra (subirían el gasto sobre el tope).
 */
export function creditosEnPrueba(plan: PlanPaga = 'pro'): number {
  return Math.min(Math.floor(TOPE_PRUEBA_CENTAVOS / CENTAVOS_POR_CREDITO), CREDITOS_POR_PLAN[plan]);
}

/** Paquete extra al llegar al tope: se SUMA a la siguiente factura (no es un cobro aparte). */
export const PAQUETE_EXTRA = { creditos: 100, centavos: 11_900, nombre: '100 créditos extra de IA' } as const;
