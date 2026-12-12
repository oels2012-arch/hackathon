// T-037 · 0803_planes_finales.sql sin red (PGlite). DINERO y PERMISOS:
// planes gratis/pro/negocio (recepcionista → negocio), prueba una por negocio y solo por app_stripe, topes de créditos
// por plan y en la prueba, sin paquetes en la prueba; voz gratis: 3 min/día por negocio en Gratis, tope global, atómico
// y aislado entre negocios; voz_reservar amarrada a la sesión.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { GUERO, LUPITA } from '../apoyo';

type Fila = Record<string, any>;
let b: BaseLocal;
const MIGRACION = new URL('../../../../db/clientes/migraciones/0803_planes_finales.sql', import.meta.url);

const como = async (negocio: string, q: string, p: unknown[] = []) =>
  ((await consultarComoNegocio(b.sql, negocio, (sql) => [sql.query(q, p)])).at(-1) ?? []) as Fila[];
const sinSesion = async (q: string, p: unknown[] = []) => (await b.sql.query(q, p)) as Fila[];
const stripe = async (q: string, p: unknown[] = []) => (await b.sqlStripe.query(q, p)) as Fila[];
const error = async (fn: () => Promise<unknown>): Promise<string> => {
  try { await fn(); return ''; } catch (e) { const x = e as { code?: string; message: string }; return `${x.code ?? '?'} ${x.message}`; }
};
const negado = (e: string) => /permission denied/i.test(e);
const planDe = async (negocio: string) => (await b.pg.query<Fila>('SELECT * FROM plan_negocio WHERE negocio_id = $1', [negocio])).rows[0];

const activar = (plan: string, sub = 'sub_A1', sesion = 'cs_A1', negocio = GUERO) =>
  stripe('SELECT stripe_activar_plan($1, $2, $3::uuid, $4, $5, $6) AS r', ['evt_' + sesion, sesion, negocio, plan, 'cus_A1', sub]).then((f) => f[0]!.r as string);
const enDias = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
const prueba = (sesion = 'cs_P1', sub = 'sub_P1', negocio = GUERO, hasta = enDias(14)) =>
  stripe('SELECT stripe_activar_prueba($1, $2, $3::uuid, $4, $5, $6::timestamptz) AS r', ['evt_' + sesion, sesion, negocio, 'cus_P1', sub, hasta]).then((f) => f[0]!.r as string);
const gastar = (n: number, negocio = GUERO) => como(negocio, 'SELECT plan_gastar_creditos($1::uuid, $2::int) AS r', [negocio, n]).then((f) => f[0]!.r as boolean);
const voz = (segundos: number, negocio = GUERO) =>
  como(negocio, 'SELECT * FROM voz_reservar($1::uuid, $2::int)', [negocio, segundos]).then((f) => f[0]!);

beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });
beforeEach(async () => {
  await b.pg.exec('DELETE FROM stripe_procesado; DELETE FROM plan_negocio; DELETE FROM voz_consumo; DELETE FROM voz_consumo_global;');
});

describe('planes finales', () => {
  it('Negocio se activa; "pro_recepcionista" ya no es un plan (PL422 y la base lo rechaza)', async () => {
    expect(await activar('negocio')).toBe('activado');
    expect(await planDe(GUERO)).toMatchObject({ plan: 'negocio', estado: 'activa' });
    expect(await error(() => activar('pro_recepcionista', 'sub_X', 'cs_X'))).toMatch(/^PL422 /);
    expect(await error(() => b.pg.query(`UPDATE plan_negocio SET plan = 'pro_recepcionista'`))).toMatch(/plan_negocio_plan_ck/);
  });

  it('la migración es idempotente y pasa "pro_recepcionista" → "negocio"', async () => {
    await activar('pro');
    await b.pg.exec(`ALTER TABLE plan_negocio DROP CONSTRAINT plan_negocio_plan_ck; UPDATE plan_negocio SET plan = 'pro_recepcionista';`);
    await b.pg.exec(readFileSync(MIGRACION, 'utf8'));
    await b.pg.exec(readFileSync(MIGRACION, 'utf8'));
    expect((await planDe(GUERO))!.plan).toBe('negocio');
  });

  it('topes de créditos por plan: Pro 180 + extra, Negocio 350 + extra', async () => {
    await activar('pro');
    expect(await gastar(181)).toBe(false);
    expect(await gastar(180)).toBe(true);
    await b.pg.exec('DELETE FROM stripe_procesado; DELETE FROM plan_negocio;');
    await activar('negocio');
    expect(await gastar(351)).toBe(false);
    expect(await gastar(350)).toBe(true);
    expect(await como(GUERO, `SELECT plan_agregar_paquete($1::uuid, 'k1', 100) AS r`, [GUERO])).toEqual([{ r: 'agregado' }]);
    expect(await gastar(100)).toBe(true);
    expect(await gastar(1)).toBe(false);
  });
});

