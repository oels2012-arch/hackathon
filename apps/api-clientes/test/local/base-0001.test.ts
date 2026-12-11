// Las pruebas de T-010 (db/pruebas.mjs + aislamiento.test.ts) SIN RED: base local PGlite con el mismo SQL
// (0001 + semillas 0001 y 9001) y la MISMA porNegocio/RLS de main. Nunca se saltan.
// R26 semilla sin duplicados · R10 (a)(b)(c) aislamiento · R10b la base lo impide · (d) negocio_publico.
// Lo que NO cubre (sigue en db/pruebas.mjs contra Neon): R14 llaves cruzadas entre bases.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { NegocioPublicoEsquema, YoEsquema } from '@deskathon/shared';
import { abrirSesion, alFallar, porNegocio, rastreo, requiereSesion, type Entorno } from '../../src/base';
import { consultarComoNegocio } from '../../src/base/db';
import { crearApp } from '../../src/index';
import { crearBaseLocal, reaplicar, type BaseLocal } from '../../src/base/simulados';
import { cookieDe, entorno, GUERO, LUPITA } from '../apoyo';

const TABLAS = ['negocio', 'persona', 'lugar', 'servicio', 'persona_servicio', 'horario', 'cliente'];
let b: BaseLocal;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  b = await crearBaseLocal();
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

/** Conteos de las tablas de 0001 como negocio (o sin negocio), por la porNegocio de main. */
async function conteos(negocioId: string | null) {
  const consultas = (sql: Parameters<Parameters<typeof consultarComoNegocio>[2]>[0]) =>
    TABLAS.map((t) => sql.query(`select count(*)::int as n from ${t}`));
  const filas = negocioId
    ? await consultarComoNegocio(b.sql, negocioId, consultas)
    : ((await b.sql.transaction((tx) => consultas(tx))) as { n: number }[][]);
  return Object.fromEntries(TABLAS.map((t, i) => [t, Number(filas[i]?.[0]?.n)]));
}

describe('base local (PGlite) con 0001 de main', () => {
  it('aplica roles, 0001 y las semillas en orden', () => {
    expect(b.aplicadas[0]).toBe('migraciones/0001_base.sql');
    expect(b.aplicadas).toContain('semilla/0001_ejemplo.sql');
    expect(b.aplicadas).toContain('semilla/9001_prueba.sql');
  });

  it('R26: correr las semillas otra vez no duplica (conteos exactos como dueño)', async () => {
    await reaplicar(b.pg, { forzarSemillas: true });
    const c: Record<string, number> = {};
    for (const t of TABLAS) c[t] = Number((await b.pg.query<{ n: string }>(`select count(*) n from ${t}`)).rows[0]?.n);
    expect(c).toEqual({ negocio: 2, persona: 5, lugar: 5, servicio: 5, persona_servicio: 11, horario: 28, cliente: 13 });
  });

  it('la app corre como app_clientes sin BYPASSRLS', async () => {
    const [f] = (await b.sql`select current_user as u, (select rolbypassrls from pg_roles where rolname = current_user) as b`) as { u: string; b: boolean }[];
    expect(f).toEqual({ u: 'app_clientes', b: false });
  });

  it('R10 (a) El Güero ve solo lo suyo', async () => {
    expect(await conteos(GUERO)).toMatchObject({ negocio: 1, persona: 3, servicio: 3, cliente: 10 });
  });
  it('R10 (b) Uñas Lupita ve solo lo suyo', async () => {
    expect(await conteos(LUPITA)).toMatchObject({ negocio: 1, persona: 2, cliente: 3 });
  });
  it('R10 (c) sin app.negocio_id ve 0 filas', async () => {
    const c = await conteos(null);
    expect(Object.values(c).reduce((a, x) => a + x, 0)).toBe(0);
  });

  it('R10b insertar en otro negocio lo rechaza el RLS; actualizar ajenos afecta 0 filas', async () => {
    await expect(consultarComoNegocio(b.sql, GUERO, (sql) => [sql`insert into cliente (negocio_id, nombre) values (${LUPITA}, 'Intruso')`]))
      .rejects.toThrow(/row-level security/i);
    const [, filas] = await consultarComoNegocio(b.sql, GUERO, (sql) => [
      sql`update cliente set notas = 'x' where negocio_id = ${LUPITA}`,
      sql`select count(*)::int as n from cliente where negocio_id = ${LUPITA}`,
    ]);
    expect(filas?.[0]?.n).toBe(0);
  });

  it('app_clientes no puede apagar el candado, leer _migraciones ni crear tablas', async () => {
    await expect(b.sql`alter table cliente disable row level security`).rejects.toThrow(/must be owner|permission denied/i);
    await expect(b.sql`select * from _migraciones`).rejects.toThrow(/permission denied/i);
    await expect(b.sql`create table intruso (x int)`).rejects.toThrow(/permission denied/i);
  });

  it('(d) negocio_publico sin sesión: completo y sin datos privados; NULL si no existe', async () => {
    const [f] = (await b.sql`select negocio_publico(${'el-guero-barberia'}) as j`) as { j: unknown }[];
    const pub = NegocioPublicoEsquema.parse(f?.j);
    expect([pub.servicios.length, pub.personas.length, pub.horarios.length, pub.lugares.length, pub.persona_servicio.length]).toEqual([3, 3, 18, 3, 8]);
    expect(JSON.stringify(f?.j)).not.toMatch(/Don Beto|5501|example\.com|dueno|telefono|notas/);
    const [no] = (await b.sql`select negocio_publico(${'no-existe'}) as j`) as { j: unknown }[];
    expect(no?.j).toBeNull();
  });
});

