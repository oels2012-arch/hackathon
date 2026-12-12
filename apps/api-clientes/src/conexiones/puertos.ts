/**
 * Puertos de T-034. `AlmacenConexiones` hoy es memoria (la tabla `conexion` es carril de infraestructura:
 * specs/T-034/migracion-propuesta.sql). `ClienteComposio` habla con la API REST v3.1 de Composio.
 * Nunca guardamos tokens de Meta: viven en Composio. Aquí solo el id de la cuenta conectada.
 */
import type { App } from './esquemas';

export interface RegistroConexion {
  app: App;
  estado: 'conectando' | 'conectado' | 'error';
  /** connected_account_id de Composio (ca_...). */
  cuentaId: string | null;
  desde: string;
}

export interface AlmacenConexiones {
  leer(negocioId: string): Promise<RegistroConexion[]>;
  guardar(negocioId: string, registro: RegistroConexion): Promise<void>;
}

/** Memoria separada por negocio: un negocio no puede leer la caja de otro (no hay "leer todo"). */
export function almacenEnMemoria(): AlmacenConexiones {
  const cajas = new Map<string, Map<App, RegistroConexion>>();
  return {
    async leer(negocioId) {
      return [...(cajas.get(negocioId)?.values() ?? [])].map((r) => ({ ...r }));
    },
    async guardar(negocioId, registro) {
      const caja = cajas.get(negocioId) ?? new Map<App, RegistroConexion>();
      caja.set(registro.app, { ...registro });
      cajas.set(negocioId, caja);
    },
  };
}

export type EstadoComposio = 'INITIALIZING' | 'INITIATED' | 'ACTIVE' | 'FAILED' | 'EXPIRED' | 'INACTIVE' | string;

export interface ClienteComposio {
  crearLiga(e: { userId: string; authConfigId: string; callbackUrl: string }): Promise<{ liga: string; cuentaId: string; vence: string | null }>;
  /** Estado y dueño (`user_id`) de la cuenta conectada. */
  verCuenta(cuentaId: string): Promise<{ estado: EstadoComposio; userId: string | null }>;
}

const BASE = 'https://backend.composio.dev/api/v3.1';

/** Cliente real. La llave solo va en el encabezado; nunca se registra ni se devuelve. */
export function composioPorFetch(apiKey: string, f: typeof fetch = fetch): ClienteComposio {
  const pedir = async (ruta: string, init: RequestInit = {}) => {
    const r = await f(`${BASE}${ruta}`, {
      ...init,
      headers: { 'x-api-key': apiKey, 'content-type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`Composio respondió ${r.status} en ${ruta.split('/').slice(0, 2).join('/')}`);
    return (await r.json()) as Record<string, unknown>;
  };
  return {
    async crearLiga({ userId, authConfigId, callbackUrl }) {
      const j = await pedir('/connected_accounts/link', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId, auth_config_id: authConfigId, callback_url: callbackUrl }),
      });
      return { liga: String(j.redirect_url ?? ''), cuentaId: String(j.connected_account_id ?? ''), vence: typeof j.expires_at === 'string' ? j.expires_at : null };
    },
    async verCuenta(cuentaId) {
      const j = await pedir(`/connected_accounts/${encodeURIComponent(cuentaId)}`);
      return { estado: String(j.status ?? ''), userId: typeof j.user_id === 'string' ? j.user_id : null };
    },
  };
}
