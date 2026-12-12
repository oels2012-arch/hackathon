/**
 * Cajón `conexiones/` — T-034 (Eddy). Cada negocio conecta SU WhatsApp Business e Instagram vía Composio.
 * Un solo proyecto nuestro en Composio; cada negocio es un usuario (`user_id` = negocioId de la sesión, nunca del cuerpo).
 *
 * OJO (investigacion/10-composio-whatsapp-instagram.md): Composio conecta y MANDA, pero no avisa cuando llega
 * un mensaje. Recibir va por el webhook oficial de Meta (meta.ts), montado aquí mismo.
 *
 * - GET  /conexiones                 → estado de whatsapp e instagram del negocio de la sesión.
 * - POST /conexiones/:app/iniciar    → liga de Composio para dar permiso; al volver, GET confirma.
 * - GET/POST /meta/webhook           → webhook de Meta (SIN sesión; su candado es la firma X-Hub-Signature-256).
 * Estado guardado en la tabla `conexion` (0801) cuando hay base; en memoria solo sin DATABASE_URL (pruebas/local).
 */
import { Hono, type Context } from 'hono';
import { FalloApi, registrar, requiereSesion, validarSalida, type Entorno } from '../base';
import { APPS, AppEsquema, ConexionesEsquema, LigaConexionEsquema, type App, type Conexion } from './esquemas';
import { almacenEnMemoria, almacenNeon, composioPorFetch, type AlmacenConexiones, type ClienteComposio, type RegistroConexion } from './puertos';
import { crearWebhookMeta, type MensajeEntrante } from './meta';

/** Variables de este cajón (se suman a env.d.ts cuando infra lo autorice). Nombres, nunca valores. */
export interface EnvConexiones {
  /** Secreto: `npx wrangler secret put COMPOSIO_API_KEY`. */
  COMPOSIO_API_KEY?: string;
  /** Id del auth config de WhatsApp en Composio (ac_...). No es secreto. */
  COMPOSIO_AUTH_WHATSAPP?: string;
  /** Id del auth config de Instagram en Composio (ac_...). No es secreto. */
  COMPOSIO_AUTH_INSTAGRAM?: string;
  /** A dónde regresa el dueño después de dar permiso (la URL del panel). */
  PANEL_URL?: string;
}

export interface DependenciasConexiones {
  /** Fijo (pruebas) o por petición. Por defecto: la base si hay (DATABASE_URL o inyectada), si no memoria. */
  almacen?: AlmacenConexiones | ((c: Context<Entorno>) => AlmacenConexiones);
  /** Qué hacer con los mensajes que llegan por el webhook de Meta. Por defecto solo se registran (el Recepcionista es otra tarea). */
  alRecibir?: (m: MensajeEntrante[]) => Promise<void>;
  /** Pruebas: un cliente falso. Producción: se arma con COMPOSIO_API_KEY. */
  composio?: (env: EnvConexiones) => ClienteComposio | null;
}

type Ctx = Context<Entorno>;
const envDe = (c: Ctx) => c.env as unknown as EnvConexiones;
const AUTH: Record<App, keyof EnvConexiones> = { whatsapp: 'COMPOSIO_AUTH_WHATSAPP', instagram: 'COMPOSIO_AUTH_INSTAGRAM' };
const ESPERA_MAX_MS = 30 * 60 * 1000; // una liga sin volver por 30 min → error (Composio la vence antes)
const PANEL_LOCAL = 'http://localhost:5173';
/** 503 con mensaje propio: el catálogo compartido no tiene un "servicio externo no disponible" genérico (subirlo a shared pide el sí de los dos). */
const NO_DISPONIBLE = 'IA_NO_DISPONIBLE' as const;

const disponible = (env: EnvConexiones, app: App) => Boolean(env.COMPOSIO_API_KEY && env[AUTH[app]]);

/** Vuelta al panel: solo https (o localhost en desarrollo), con `?conexion=<app>`. */
function vuelta(env: EnvConexiones, app: App): string {
  const base = env.PANEL_URL || PANEL_LOCAL;
  const u = new URL(base);
  if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw new FalloApi('INTERNO', { causa: 'PANEL_URL debe ser https' });
  u.searchParams.set('conexion', app);
  return u.toString();
}

const memoriaCompartida = almacenEnMemoria();
const almacenPorDefecto = (c: Ctx): AlmacenConexiones => (c.get('sql') || c.env.DATABASE_URL ? almacenNeon(c) : memoriaCompartida);