describe('prueba de Pro (stripe_activar_prueba)', () => {
  it('solo app_stripe la llama (app_clientes no, ni con sesión)', async () => {
    const q = `SELECT stripe_activar_prueba('evt_z', 'cs_z', $1::uuid, 'cus_z', 'sub_z', now() + interval '14 days')`;
    expect(negado(await error(() => sinSesion(q, [GUERO])))).toBe(true);
    expect(negado(await error(() => como(GUERO, q, [GUERO])))).toBe(true);
    expect(await planDe(GUERO)).toBeUndefined();
  });

  it('activa Pro en "prueba" con tope min(400, 180) = 180 y sin paquetes; repetido no duplica', async () => {
    expect(await prueba()).toBe('activado');
    expect(await prueba()).toBe('repetido');
    expect(await planDe(GUERO)).toMatchObject({ plan: 'pro', estado: 'prueba', creditos_usados: 0 });
    expect((await planDe(GUERO))!.prueba_usada_en).not.toBeNull();
    expect(await gastar(181)).toBe(false);
    expect(await gastar(180)).toBe(true);
    expect(await error(() => como(GUERO, `SELECT plan_agregar_paquete($1::uuid, 'k1', 100)`, [GUERO]))).toMatch(/^PL403 /);
  });

  it('una por negocio: cancelar en la prueba → Gratis y otra prueba ya no entra; Lupita sí puede la suya', async () => {
    await prueba();
    expect((await stripe(`SELECT stripe_bajar_plan('evt_b1', 'sub_P1') AS r`))[0]!.r).toBe('bajado');
    expect(await planDe(GUERO)).toMatchObject({ plan: 'gratis', estado: 'activa', prueba_hasta: null });
    expect(await prueba('cs_P2', 'sub_P2')).toBe('prueba_usada');
    expect((await planDe(GUERO))!.plan).toBe('gratis');
    expect(await prueba('cs_L1', 'sub_L1', LUPITA)).toBe('activado');
  });

  it('no pisa un plan de paga; una suscripción ya cancelada no revive', async () => {
    await activar('negocio');
    expect(await prueba()).toBe('ya_paga');
    expect((await planDe(GUERO))!.plan).toBe('negocio');
    await stripe(`SELECT stripe_bajar_plan('evt_b2', 'sub_L9')`);
    expect(await prueba('cs_L9', 'sub_L9', LUPITA)).toBe('cancelada');
  });

  it('datos raros → PL422 (sin cliente, prueba de más de 14 días, fecha pasada); negocio inexistente → PL404', async () => {
    expect(await error(() => stripe(`SELECT stripe_activar_prueba('evt_q', 'cs_q', $1::uuid, NULL, 'sub_q', now() + interval '14 days')`, [GUERO]))).toMatch(/^PL422 /);
    expect(await error(() => prueba('cs_q2', 'sub_q2', GUERO, enDias(30)))).toMatch(/^PL422 /);
    expect(await error(() => prueba('cs_q3', 'sub_q3', GUERO, enDias(-1)))).toMatch(/^PL422 /);
    expect(await error(() => prueba('cs_q4', 'sub_q4', '10000000-0000-4000-8000-0000000000ff'))).toMatch(/^PL404 /);
    expect(await planDe(GUERO)).toBeUndefined();
  });

  it('pagar el primer mes (reiniciar_mes) → "activa" con 180 + paquetes', async () => {
    await prueba();
    await gastar(50);
    expect((await stripe(`SELECT stripe_reiniciar_mes('evt_m1', 'sub_P1') AS r`))[0]!.r).toBe('reiniciado');
    expect(await planDe(GUERO)).toMatchObject({ plan: 'pro', estado: 'activa', prueba_hasta: null, creditos_usados: 0 });
    expect(await como(GUERO, `SELECT plan_agregar_paquete($1::uuid, 'k2', 100) AS r`, [GUERO])).toEqual([{ r: 'agregado' }]);
  });

  it('la base no deja un estado "prueba" que no sea de Pro', async () => {
    await activar('negocio');
    expect(await error(() => b.pg.query(`UPDATE plan_negocio SET estado = 'prueba', prueba_hasta = now(), prueba_usada_en = now()`))).toMatch(/plan_negocio_estado_ck/);
  });
});

