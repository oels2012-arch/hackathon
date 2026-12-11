// Sesión interna (R20–R22) y métricas con rango (R16–R19) contra la semilla de El Güero (R27).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setSignedCookie } from 'hono/cookie';
import { Hono } from 'hono';
import { VistaNegocio, VistaPorDia, VistaPorNegocio, VistaResumen, ErrorApiEsquema } from '@deskathon/shared';
import { aviso, contar, crearBanco, enviar, ENV, GUERO, OTRO, type Banco } from './ayudas';
import { aplicarInterno } from '../src/base/simulados/bd-pglite';

let t: Banco;
beforeAll(async () => { t = await crearBanco(true); });
afterAll(async () => { await t.b.cerrar(); });

const pedir = (ruta: string, cookie?: string, env: Record<string, string> = ENV) =>
  t.app.request(ruta, { headers: cookie ? { cookie } : {} }, env);
const cookieDe = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0]!;
async function entrar() {
  const r = await t.app.request('/sesion/demo', { method: 'POST' }, ENV);
  expect(r.status).toBe(200);
  return cookieDe(r);
}
const R = 'desde=2026-12-01&hasta=2026-12-07';

describe('sesión interna', () => {
  it('R20: sin sesión, métricas y negocios dan 401 en formato único', async () => {
    for (const ruta of ['/metricas/resumen', '/metricas/por-dia', '/metricas/por-negocio', '/negocios', '/yo']) {
      const r = await pedir(ruta);
      expect(r.status).toBe(401);
      expect(ErrorApiEsquema.safeParse(await r.json()).success).toBe(true);
    }
  });
  it('R22: con DEMO=1 entra sin contraseña y /yo dice rol interno; sin DEMO=1 la ruta no existe', async () => {
    const c = await entrar();
    expect(await (await pedir('/yo', c)).json()).toEqual({ rol: 'interno' });
    for (const demo of [undefined, '0', 'true', '']) {
      const r = await t.app.request('/sesion/demo', { method: 'POST' }, { ...ENV, DEMO: demo as string });
      expect(r.status).toBe(404);
    }
  });
  it('R21: cookie alterada, vencida o de dueño de negocio no sirve', async () => {
    const c = await entrar();
    expect((await pedir('/yo', c.slice(0, -3) + 'xyz')).status).toBe(401);
    // una sesión de dueño: valor `<uuid>.<expira>`, firmada con su propio SESSION_SECRET (distinto) y otro nombre de cookie
    const dueno = new Hono();
    dueno.get('/', async (x) => { await setSignedCookie(x, 'dk_sesion', `${GUERO}.${Date.now() + 1e7}`, 'secreto-de-duenos-de-negocio-otro-32chars!!'); return x.text('ok'); });
    const cd = cookieDe(await dueno.request('/'));
    expect((await pedir('/yo', cd)).status).toBe(401);
    // aun con el nombre y el secreto correctos, un valor con rol distinto de 'interno' se rechaza
    const forjada = new Hono();
    forjada.get('/', async (x) => { await setSignedCookie(x, 'dk_interno', `${GUERO}.${Date.now() + 1e7}`, ENV.SESSION_SECRET_INTERNO); return x.text('ok'); });
    expect((await pedir('/yo', cookieDe(await forjada.request('/')))).status).toBe(401);
    // vencida
    t.reloj.avanzar(13 * 60 * 60 * 1000);
    expect((await pedir('/yo', c)).status).toBe(401);
    t.reloj.avanzar(-13 * 60 * 60 * 1000);
  });
});

