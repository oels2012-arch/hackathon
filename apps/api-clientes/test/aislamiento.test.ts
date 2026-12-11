// R10 por la API: con la sesión de un negocio, porNegocio NUNCA devuelve datos de otro.
// Integración contra Neon rama dev (DATABASE_URL de .dev.vars, usuario app_clientes).
// Si no hay .dev.vars o no hay red, se SALTA (y se reporta); no se borra.
import { describe, expect, it, vi, beforeAll } from 'vitest';
import { Hono } from 'hono';
import { NegocioPublicoEsquema, YoEsquema } from '@deskathon/shared';
import { abrirSesion, alFallar, porNegocio, rastreo, requiereSesion, type Entorno } from '../src/base';
import { consultarComoNegocio } from '../src/base/db';
import { app, cookieDe, entorno, GUERO, LUPITA, urlDev } from './apoyo';

const URL_DEV = urlDev();

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const a = new Hono<Entorno>();
a.use('*', rastreo);
a.onError(alFallar);
a.post('/entrar/:id', async (c) => {
  await abrirSesion(c, c.req.param('id'));
  return c.body(null, 204);
});
a.get('/clientes', requiereSesion, async (c) => {
  const [clientes = []] = await porNegocio(c, (sql) => [sql`select id, negocio_id, nombre from cliente`]);
  return c.json(clientes);
});
a.get('/clientes-ajenos/:id', requiereSesion, async (c) => {
  // Intento malicioso: pedir explícitamente los clientes de OTRO negocio. RLS debe dar 0 filas.
  const [clientes = []] = await porNegocio(c, (sql) => [sql`select id from cliente where negocio_id = ${c.req.param('id')}`]);
  return c.json(clientes);
});

describe.skipIf(!URL_DEV)('aislamiento entre negocios por la API (R10) · Neon dev', { timeout: 30_000 }, () => {
  const env = () => entorno({ DATABASE_URL: URL_DEV ?? '', DEMO: '1' });

  async function sesion(id: string) {
    const res = await a.request(`/entrar/${id}`, { method: 'POST' }, env());
    return cookieDe(res);
  }

  it('El Güero solo ve sus clientes', async () => {
    const res = await a.request('/clientes', { headers: { Cookie: await sesion(GUERO) } }, env());
    expect(res.status).toBe(200);
    const filas = (await res.json()) as { negocio_id: string }[];
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.negocio_id === GUERO)).toBe(true);
  });

  it('Uñas Lupita solo ve sus clientes', async () => {
    const res = await a.request('/clientes', { headers: { Cookie: await sesion(LUPITA) } }, env());
    const filas = (await res.json()) as { negocio_id: string }[];
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.negocio_id === LUPITA)).toBe(true);
  });

  it('pedir a propósito los clientes del otro negocio devuelve 0 (en ambos sentidos)', async () => {
    const r1 = await a.request(`/clientes-ajenos/${LUPITA}`, { headers: { Cookie: await sesion(GUERO) } }, env());
    expect(await r1.json()).toEqual([]);
    const r2 = await a.request(`/clientes-ajenos/${GUERO}`, { headers: { Cookie: await sesion(LUPITA) } }, env());
    expect(await r2.json()).toEqual([]);
  });

  it('sin set_config (fuera de porNegocio) app_clientes no ve nada', async () => {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(URL_DEV ?? '');
    const filas = await sql`select count(*)::int as n from cliente`;
    expect(filas[0]?.n).toBe(0);
  });

  it('consultarComoNegocio rechaza un negocio_id que no es UUID', async () => {
    await expect(consultarComoNegocio(URL_DEV ?? '', "x' or true --", () => [])).rejects.toMatchObject({ codigo: 'NO_AUTORIZADO' });
  });

  it('rutas reales: /salud, /negocios/:slug, /sesion/demo y /yo', async () => {
    const salud = await app.request('/salud', {}, env());
    expect(await salud.json()).toMatchObject({ ok: true, puerta: 'ok', base: 'ok' });

    const pub = await app.request('/negocios/el-guero-barberia', {}, env());
    expect(pub.status).toBe(200);
    const texto = await pub.text();
    const datos = NegocioPublicoEsquema.parse(JSON.parse(texto));
    expect(datos.negocio.id).toBe(GUERO);
    expect(texto).not.toMatch(/telefono|email|notas|dueno/);

    const no = await app.request('/negocios/no-existe-nunca', {}, env());
    expect(no.status).toBe(404);

    const demo = await app.request('/sesion/demo', { method: 'POST', headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' } }, env());
    expect(demo.status).toBe(200);
    const yo = await app.request('/yo', { headers: { Cookie: cookieDe(demo) } }, env());
    expect(yo.status).toBe(200);
    expect(YoEsquema.parse(await yo.json()).negocio.slug).toBe('el-guero-barberia');
  });
});

if (!URL_DEV) {
  // Directo a stderr: vitest calla console.* en archivos con todo saltado.
  (globalThis as { process?: { stderr?: { write(t: string): void } } }).process?.stderr?.write(
    '\n⚠️  AISLAMIENTO ENTRE NEGOCIOS (R10) NO PROBADO: falta DATABASE_URL en apps/api-clientes/.dev.vars.\n' +
      '   Copia .dev.vars.example a .dev.vars con la cadena de app_clientes (rama dev) y corre npm test otra vez.\n',
  );
  describe('aislamiento (R10)', () => {
    it.skip('SALTADA: no hay DATABASE_URL en apps/api-clientes/.dev.vars', () => {});
  });
}
