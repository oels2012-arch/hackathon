/**
 * Catálogo de planes (T-032). ÚNICA fuente de precios: el navegador solo dice QUÉ compra, nunca cuánto.
 * Montos en centavos de MXN, cobro mensual, IVA INCLUIDO (el precio absorbe IVA y comisión de Stripe).
 * Recepcionista se suma a Pro.
 */
import { z } from 'zod';

export const MONEDA = 'mxn' as const;

export const PLANES = ['gratis', 'pro', 'pro_recepcionista'] as const;
export type Plan = (typeof PLANES)[number];

/** Lo que se puede comprar desde el paywall. */
export const CompraEsquema = z.enum(['pro', 'pro_recepcionista']);
export type Compra = z.infer<typeof CompraEsquema>;

interface Linea { nombre: string; centavos: number }

const PRO: Linea = { nombre: '¡YAKéDO! Pro', centavos: 29_900 };
const RECEPCIONISTA: Linea = { nombre: '¡YAKéDO! Recepcionista', centavos: 39_900 };

export const LINEAS: Record<Compra, Linea[]> = {
  pro: [PRO],
  pro_recepcionista: [PRO, RECEPCIONISTA],
};

/** Total mensual que el servidor espera cobrar por cada compra. */
export function totalEsperado(compra: Compra): number {
  return LINEAS[compra].reduce((s, l) => s + l.centavos, 0);
}

/**
 * El plan sale de lo que Stripe COBRÓ (moneda + total de la sesión), con esta lista cerrada. Nunca de `metadata`:
 * los precios se crean en línea (`price_data`) desde LINEAS, así que el total identifica el precio. null = no cuadra.
 */
export function compraPorCobro(moneda: string | null, total: number | null): Compra | null {
  if (moneda !== MONEDA || total === null) return null;
  return CompraEsquema.options.find((c) => totalEsperado(c) === total) ?? null;
}

/** Créditos de IA incluidos al mes (Pro y Pro + Recepcionista). Gratis no usa IA de paga. */
export const CREDITOS_INCLUIDOS = 180;
/** Mensajes al mes que contesta la Recepcionista. */
export const MENSAJES_INCLUIDOS = 1_000;
/** Paquete extra al llegar al tope: se SUMA a la siguiente factura (no es un cobro aparte). */
export const PAQUETE_EXTRA = { creditos: 100, centavos: 11_900, nombre: '100 créditos extra de IA' } as const;
