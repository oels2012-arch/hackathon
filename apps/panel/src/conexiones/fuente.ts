/**
 * De dónde saca el panel el estado de las conexiones (T-034).
 * - `api`: api-clientes (`GET /conexiones`, `POST /conexiones/:app/iniciar`) con la cookie del dueño.
 * - `ejemplo`: todo en el navegador; simula el viaje a Meta (~1.6 s) para la demo y las capturas.
 * Formas copiadas de apps/api-clientes/src/conexiones/esquemas.ts (subirlas a shared pide el sí de los dos).
 */
import { API, HAY_API } from '../config';
import { DEMO } from '../app/demo';
export const APPS = ['whatsapp', 'instagram'] as const;
export type App = (typeof APPS)[number];
export type EstadoConexion = 'sin_conectar' | 'conectando' | 'conectado' | 'error';
export interface Conexion { app: App; estado: EstadoConexion; desde: string | null; disponible: boolean }

export interface FuenteConexiones {
  estado(): Promise<Conexion[]>;
  /** Con `liga`, el panel manda al dueño a dar permiso. Sin liga (ejemplo), el estado cambia solo. */
  iniciar(app: App): Promise<{ liga: string | null }>;
}

export class ErrorConexion extends Error {}

export function fuenteApi(base: string): FuenteConexiones {
  const leer = async (r: Response) => {
    const j = (await r.json().catch(() => null)) as { error?: { mensaje?: string } } | null;
    if (!r.ok) throw new ErrorConexion(j?.error?.mensaje ?? 'No pudimos hablar con el servidor.');
    return j as unknown;
  };
  return {
    async estado() {
      const j = (await leer(await fetch(`${base}/conexiones`, { credentials: 'include' }))) as { conexiones: Conexion[] };
      return j.conexiones;
    },
    async iniciar(app) {
      const r = await fetch(`${base}/conexiones/${app}/iniciar`, {
        method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}',
      });
      const j = (await leer(r)) as { liga: string };
      if (!j.liga.startsWith('https://')) throw new ErrorConexion('La liga de permiso no es segura.');
      return { liga: j.liga };
    },
  };
}

const ESPERA_EJEMPLO_MS = 1600;

/** `inicial` sirve para la demo: p. ej. { instagram: 'error' }. `falla` = esa app siempre termina en error. */
export function fuenteEjemplo(inicial: Partial<Record<App, EstadoConexion>> = {}, falla: App[] = []): FuenteConexiones {
  const ahora = () => new Date().toISOString();
  const estado = new Map<App, Conexion>(
    APPS.map((app) => [app, { app, estado: inicial[app] ?? 'sin_conectar', desde: inicial[app] ? ahora() : null, disponible: true }]),
  );
  return {
    async estado() {
      await new Promise((r) => setTimeout(r, 250));
      return APPS.map((a) => ({ ...estado.get(a)! }));
    },
    async iniciar(app) {
      await new Promise((r) => setTimeout(r, 450));
      estado.set(app, { app, estado: 'conectando', desde: ahora(), disponible: true });
      setTimeout(() => estado.set(app, { app, estado: falla.includes(app) ? 'error' : 'conectado', desde: ahora(), disponible: true }), ESPERA_EJEMPLO_MS);
      return { liga: null };
    },
  };
}

/** api si hay API (nube o VITE_API) y no es demo; si no, ejemplo (lee ?inicial=whatsapp:conectado,instagram:error y ?falla=instagram). */
export function fuenteConexiones(): FuenteConexiones {
  if (HAY_API && !DEMO) return fuenteApi(API);
  const q = new URLSearchParams(location.search);
  const inicial: Partial<Record<App, EstadoConexion>> = {};
  for (const par of (q.get('inicial') ?? '').split(',')) {
    const [a, e] = par.split(':');
    if ((APPS as readonly string[]).includes(a ?? '') && ['sin_conectar', 'conectando', 'conectado', 'error'].includes(e ?? '')) {
      inicial[a as App] = e as EstadoConexion;
    }
  }
  const falla = (q.get('falla') ?? '').split(',').filter((a): a is App => (APPS as readonly string[]).includes(a));
  return fuenteEjemplo(inicial, falla);
}