describe('aislamiento por la API (R10) con la base local', () => {
  const a = new Hono<Entorno>();
  a.use('*', rastreo);
  a.use('*', async (c, next) => { c.set('sql', b.sql); await next(); });
  a.onError(alFallar);
  a.post('/entrar/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.body(null, 204); });
  a.get('/clientes', requiereSesion, async (c) => {
    const [clientes = []] = await porNegocio(c, (sql) => [sql`select id, negocio_id, nombre from cliente`]);
    return c.json(clientes);
  });
  a.get('/clientes-ajenos/:id', requiereSesion, async (c) => {
    const [clientes = []] = await porNegocio(c, (sql) => [sql`select id from cliente where negocio_id = ${c.req.param('id')}`]);
    return c.json(clientes);
  });
  const env = () => entorno({ DEMO: '1' });
  const sesion = async (id: string) => cookieDe(await a.request(`/entrar/${id}`, { method: 'POST' }, env()));

  it('cada negocio ve solo sus clientes, y pedir los del otro devuelve 0', async () => {
    for (const [yo, otro] of [[GUERO, LUPITA], [LUPITA, GUERO]] as const) {
      const cookie = await sesion(yo);
      const filas = (await (await a.request('/clientes', { headers: { Cookie: cookie } }, env())).json()) as { negocio_id: string }[];
      expect(filas.length).toBeGreaterThan(0);
      expect(filas.every((f) => f.negocio_id === yo)).toBe(true);
      expect(await (await a.request(`/clientes-ajenos/${otro}`, { headers: { Cookie: cookie } }, env())).json()).toEqual([]);
    }
  });

  it('rutas reales de la base: /salud, /negocios/:slug, /sesion/demo y /yo', async () => {
    const app = crearApp({ sql: b.sql });
    expect(await (await app.request('/salud', {}, env())).json()).toMatchObject({ ok: true, puerta: 'ok', base: 'ok' });
    const pub = await app.request('/negocios/el-guero-barberia', {}, env());
    expect(NegocioPublicoEsquema.parse(await pub.json()).negocio.id).toBe(GUERO);
    expect((await app.request('/negocios/no-existe-nunca', {}, env())).status).toBe(404);
    const demo = await app.request('/sesion/demo', { method: 'POST', headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' } }, env());
    expect(demo.status).toBe(200);
    const yo = await app.request('/yo', { headers: { Cookie: cookieDe(demo) } }, env());
    expect(YoEsquema.parse(await yo.json()).negocio.slug).toBe('el-guero-barberia');
  });

  it('sin inyectar base y sin DATABASE_URL, la app se porta como siempre (salud 503, nada de PGlite)', async () => {
    const res = await crearApp().request('/salud', {}, entorno());
    expect(res.status).toBe(503);
  });
});
