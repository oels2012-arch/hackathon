// T-037 · POST /voz/consumo: permiso para la voz gratis (Whisper). Con sesión y CSRF; cuenta por negocio y por día
// (Gratis 3 min) y un total global; aislado entre negocios; con la base (PGlite) y sin base (memoria).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../src/index';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { consultarComoNegocio } from '../../src/base/db';
import { readFileSync } from 'node:fs';
import { reaplicar } from '../../src/base/simulados';
import { almacenVozMemoria, CABECERA_VOZ_INTERNA, diaMexico, llamadaInterna, TOPE_GLOBAL_S, TOPE_GRATIS_S } from '../../src/voz';
import { cookieDe, entorno, GUERO, LUPITA } from '../apoyo';

const ORIGEN = 'http://localhost:5173';
const SECRETO_VOZ = 'v'.repeat(48);
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN, VOZ_INTERNA_SECRETO: SECRETO_VOZ });
const INTERNA = { [CABECERA_VOZ_INTERNA]: SECRETO_VOZ };

describe('almacén de voz en memoria (misma regla que voz_reservar)', () => {
  it('Gratis 180 s por negocio; de paga sin tope por negocio; global para todos; aislado', async () => {
    const pagan = new Set<string>();
    const a = almacenVozMemoria(async (n) => pagan.has(n));
    expect(await a.reservar(GUERO, 180)).toMatchObject({ permitido: true, tope_hoy: TOPE_GRATIS_S });
    expect(await a.reservar(GUERO, 1)).toMatchObject({ permitido: false, motivo: 'tope_negocio' });
    expect(await a.reservar(LUPITA, 100)).toMatchObject({ permitido: true, segundos_hoy: 100 });
    pagan.add(GUERO);
    expect(await a.reservar(GUERO, 120)).toMatchObject({ permitido: true, tope_hoy: null });
    a.global.set(diaMexico(new Date()), TOPE_GLOBAL_S - 10);
    expect(await a.reservar(GUERO, 11)).toMatchObject({ permitido: false, motivo: 'tope_global' });
    expect(await a.reservar(LUPITA, 10)).toMatchObject({ permitido: true });
  });

  it('el día es el de México (America/Mexico_City), no el de UTC', () => {
    // 11 dic 2026, 03:00 UTC = 10 dic, 21:00 en CDMX.
    expect(diaMexico(new Date('2026-12-11T03:00:00Z'))).toBe('2026-12-10');
    let ahora = new Date('2026-12-11T05:59:00Z');
    const a = almacenVozMemoria(async () => false, () => ahora);
    return (async () => {
      expect((await a.reservar(GUERO, 180)).permitido).toBe(true);
      ahora = new Date('2026-12-11T06:01:00Z'); // ya es 11 dic en CDMX: día nuevo
      expect((await a.reservar(GUERO, 180)).permitido).toBe(true);
    })();
  });
});

describe('POST /voz/consumo con la base (PGlite)', () => {
  let b: BaseLocal;
  beforeAll(async () => { vi.spyOn(console, 'log').mockImplementation(() => {}); b = await crearBaseLocal(); });
  afterAll(async () => { await b.cerrar(); vi.restoreAllMocks(); });
  beforeEach(async () => { await b.pg.exec('DELETE FROM voz_consumo; DELETE FROM voz_consumo_global; DELETE FROM plan_negocio;'); });

  const app = () => crearApp({ sql: b.sql, sqlStripe: b.sqlStripe });
  const sesion = async () => cookieDe(await app().request('/sesion/demo', { method: 'POST', headers: { origin: ORIGEN, 'content-type': 'application/json' }, body: '{}' }, ENV));
  const pedir = (segundos: unknown, headers: Record<string, string>, env: Env = ENV) =>
    app().request('/voz/consumo', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, ...INTERNA, ...headers }, body: JSON.stringify({ segundos }) }, env);

  it('auditoría: sin el secreto del panel → 404 (y no cuenta nada); con el secreto → 200', async () => {
    const cookie = await sesion();
    const suelta = (headers: Record<string, string>, env: Env = ENV) =>
      app().request('/voz/consumo', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie, ...headers }, body: '{"segundos":10}' }, env);
    expect((await suelta({})).status).toBe(404);
    expect((await suelta({ [CABECERA_VOZ_INTERNA]: 'otro' })).status).toBe(404);
    expect((await suelta({ [CABECERA_VOZ_INTERNA]: SECRETO_VOZ.slice(0, -1) + 'w' })).status).toBe(404);
    // Secreto sin configurar en la API: nadie entra, ni con una cabecera vacía.
    expect((await suelta({ [CABECERA_VOZ_INTERNA]: '' }, entorno({ DEMO: '1', ORIGENES: ORIGEN })) ).status).toBe(404);
    expect((await b.pg.query('SELECT 1 FROM voz_consumo')).rows).toHaveLength(0);
    const ok = await suelta(INTERNA);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ permitido: true, segundos_hoy: 10 });
  });

  it('sin sesión → 401; sin Origin (CSRF) → 403; segundos raros → 400', async () => {
    expect((await pedir(10, {})).status).toBe(401); // con el secreto pero sin sesión
    const cookie = await sesion();
    expect((await app().request('/voz/consumo', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{"segundos":10}' }, ENV)).status).toBe(403);
    for (const s of [0, 121, 1.5, '10']) expect((await pedir(s, { cookie })).status).toBe(400);
    expect((await app().request('/voz/consumo', { method: 'POST', headers: { cookie, origin: ORIGEN, 'content-type': 'application/json', ...INTERNA }, body: '{"segundos":10,"negocio_id":"x"}' }, ENV)).status).toBe(400);
  });

  it('Gratis: dice sí hasta 3 min y luego no (sin contar lo negado)', async () => {
    const cookie = await sesion();
    const r1 = await pedir(120, { cookie });
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ permitido: true, motivo: 'ok', segundos_hoy: 120, tope_hoy: 180 });
    expect(await (await pedir(60, { cookie })).json()).toMatchObject({ permitido: true, segundos_hoy: 180 });
    expect(await (await pedir(5, { cookie })).json()).toEqual({ permitido: false, motivo: 'tope_negocio', segundos_hoy: 180, tope_hoy: 180 });
  });
});

