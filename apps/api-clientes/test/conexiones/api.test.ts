// T-034 · Conexiones: sesión obligatoria, cada negocio solo ve lo suyo, user_id = negocio de la sesión, estados.
import { beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { ErrorApiEsquema } from '@deskathon/shared';
import { abrirSesion, alFallar, cors, csrf, noEncontrado, rastreo, type Entorno } from '../../src/base';
import { crearConexiones } from '../../src/conexiones';
import { ConexionesEsquema, LigaConexionEsquema } from '../../src/conexiones/esquemas';
import { almacenEnMemoria, type ClienteComposio, type EstadoComposio } from '../../src/conexiones/puertos';
import { crearApp } from '../../src/index';
import { entorno, GUERO, LUPITA, cookieDe } from '../apoyo';

const ORIGEN = 'http://localhost:5173';
const CONFIG = { COMPOSIO_API_KEY: 'llave-de-prueba', COMPOSIO_AUTH_WHATSAPP: 'ac_wa', COMPOSIO_AUTH_INSTAGRAM: 'ac_ig', PANEL_URL: 'https://panel.ejemplo.dev' };
const ENV = { ...entorno({ DEMO: '1', ORIGENES: ORIGEN }), ...CONFIG } as Env;

/** Composio falso: recuerda a quién le dio cada cuenta; el estado lo mueve la prueba. */
class ComposioFalso implements ClienteComposio {
  cuentas = new Map<string, { userId: string; estado: EstadoComposio; callback: string }>();
  pedidas: { userId: string; authConfigId: string; callbackUrl: string }[] = [];
  falla = false;
  async crearLiga(e: { userId: string; authConfigId: string; callbackUrl: string }) {
    if (this.falla) throw new Error('caído');
    this.pedidas.push(e);
    const id = `ca_${this.cuentas.size + 1}`;
    this.cuentas.set(id, { userId: e.userId, estado: 'INITIATED', callback: e.callbackUrl });
    return { liga: `https://connect.composio.dev/link/${id}`, cuentaId: id, vence: null };
  }
  async verCuenta(id: string) {
    if (this.falla) throw new Error('caído');
    const c = this.cuentas.get(id)!;
    return { estado: c.estado, userId: c.userId };
  }
}

let composio: ComposioFalso;
let app: Hono<Entorno>;
let A = '', B = '';

function armar() {
  const a = new Hono<Entorno>();
  a.use('*', rastreo);
  a.use('*', cors);
  a.use('*', csrf);
  a.onError(alFallar);
  a.notFound(noEncontrado);
  a.get('/__sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.body(null, 204); });
  a.route('/', crearConexiones({ almacen: almacenEnMemoria(), composio: (env) => (env.COMPOSIO_API_KEY ? composio : null) }));
  return a;
}
const pedir = (ruta: string, init: RequestInit = {}, env: Env = ENV) => app.request(ruta, init, env);
const ver = (cookie: string, env: Env = ENV) => pedir('/conexiones', { headers: { cookie } }, env);
const iniciar = (appNombre: string, cookie: string, env: Env = ENV) =>
  pedir(`/conexiones/${appNombre}/iniciar`, { method: 'POST', headers: { cookie, origin: ORIGEN, 'content-type': 'application/json' }, body: '{}' }, env);
const estados = async (cookie: string) => {
  const r = await ver(cookie);
  expect(r.status).toBe(200);
  return Object.fromEntries(ConexionesEsquema.parse(await r.json()).conexiones.map((x) => [x.app, x.estado]));
};
async function error(r: Response, estado: number, codigo: string) {
  expect(r.status).toBe(estado);
  expect(ErrorApiEsquema.parse(await r.json()).error.codigo).toBe(codigo);
}

beforeEach(async () => {
  composio = new ComposioFalso();
  app = armar();
  A = cookieDe(await pedir(`/__sesion/${GUERO}`));
  B = cookieDe(await pedir(`/__sesion/${LUPITA}`));
});

describe('T-034 conexiones', () => {
  it('sin sesión: 401 en las dos rutas', async () => {
    await error(await pedir('/conexiones'), 401, 'NO_AUTORIZADO');
    await error(await iniciar('whatsapp', ''), 401, 'NO_AUTORIZADO');
  });

  it('negocio nuevo: las dos apps sin conectar y disponibles', async () => {
    const r = ConexionesEsquema.parse(await (await ver(A)).json());
    expect(r.conexiones).toEqual([
      { app: 'whatsapp', estado: 'sin_conectar', desde: null, disponible: true },
      { app: 'instagram', estado: 'sin_conectar', desde: null, disponible: true },
    ]);
  });

  it('iniciar: user_id = negocio de la sesión, vuelta al panel con ?conexion=, y queda "conectando"', async () => {
    const r = await iniciar('whatsapp', A);
    expect(r.status).toBe(200);
    const j = LigaConexionEsquema.parse(await r.json());
    expect(j.liga.startsWith('https://')).toBe(true);
    expect(composio.pedidas[0]).toEqual({ userId: GUERO, authConfigId: 'ac_wa', callbackUrl: 'https://panel.ejemplo.dev/?conexion=whatsapp' });
    expect(await estados(A)).toEqual({ whatsapp: 'conectando', instagram: 'sin_conectar' });
  });

  it('un negocio NO ve las conexiones de otro', async () => {
    await iniciar('whatsapp', A);
    composio.cuentas.get('ca_1')!.estado = 'ACTIVE';
    expect(await estados(A)).toEqual({ whatsapp: 'conectado', instagram: 'sin_conectar' });
    expect(await estados(B)).toEqual({ whatsapp: 'sin_conectar', instagram: 'sin_conectar' });
  });

  it('el cuerpo no puede elegir otro negocio: el user_id siempre sale de la cookie', async () => {
    const r = await pedir('/conexiones/instagram/iniciar', {
      method: 'POST', headers: { cookie: B, origin: ORIGEN, 'content-type': 'application/json' }, body: JSON.stringify({ user_id: GUERO, negocio_id: GUERO }),
    });
    expect(r.status).toBe(200);
    expect(composio.pedidas.at(-1)!.userId).toBe(LUPITA);
  });

  it('cuenta de otro user_id nunca cuenta como conectada (error)', async () => {
    await iniciar('instagram', A);
    const c = composio.cuentas.get('ca_1')!;
    c.estado = 'ACTIVE';
    c.userId = LUPITA;
    expect((await estados(A)).instagram).toBe('error');
  });

  it('FAILED o EXPIRED → error; volver a iniciar → conectando otra vez', async () => {
    await iniciar('whatsapp', A);
    composio.cuentas.get('ca_1')!.estado = 'EXPIRED';
    expect((await estados(A)).whatsapp).toBe('error');
    await iniciar('whatsapp', A);
    expect((await estados(A)).whatsapp).toBe('conectando');
  });

  it('Composio caído: iniciar da error en español; el estado sigue "conectando" y no rompe', async () => {
    await iniciar('whatsapp', A);
    composio.falla = true;
    expect((await estados(A)).whatsapp).toBe('conectando');
    await error(await iniciar('instagram', A), 503, 'IA_NO_DISPONIBLE');
  });

  it('sin llave de Composio: disponible=false y iniciar dice "aún no está lista"', async () => {
    const sinLlave = { ...ENV, COMPOSIO_API_KEY: '' } as Env;
    const r = ConexionesEsquema.parse(await (await ver(A, sinLlave)).json());
    expect(r.conexiones.every((x) => !x.disponible)).toBe(true);
    const e = await iniciar('whatsapp', A, sinLlave);
    expect(e.status).toBe(503);
    expect(ErrorApiEsquema.parse(await e.json()).error.mensaje).toMatch(/aún no está lista/);
  });

  it('la llave nunca sale en una respuesta', async () => {
    const textos = [await (await iniciar('whatsapp', A)).text(), await (await ver(A)).text()];
    for (const t of textos) expect(t).not.toContain('llave-de-prueba');
  });

  it('app desconocida → 404; POST sin Origin → 403 (candado CSRF)', async () => {
    await error(await iniciar('telegram', A), 404, 'NO_ENCONTRADO');
    await error(await pedir('/conexiones/whatsapp/iniciar', { method: 'POST', headers: { cookie: A, 'content-type': 'application/json' }, body: '{}' }), 403, 'PROHIBIDO');
  });

  it('está montado en la app real (401 sin sesión, no 404)', async () => {
    const real = crearApp();
    await error(await real.request('/conexiones', {}, ENV), 401, 'NO_AUTORIZADO');
  });
});
