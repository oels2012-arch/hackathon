/**
 * Llamadas del paywall a api-clientes (T-032). Siempre con la cookie de sesión del dueño.
 * El navegador SOLO dice qué compra; el precio lo pone el servidor.
 */
export type Plan = 'gratis' | 'pro' | 'pro_recepcionista';
export type Compra = Exclude<Plan, 'gratis'>;

export const API = ((import.meta.env.VITE_API as string | undefined) ?? 'http://localhost:8787').replace(/\/$/, '');
/** Llave PUBLICABLE de prueba (pk_test_…). No es secreta, pero vive en .env, no en el código. */
export const LLAVE_PUBLICA = import.meta.env.VITE_STRIPE_PK as string | undefined;

async function pedir<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { credentials: 'include', ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
  if (!r.ok) throw new Error(`api ${r.status}`);
  return (await r.json()) as T;
}

export const miPlan = () => pedir<{ plan: Plan; desde: string | null }>('/plan');

export const crearPago = (compra: Compra) =>
  pedir<{ sesion_id: string; client_secret: string }>('/plan/pago', { method: 'POST', body: JSON.stringify({ compra }) });

export const confirmarPago = (sesionId: string) =>
  pedir<{ confirmado: boolean; plan: Plan }>(`/plan/pago/${encodeURIComponent(sesionId)}`);