describe('métricas sobre la semilla (R16–R19, R27)', () => {
  it('resumen del rango de la semilla', async () => {
    const c = await entrar();
    const j = VistaResumen.parse(await (await pedir(`/metricas/resumen?${R}`, c)).json());
    expect(j).toEqual({
      desde: '2026-12-01', hasta: '2026-12-07', negocios_total: 1, negocios_nuevos: 1,
      citas_creadas: 7, citas_canceladas: 2, huecos_llenados: 2, dinero_recuperado_centavos: 37000,
    });
  });
  it('por día: una fila por día con ceros, suma igual al resumen', async () => {
    const c = await entrar();
    const filas = VistaPorDia.array().parse(await (await pedir(`/metricas/por-dia?${R}`, c)).json());
    expect(filas.map((f) => f.dia)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
    expect(filas[0]).toMatchObject({ negocios_nuevos: 1, citas_creadas: 0 });
    expect(filas[2]).toMatchObject({ citas_creadas: 1, citas_canceladas: 1, huecos_llenados: 1, dinero_recuperado_centavos: 22000 });
    expect(filas.reduce((s, f) => s + f.citas_creadas, 0)).toBe(7);
  });
  it('por negocio y lista de negocios', async () => {
    const c = await entrar();
    const [n] = VistaPorNegocio.array().parse(await (await pedir(`/metricas/por-negocio?${R}`, c)).json());
    expect(n).toMatchObject({ negocio_id: GUERO, slug: 'el-guero', citas_creadas: 7, dinero_recuperado_centavos: 37000 });
    const [g] = VistaNegocio.array().parse(await (await pedir('/negocios', c)).json());
    expect(g).toMatchObject({ slug: 'el-guero', nombre: 'El Güero Barbería', plan: 'gratis', pendiente_datos: false });
  });
  it('rango parcial: solo una parte de los días', async () => {
    const c = await entrar();
    const j = VistaResumen.parse(await (await pedir('/metricas/resumen?desde=2026-12-03&hasta=2026-12-03', c)).json());
    expect(j).toMatchObject({ negocios_nuevos: 0, negocios_total: 1, citas_creadas: 1, citas_canceladas: 1, huecos_llenados: 1, dinero_recuperado_centavos: 22000 });
  });
  it('sin rango: últimos 30 días hasta hoy (reloj del puerto)', async () => {
    const c = await entrar();
    const j = VistaResumen.parse(await (await pedir('/metricas/resumen', c)).json());
    expect(j).toMatchObject({ desde: '2026-11-12', hasta: '2026-12-11', citas_creadas: 7 });
  });
  it('R19: desde > hasta, más de 366 días o fecha mal escrita: 400', async () => {
    const c = await entrar();
    for (const q of ['desde=2026-12-07&hasta=2026-12-01', 'desde=2025-01-01&hasta=2026-12-01', 'desde=ayer', 'hasta=2026-13-45']) {
      const r = await pedir(`/metricas/resumen?${q}`, c);
      expect(r.status, q).toBe(400);
      expect(ErrorApiEsquema.safeParse(await r.json()).success).toBe(true);
    }
    expect((await pedir('/metricas/por-dia?desde=2026-01-01&hasta=2026-12-31', c)).status).toBe(200); // 365 días
  });
  it('los avisos nuevos se reflejan en las métricas', async () => {
    const c = await entrar();
    await enviar(t.app, aviso({ tipo: 'hueco_llenado', dia: '2026-12-11', monto_centavos: 9900 }), { reloj: t.reloj });
    const j = VistaResumen.parse(await (await pedir('/metricas/resumen?desde=2026-12-11&hasta=2026-12-11', c)).json());
    expect(j).toMatchObject({ huecos_llenados: 1, dinero_recuperado_centavos: 9900 });
  });
});

describe('semilla (R27) y reconstrucción', () => {
  it('aplicar dos veces no duplica nada', async () => {
    const antes = [await contar(t.b, 'negocio_registrado'), await contar(t.b, 'evento'), await contar(t.b, 'metrica_dia')];
    await aplicarInterno(t.b.bd);
    await aplicarInterno(t.b.bd);
    expect([await contar(t.b, 'negocio_registrado'), await contar(t.b, 'evento'), await contar(t.b, 'metrica_dia')]).toEqual(antes);
  });
  it('reconstruir deja metrica_dia igual que lo que salió de los eventos', async () => {
    const { reconstruirMetricas } = await import('../src/metricas/consultas');
    const ver = () => t.b.bd.consulta('SELECT dia::text, negocio_id, citas_creadas, citas_canceladas, huecos_llenados, dinero_recuperado_centavos::text FROM metrica_dia ORDER BY dia, negocio_id');
    const antes = await ver();
    await t.b.bd.consulta('UPDATE metrica_dia SET citas_creadas = 999');
    await reconstruirMetricas(t.b.bd);
    expect(await ver()).toEqual(antes);
    void OTRO;
  });
});
