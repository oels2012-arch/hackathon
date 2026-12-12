/**
 * Pago de demostración (decisión de Eddy, 11 dic: Stripe se queda para después).
 * Sin llave de Stripe en el panel, el paywall SIMULA el cobro: no llama a /plan/pago ni a /plan/creditos-extra,
 * no pide datos y no cobra nada. Con llave, todo va por Stripe como siempre.
 */
import { comprarCreditos, type Compra, type EstadoPlan, type Plan } from './api';
import { PAQUETE } from './planes';

export type ModoPago = 'stripe' | 'demo';

/** ¿Stripe de verdad o demostración? Solo depende de si el panel trae la llave publicable. */
export const modoPago = (llave: string | undefined): ModoPago => (llave ? 'stripe' : 'demo');

/** "Procesando…" que dura el pago de demostración. */
export const ESPERA_DEMO_MS = 1200;

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Lo que se ve en el resumen del pago de demostración (precios de PRODUCT.md, planes finales). */
export const RESUMEN_DEMO: Record<Compra, { plan: string; precio: string; prueba?: string }> = {
  pro: { plan: 'Pro', precio: '$349 al mes', prueba: '14 días de prueba' },
  pro_recepcionista: { plan: 'Negocio', precio: '$899 al mes' },
};

/** Simula el cobro: espera y regresa el plan comprado, igual que cuando Stripe confirma. Sin red. */
export async function pagarDemo(compra: Compra, pausa: (ms: number) => Promise<void> = esperar): Promise<Plan> {
  await pausa(ESPERA_DEMO_MS);
  return compra;
}

/** El estado del plan con el paquete extra ya sumado (lo de IA deja de estar en pausa). */
export function sumarPaquete(estado: EstadoPlan, creditos: number = PAQUETE.creditos): EstadoPlan {
  const c = estado.creditos;
  if (!c) return estado;
  const extra = c.extra + creditos;
  const restantes = Math.max(0, c.incluidos + extra - c.usados);
  return { ...estado, creditos: { ...c, extra, restantes, pausado: restantes <= 0 } };
}

/** Créditos extra: con llave, al servidor (que cobra en Stripe); sin llave, se suman de demostración. */
export async function comprarCreditosSegun(
  llave: string | undefined,
  clave: string,
  estado: EstadoPlan,
  pausa: (ms: number) => Promise<void> = esperar,
): Promise<EstadoPlan> {
  if (modoPago(llave) === 'stripe') return comprarCreditos(clave);
  await pausa(ESPERA_DEMO_MS);
  return sumarPaquete(estado);
}
