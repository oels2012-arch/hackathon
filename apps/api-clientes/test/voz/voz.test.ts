// T-037 · POST /voz/consumo: permiso para la voz gratis (Whisper). Con sesión y CSRF; cuenta por negocio y por día
// (Gratis 3 min) y un total global; aislado entre negocios; con la base (PGlite) y sin base (memoria).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../src/index';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { almacenVozMemoria, diaMexico, TOPE_GLOBAL_S, TOPE_GRATIS_S } from '../../src/voz';
import { cookieDe, entorno, GUERO, LUPITA } from '../apoyo';

const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });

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
  const pedir = (segundos: unknown, headers: Record<string, string>) =>
    app().request('/voz/consumo', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, ...headers }, body: JSON.stringify({ segundos }) }, ENV);

  it('sin sesión → 401; sin Origin (CSRF) → 403; segundos raros → 400', async () => {
    expect((await pedir(10, {})).status).toBe(401);
    const cookie = await sesion();
    expect((await app().request('/voz/consumo', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{"segundos":10}' }, ENV)).status).toBe(403);
    for (const s of [0, 121, 1.5, '10']) expect((await pedir(s, { cookie })).status).toBe(400);
    expect((await app().request('/voz/consumo', { method: 'POST', headers: { cookie, origin: ORIGEN, 'content-type': 'application/json' }, body: '{"segundos":10,"negocio_id":"x"}' }, ENV)).status).toBe(400);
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
