// T-034 + 0801 · Conexiones guardadas en la BASE (tabla `conexion`, PGlite) y webhook de Meta montado en la app completa.
// PERMISOS: cada negocio solo lee/escribe su fila (sesión + RLS); pedir otro negocio → 403 antes de tocar la base.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { abrirSesion, alFallar, cors, csrf, inyectarPuertos, noEncontrado, rastreo, requiereSesion, type Entorno } from '../../src/base';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { crearConexiones } from '../../src/conexiones';
import { almacenNeon, type ClienteComposio } from '../../src/conexiones/puertos';
import { crearApp } from '../../src/index';
import { cookieDe, entorno, GUERO, LUPITA } from '../apoyo';

const ORIGEN = 'http://localhost:5173';
const ENV = { ...entorno({ DEMO: '1', ORIGENES: ORIGEN }), COMPOSIO_API_KEY: 'llave', COMPOSIO_AUTH_WHATSAPP: 'ac_wa', COMPOSIO_AUTH_INSTAGRAM: 'ac_ig', PANEL_URL: 'https://panel.ejemplo.dev', META_APP_SECRET: 'secreto-meta' } as Env;

const composio: ClienteComposio = {
  async crearLiga() { return { liga: 'https://connect.composio.dev/link/ca_1', cuentaId: 'ca_1', vence: null }; },
  async verCuenta() { return { estado: 'ACTIVE', userId: GUERO }; },
};

let b: BaseLocal;
let app: Hono<Entorno>;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  b = await crearBaseLocal();
  app = new Hono<Entorno>();
  app.use('*', rastreo);
  app.use('*', inyectarPuertos({ sql: b.sql }));
  app.use('*', cors);
  app.use('*', csrf);
  app.onError(alFallar);
  app.notFound(noEncontrado);
  app.get('/__sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.body(null, 204); });
  // Ruta de prueba: con la sesión de un negocio, intenta leer el almacén de OTRO.
  app.use('/__ajeno/*', requiereSesion);
  app.get('/__ajeno/:id', async (c) => c.json(await almacenNeon(c).leer(c.req.param('id'))));
  app.route('/', crearConexiones({ composio: () => composio })); // sin almacén → la base (hay `sql` inyectada)
});
afterAll(async () => { await b.cerrar(); vi.restoreAllMocks(); });
beforeEach(async () => { await b.pg.exec('DELETE FROM conexion;'); });

const pedir = (ruta: string, init: RequestInit = {}) => app.request(ruta, init, ENV);
const iniciar = (a: string, cookie: string) =>
  pedir(`/conexiones/${a}/iniciar`, { method: 'POST', headers: { cookie, origin: ORIGEN, 'content-type': 'application/json' }, body: '{}' });
const filas = async () => (await b.pg.query<{ negocio_id: string; app: string; estado: string }>('SELECT negocio_id, app, estado FROM conexion ORDER BY app')).rows;

describe('conexiones en la base (0801)', () => {
  it('iniciar guarda la fila del negocio de la sesión; GET la lee y la refresca a "conectado" en la base', async () => {
    const A = cookieDe(await pedir(`/__sesion/${GUERO}`));
    expect((await iniciar('whatsapp', A)).status).toBe(200);
    expect(await filas()).toEqual([{ negocio_id: GUERO, app: 'whatsapp', estado: 'conectando' }]);
    const r = (await (await pedir('/conexiones', { headers: { cookie: A } })).json()) as { conexiones: { app: string; estado: string }[] };
    expect(r.conexiones.find((x) => x.app === 'whatsapp')!.estado).toBe('conectado');
    expect((await filas())[0]!.estado).toBe('conectado');
  });

  it('otro negocio NO ve la fila (RLS + sesión)', async () => {
    const A = cookieDe(await pedir(`/__sesion/${GUERO}`));
    const B = cookieDe(await pedir(`/__sesion/${LUPITA}`));
    await iniciar('whatsapp', A);
    const r = (await (await pedir('/conexiones', { headers: { cookie: B } })).json()) as { conexiones: { estado: string }[] };
    expect(r.conexiones.every((x) => x.estado === 'sin_conectar')).toBe(true);
  });

  it('pedir el almacén de otro negocio con mi sesión → 403', async () => {
    const B = cookieDe(await pedir(`/__sesion/${LUPITA}`));
    expect((await pedir(`/__ajeno/${GUERO}`, { headers: { cookie: B } })).status).toBe(403);
  });

  it('upsert: volver a iniciar no duplica la fila', async () => {
    const A = cookieDe(await pedir(`/__sesion/${GUERO}`));
    await iniciar('instagram', A);
    await iniciar('instagram', A);
    expect((await filas()).length).toBe(1);
  });
});

describe('webhook de Meta montado en la app completa', () => {
  const firmar = async (cuerpo: string, secreto: string) => {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(cuerpo));
    return 'sha256=' + [...new Uint8Array(s)].map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  const completa = crearApp();

  it('POST firmado sin Origin pasa el candado CSRF → 200', async () => {
    const cuerpo = JSON.stringify({ object: 'instagram', entry: [] });
    const r = await completa.request('/meta/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': await firmar(cuerpo, 'secreto-meta') }, body: cuerpo }, ENV);
    expect(r.status).toBe(200);
  });

  it('POST con firma mala → 403', async () => {
    const cuerpo = JSON.stringify({ object: 'instagram', entry: [] });
    const r = await completa.request('/meta/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': await firmar(cuerpo, 'otro') }, body: cuerpo }, ENV);
    expect(r.status).toBe(403);
  });
});