export function crearConexiones(dep: DependenciasConexiones = {}): Hono<Entorno> {
  const dado = dep.almacen;
  const almacenDe = (c: Ctx): AlmacenConexiones => (typeof dado === 'function' ? dado(c) : dado ?? almacenPorDefecto(c));
  const cliente = dep.composio ?? ((env: EnvConexiones) => (env.COMPOSIO_API_KEY ? composioPorFetch(env.COMPOSIO_API_KEY) : null));

  /** Si estaba "conectando", pregunta a Composio. Una cuenta de otro user_id NUNCA cuenta como conectada (R7). */
  async function refrescar(c: Ctx, negocioId: string, r: RegistroConexion): Promise<RegistroConexion> {
    if (r.estado !== 'conectando' || !r.cuentaId) return r;
    const composio = cliente(envDe(c));
    if (!composio) return r;
    let nuevo: RegistroConexion['estado'] | null = null;
    try {
      const cuenta = await composio.verCuenta(r.cuentaId);
      if (cuenta.userId !== null && cuenta.userId !== negocioId) {
        registrar('aviso', 'conexion_ajena', { rastreo: c.var.rastreo, app: r.app });
        nuevo = 'error';
      } else if (cuenta.estado === 'ACTIVE') nuevo = 'conectado';
      else if (['FAILED', 'EXPIRED', 'INACTIVE'].includes(cuenta.estado)) nuevo = 'error';
      else if (Date.now() - Date.parse(r.desde) > ESPERA_MAX_MS) nuevo = 'error';
    } catch (e) {
      registrar('aviso', 'composio_sin_respuesta', { rastreo: c.var.rastreo, app: r.app, causa: String(e) });
      return r; // sigue "conectando"; el panel vuelve a preguntar
    }
    if (!nuevo) return r;
    const hecho = { ...r, estado: nuevo, desde: new Date().toISOString() };
    await almacenDe(c).guardar(negocioId, hecho);
    return hecho;
  }

  const r = new Hono<Entorno>();
  // Webhook de Meta: fuera de /conexiones (sin sesión). El candado CSRF de base ya deja pasar POST /meta/webhook; su candado es la firma.
  r.route('/', crearWebhookMeta(dep.alRecibir ?? (async () => {})));
  r.use('/conexiones', requiereSesion);
  r.use('/conexiones/*', requiereSesion);

  r.get('/conexiones', async (c) => {
    const negocioId = c.var.negocioId;
    const env = envDe(c);
    const guardadas = await almacenDe(c).leer(negocioId);
    const conexiones: Conexion[] = [];
    for (const app of APPS) {
      const g = guardadas.find((x) => x.app === app);
      const actual = g ? await refrescar(c, negocioId, g) : null;
      conexiones.push({ app, estado: actual?.estado ?? 'sin_conectar', desde: actual?.desde ?? null, disponible: disponible(env, app) });
    }
    return c.json(validarSalida(ConexionesEsquema, { conexiones }));
  });

  r.post('/conexiones/:app/iniciar', async (c) => {
    const app = AppEsquema.safeParse(c.req.param('app'));
    if (!app.success) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa conexión no existe.' });
    const env = envDe(c);
    const composio = cliente(env);
    const authConfigId = env[AUTH[app.data]];
    if (!composio || !authConfigId) {
      throw new FalloApi(NO_DISPONIBLE, { mensaje: 'Esta conexión aún no está lista. Ya le avisamos al equipo.', causa: `falta config de ${app.data}` });
    }
    let liga: Awaited<ReturnType<ClienteComposio['crearLiga']>>;
    try {
      liga = await composio.crearLiga({ userId: c.var.negocioId, authConfigId, callbackUrl: vuelta(env, app.data) });
    } catch (e) {
      if (e instanceof FalloApi) throw e;
      throw new FalloApi(NO_DISPONIBLE, { mensaje: 'No pudimos abrir el permiso. Intenta de nuevo en un momento.', causa: e });
    }
    if (!liga.cuentaId) throw new FalloApi('INTERNO', { causa: 'Composio no devolvió connected_account_id' });
    await almacenDe(c).guardar(c.var.negocioId, { app: app.data, estado: 'conectando', cuentaId: liga.cuentaId, desde: new Date().toISOString() });
    return c.json(validarSalida(LigaConexionEsquema, { app: app.data, liga: liga.liga, vence: liga.vence }));
  });

  return r;
}

/** La instancia que monta src/index.ts (base si hay + Composio real + webhook de Meta). */
export const conexiones = crearConexiones();
