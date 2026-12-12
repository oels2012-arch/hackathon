/**
 * Llamadas del paywall a api-clientes (T-032). Siempre con la cookie de sesión del dueño.
 * El navegador SOLO dice qué compra; el precio lo pone el servidor.
 */
export type Plan = 'gratis' | 'pro' | 'pro_recepcionista';
export type Compra = Exclude<Plan, 'gratis'>;

/** En la nube: /api del mismo dominio (el Worker del panel lo pasa a api-clientes, T-016). En la Mac: la API local. */
const API_LOCAL = typeof location !== 'undefined' && location.hostname === 'localhost' ? 'http://localhost:8787' : '/api';
export const API = ((import.meta.env.VITE_API as string | undefined) ?? API_LOCAL).replace(/\/$/, '');
/** Llave PUBLICABLE de prueba (pk_test_…). No es secreta, pero vive en .env, no en el código. */
export const LLAVE_PUBLICA = import.meta.env.VITE_STRIPE_PK as string | undefined;

async function pedir<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { credentials: 'include', ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
  if (!r.ok) throw new Error(`api ${r.status}`);
  return (await r.json()) as T;
}

export interface Creditos { incluidos: number; extra: number; usados: number; restantes: number; pausado: boolean }
export interface EstadoPlan {
  plan: Plan;
  desde: string | null;
  /** Créditos de IA del mes con tope (null en Gratis). */
  creditos: Creditos | null;
  mensajes: { incluidos: number; usados: number } | null;
}

export const miPlan = () => pedir<EstadoPlan>('/plan');

/** +100 créditos; $119 se suma a la siguiente factura. `clave` = una por oferta (dos clics = una compra). */
export const comprarCreditos = (clave: string) =>
  pedir<EstadoPlan>('/plan/creditos-extra', { method: 'POST', body: JSON.stringify({ clave }) });

export const crearPago = (compra: Compra) =>
  pedir<{ sesion_id: string; client_secret: string }>('/plan/pago', { method: 'POST', body: JSON.stringify({ compra }) });

export const confirmarPago = (sesionId: string) =>
  pedir<{ confirmado: boolean; plan: Plan }>(`/plan/pago/${encodeURIComponent(sesionId)}`);
