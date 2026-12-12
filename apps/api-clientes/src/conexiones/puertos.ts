/**
 * Puertos de T-034. `AlmacenConexiones`: la tabla `conexion` de la base (migración 0801, `almacenNeon`) cuando hay base;
 * memoria solo en pruebas o sin DATABASE_URL. `ClienteComposio` habla con la API REST v3.1 de Composio.
 * Nunca guardamos tokens de Meta: viven en Composio. Aquí solo el id de la cuenta conectada.
 */
import type { Context } from 'hono';
import { FalloApi, porNegocio, type Entorno } from '../base';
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

/**
 * La tabla `conexion` (0801). Siempre con la sesión del dueño (porNegocio fija app.negocio_id; RLS falla cerrado).
 * El negocio pedido debe ser el de la sesión: si no, 403 antes de tocar la base.
 * Upsert por (negocio_id, app); sin DELETE (app_clientes no lo tiene).
 */
export function almacenNeon(c: Context<Entorno>): AlmacenConexiones {
  const mio = (negocioId: string) => {
    if (!negocioId || c.get('negocioId') !== negocioId) throw new FalloApi('PROHIBIDO');
  };
  return {
    async leer(negocioId) {
      mio(negocioId);
      const [filas] = await porNegocio(c, (sql) => [sql`select app, estado, cuenta_id, desde from conexion`]);
      return (filas ?? []).map((f) => ({
        app: f.app as App,
        estado: f.estado as RegistroConexion['estado'],
        cuentaId: (f.cuenta_id as string | null) ?? null,
        desde: new Date(f.desde as string).toISOString(),
      }));
    },
    async guardar(negocioId, r) {
      mio(negocioId);
      await porNegocio(c, (sql) => [sql`
        insert into conexion (negocio_id, app, estado, cuenta_id, desde, actualizado)
        values (${negocioId}::uuid, ${r.app}, ${r.estado}, ${r.cuentaId}, ${r.desde}::timestamptz, now())
        on conflict (negocio_id, app) do update
          set estado = excluded.estado, cuenta_id = excluded.cuenta_id, desde = excluded.desde, actualizado = now()`]);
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