describe('llamadaInterna (comparación en tiempo constante)', () => {
  it('solo pasa con secreto configurado (≥ 32) y cabecera idéntica', () => {
    expect(llamadaInterna(SECRETO_VOZ, SECRETO_VOZ)).toBe(true);
    expect(llamadaInterna(SECRETO_VOZ, undefined)).toBe(false);
    expect(llamadaInterna(SECRETO_VOZ, SECRETO_VOZ + 'x')).toBe(false);
    expect(llamadaInterna(undefined, 'algo')).toBe(false);
    expect(llamadaInterna('corto', 'corto')).toBe(false);
    expect(llamadaInterna('', '')).toBe(false);
  });
});

describe('semilla 0501_demo_pro: el negocio de ejemplo es Pro (demo)', () => {
  let b: BaseLocal;
  beforeAll(async () => { vi.spyOn(console, 'log').mockImplementation(() => {}); b = await crearBaseLocal(); });
  afterAll(async () => { await b.cerrar(); vi.restoreAllMocks(); });
  const app = () => crearApp({ sql: b.sql, sqlStripe: b.sqlStripe });
  const sesion = async () => cookieDe(await app().request('/sesion/demo', { method: 'POST', headers: { origin: ORIGEN, 'content-type': 'application/json' }, body: '{}' }, ENV));

  it('queda pro/activa sin Stripe; correrla dos veces da lo mismo; /plan, créditos y voz lo ven como Pro', async () => {
    expect(b.aplicadas).toContain('semilla/0501_demo_pro.sql');
    // Aunque alguien la haya bajado a Gratis, volver a correr la semilla (dos veces) la deja en Pro.
    await b.pg.exec(`UPDATE plan_negocio SET plan = 'gratis' WHERE negocio_id = '${GUERO}'`);
    const sql = readFileSync(new URL('../../../../db/clientes/semilla/0501_demo_pro.sql', import.meta.url), 'utf8');
    await b.pg.exec(sql);
    await reaplicar(b.pg, { forzarSemillas: true });
    const filas = (await b.pg.query<Record<string, unknown>>('SELECT * FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows;
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ plan: 'pro', estado: 'activa', prueba_hasta: null, stripe_cliente: null, stripe_suscripcion: null });
    // Lupita (otro negocio) no cambia.
    expect((await b.pg.query('SELECT 1 FROM plan_negocio WHERE negocio_id = $1', [LUPITA])).rows).toHaveLength(0);

    const cookie = await sesion();
    const plan = await (await app().request('/plan', { headers: { cookie, origin: ORIGEN } }, ENV)).json();
    expect(plan).toMatchObject({ plan: 'pro', estado: 'activa', creditos: { incluidos: 180 } });
    // Voz: más de los 3 min de Gratis, sin tope por negocio (solo el global del día).
    for (let i = 0; i < 3; i++) {
      const r = await (await app().request('/voz/consumo', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie, ...INTERNA }, body: '{"segundos":120}' }, ENV)).json();
      expect(r).toMatchObject({ permitido: true, tope_hoy: null });
    }
    // Créditos: plan_gastar_creditos lo trata como Pro (en Gratis siempre daría false).
    const res = await consultarComoNegocio(b.sql, GUERO, (s) => [s.query('SELECT plan_gastar_creditos($1::uuid, 1) AS r', [GUERO])]);
    expect(res.at(-1)?.[0]).toEqual({ r: true });
  });
});
