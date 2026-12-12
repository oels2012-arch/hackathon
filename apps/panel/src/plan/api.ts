/**
 * Llamadas del paywall a api-clientes (T-032). Siempre con la cookie de sesión del dueño.
 * El navegador SOLO dice qué compra; el precio lo pone el servidor.
 */
export type Plan = 'gratis' | 'pro' | 'negocio';
export type PlanPaga = Exclude<Plan, 'gratis'>;
/** Lo que se compra (igual que api-clientes, plan/precios.ts). `prueba_pro` = Pro con 14 días de prueba (una por negocio). */
export type Compra = 'prueba_pro' | 'pro' | 'negocio';
/** Plan que da cada compra. La prueba es de Pro. */
export const PLAN_DE_COMPRA: Record<Compra, PlanPaga> = { prueba_pro: 'pro', pro: 'pro', negocio: 'negocio' };

import { API, LLAVE_STRIPE } from '../config';

export { API };
/** Llave PUBLICABLE de prueba (pk_test_…). No es secreta, pero vive en .env, no en el código. */
export const LLAVE_PUBLICA = LLAVE_STRIPE;

/** Error de la API con su código HTTP (409 en /plan/pago = ya usó la prueba o ya paga). */
export class ErrorApi extends Error {
  readonly estado: number;
  constructor(estado: number) { super(`api ${estado}`); this.estado = estado; }
}

async function pedir<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { credentials: 'include', ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
  if (!r.ok) throw new ErrorApi(r.status);
  return (await r.json()) as T;
}

export interface Creditos { incluidos: number; extra: number; usados: number; restantes: number; pausado: boolean }
export interface EstadoPlan {
  plan: Plan;
  /** 'prueba' = 14 días de Pro sin cobrar aún; 'activa' = ya paga. null en Gratis. */
  estado: 'activa' | 'prueba' | null;
  desde: string | null;
  /** Fin de la prueba (ISO). null si no está en prueba. */
  pruebaHasta: string | null;
  /** ¿Puede empezar su prueba de 14 días? (una por negocio, y solo desde Gratis). */
  pruebaDisponible: boolean;
  /** Créditos de IA del mes con tope (null en Gratis). */
  creditos: Creditos | null;
  mensajes: { incluidos: number; usados: number } | null;
}

export const miPlan = () => pedir<EstadoPlan>('/plan');

/** +100 créditos; $119 se suma a la siguiente factura. `clave` = una por oferta (dos clics = una compra). */
export const comprarCreditos = (clave: string) =>
  pedir<EstadoPlan>('/plan/creditos-extra', { method: 'POST', body: JSON.stringify({ clave }) });

/** 409 = ya usó su prueba de 14 días, o ya tiene un plan de paga. */
export const crearPago = (compra: Compra) =>
  pedir<{ sesion_id: string; client_secret: string }>('/plan/pago', { method: 'POST', body: JSON.stringify({ compra }) });

export const confirmarPago = (sesionId: string) =>
  pedir<{ confirmado: boolean; plan: Plan }>(`/plan/pago/${encodeURIComponent(sesionId)}`);