describe('voz gratis (voz_reservar)', () => {
  it('Gratis: 180 s (3 min) al día por negocio; pasarse no cuenta nada', async () => {
    expect(await voz(120)).toMatchObject({ permitido: true, motivo: 'ok', segundos_hoy: 120, tope_hoy: 180 });
    expect(await voz(61)).toMatchObject({ permitido: false, motivo: 'tope_negocio', segundos_hoy: 120 });
    expect(await voz(60)).toMatchObject({ permitido: true, segundos_hoy: 180 });
    expect(await voz(1)).toMatchObject({ permitido: false, motivo: 'tope_negocio' });
    const g = (await b.pg.query<Fila>('SELECT segundos FROM voz_consumo_global')).rows[0]!;
    expect(g.segundos).toBe(180);
  });

  it('aislamiento: lo que gasta El Güero no le quita a Lupita, y nadie ve lo del otro', async () => {
    await voz(120, GUERO);
    await voz(60, GUERO);
    expect(await voz(120, LUPITA)).toMatchObject({ permitido: true, segundos_hoy: 120 });
    expect((await como(LUPITA, 'SELECT negocio_id, segundos FROM voz_consumo')).map((f) => f.negocio_id)).toEqual([LUPITA]);
    expect(await sinSesion('SELECT * FROM voz_consumo')).toEqual([]);
    expect(negado(await error(() => como(GUERO, 'SELECT * FROM voz_consumo_global')))).toBe(true);
  });

  it('de paga: sin tope por negocio (pero sí el global)', async () => {
    await activar('pro');
    for (let i = 0; i < 5; i++) expect((await voz(120)).permitido).toBe(true);
    expect(await voz(120)).toMatchObject({ permitido: true, segundos_hoy: 720, tope_hoy: null });
  });

  it('tope global del día (12,840 s): al llegar, nadie más usa Whisper', async () => {
    await activar('pro');
    await b.pg.query(`INSERT INTO voz_consumo_global (dia, segundos) VALUES ((now() AT TIME ZONE 'America/Mexico_City')::date, 12800)`);
    expect(await voz(40)).toMatchObject({ permitido: true });
    expect(await voz(1)).toMatchObject({ permitido: false, motivo: 'tope_global' });
    expect(await voz(1, LUPITA)).toMatchObject({ permitido: false, motivo: 'tope_global' });
    expect((await b.pg.query<Fila>('SELECT segundos FROM voz_consumo_global')).rows[0]!.segundos).toBe(12_840);
  });

  it('sin carrera: 10 pedidos de 30 s a la vez en Gratis → solo 6 pasan (180 s)', async () => {
    const r = await Promise.all(Array.from({ length: 10 }, () => voz(30)));
    expect(r.filter((x) => x.permitido)).toHaveLength(6);
    expect((await b.pg.query<Fila>('SELECT segundos FROM voz_consumo WHERE negocio_id = $1', [GUERO])).rows[0]!.segundos).toBe(180);
  });

  it('amarrada a la sesión: otro negocio o sin sesión → PL403; segundos raros → PL422; la app no escribe las tablas', async () => {
    expect(await error(() => como(LUPITA, 'SELECT * FROM voz_reservar($1::uuid, 10)', [GUERO]))).toMatch(/^PL403 /);
    expect(await error(() => sinSesion('SELECT * FROM voz_reservar($1::uuid, 10)', [GUERO]))).toMatch(/^PL403 /);
    expect(await error(() => voz(0))).toMatch(/^PL422 /);
    expect(await error(() => voz(121))).toMatch(/^PL422 /);
    expect(negado(await error(() => como(GUERO, `INSERT INTO voz_consumo (negocio_id, dia, segundos) VALUES ($1, current_date, 0)`, [GUERO])))).toBe(true);
    expect(negado(await error(() => como(GUERO, `UPDATE voz_consumo SET segundos = 0`)))).toBe(true);
    expect(negado(await error(() => stripe('SELECT * FROM voz_reservar($1::uuid, 10)', [GUERO])))).toBe(true);
  });
});
