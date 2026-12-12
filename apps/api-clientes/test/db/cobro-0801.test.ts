// T-033 · 0801_cobro_conexiones_historial.sql sin red (PGlite), como app_clientes con RLS.
// DINERO y PERMISOS: la app no escribe el plan ni puede llamar las funciones de Stripe (solo app_stripe); créditos y
// paquete amarrados a la sesión; idempotencia y orden; A no ve el plan, las conexiones ni el historial de B; el historial
// no se borra ni se edita; deshacer solo lo propio y una vez.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { GUERO, LUPITA } from '../apoyo';

type Fila = Record<string, any>;
let b: BaseLocal;

/** Como app_clientes SIN negocio fijado (lo que hace el webhook con sinSesion). */
const sinSesion = async (q: string, p: unknown[] = []) => (await b.sql.query(q, p)) as Fila[];
/** Como app_clientes con el negocio de la sesión. Devuelve las filas de la última consulta. */
const como = async (negocio: string, q: string, p: unknown[] = []) =>
  ((await consultarComoNegocio(b.sql, negocio, (sql) => [sql.query(q, p)])).at(-1) ?? []) as Fila[];
const error = async (fn: () => Promise<unknown>): Promise<string> => {
  try { await fn(); return ''; } catch (e) { const x = e as { code?: string; message: string }; return `${x.code ?? '?'} ${x.message}`; }
};
const negado = (e: string) => /permission denied/i.test(e);
/** Como el rol app_stripe (lo que usa el webhook). */
const stripe = async (q: string, p: unknown[] = []) => (await b.sqlStripe.query(q, p)) as Fila[];
const activar = (evento = 'evt_1', sesion = 'cs_A1', negocio = GUERO, plan = 'pro', sub = 'sub_A1') =>
  stripe('SELECT stripe_activar_plan($1, $2, $3::uuid, $4, $5, $6) AS r', [evento, sesion, negocio, plan, 'cus_A1', sub]).then((f) => f[0]!.r as string);
const baja = (evento: string, sub: string) => stripe('SELECT stripe_bajar_plan($1, $2) AS r', [evento, sub]).then((f) => f[0]!.r as string);
const planDe = async (negocio: string) => (await b.pg.query<Fila>('SELECT * FROM plan_negocio WHERE negocio_id = $1', [negocio])).rows[0];

beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });
beforeEach(async () => { await b.pg.exec('DELETE FROM stripe_procesado; DELETE FROM plan_negocio; DELETE FROM conexion; DELETE FROM historial;'); });

describe('plan del negocio (modelo T-032, endurecido)', () => {
  it('app_clientes no escribe plan_negocio ni ve stripe_procesado', async () => {
    expect(negado(await error(() => como(GUERO, `INSERT INTO plan_negocio (negocio_id, plan) VALUES ($1, 'pro')`, [GUERO])))).toBe(true);
    await activar();
    expect(negado(await error(() => como(GUERO, `UPDATE plan_negocio SET plan = 'pro_recepcionista'`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `UPDATE plan_negocio SET creditos_extra = 9999`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `DELETE FROM plan_negocio`)))).toBe(true);
    expect(negado(await error(() => sinSesion(`SELECT * FROM stripe_procesado`)))).toBe(true);
  });

  it('BLOQUEANTE: app_clientes NO puede llamar stripe_activar_plan / stripe_bajar_plan / stripe_reiniciar_mes', async () => {
    const llamadas = [
      [`SELECT stripe_activar_plan('evt_x', 'cs_x', $1::uuid, 'pro', 'cus_x', 'sub_x')`, [GUERO]],
      [`SELECT stripe_bajar_plan('evt_y', 'sub_x')`, []],
      [`SELECT stripe_reiniciar_mes('evt_z', 'sub_x')`, []],
    ] as const;
    for (const [q, p] of llamadas) {
      expect(negado(await error(() => sinSesion(q, [...p])))).toBe(true);
      expect(negado(await error(() => como(GUERO, q, [...p])))).toBe(true);
    }
    expect(await planDe(GUERO)).toBeUndefined();
  });

  it('app_stripe solo llama sus funciones: no lee tablas ni gasta créditos', async () => {
    expect(negado(await error(() => stripe('SELECT * FROM plan_negocio')))).toBe(true);
    expect(negado(await error(() => stripe('SELECT * FROM cliente')))).toBe(true);
    expect(negado(await error(() => stripe('SELECT plan_gastar_creditos($1::uuid, 1)', [GUERO])))).toBe(true);
  });

  it('activar: idempotente por sesión de pago; datos raros → PL422; negocio inexistente → PL404', async () => {
    expect(await activar()).toBe('activado');
    expect(await activar('evt_2')).toBe('repetido');
    expect((await planDe(GUERO))!.plan).toBe('pro');
    expect(await error(() => activar('evt_3', 'cs_otra', GUERO, 'oro'))).toMatch(/^PL422 /);
    expect(await error(() => activar('evt_4', 'no-es-cs'))).toMatch(/^PL422 /);
    expect(await error(() => activar('evt_5', 'cs_otra2', '10000000-0000-4000-8000-0000000000ff'))).toMatch(/^PL404 /);
  });

  it('bajar: solo la suscripción vigente; repetido no duplica; una baja temprana no deja revivir', async () => {
    await activar();
    expect(await baja('evt_b0', 'sub_Vieja')).toBe('sin_cambio');
    expect((await planDe(GUERO))!.plan).toBe('pro');
    expect(await baja('evt_b1', 'sub_A1')).toBe('bajado');
    expect(await baja('evt_b1', 'sub_A1')).toBe('repetido');
    expect((await planDe(GUERO))!.plan).toBe('gratis');
    // La baja de sub_B llega ANTES que su activación: la activación tardía no la revive.
    expect(await baja('evt_b2', 'sub_B')).toBe('sin_cambio');
    expect(await activar('evt_tarde', 'cs_B', GUERO, 'pro', 'sub_B')).toBe('cancelada');
    expect((await planDe(GUERO))!.plan).toBe('gratis');
  });

  it('créditos y paquete: amarrados al negocio de la SESIÓN (otro uuid o sin sesión → PL403)', async () => {
    await activar();
    expect(await como(GUERO, 'SELECT plan_gastar_creditos($1::uuid, 10) AS r', [GUERO])).toEqual([{ r: true }]);
    expect(await error(() => como(LUPITA, 'SELECT plan_gastar_creditos($1::uuid, 10)', [GUERO]))).toMatch(/^PL403 /);
    expect(await error(() => sinSesion('SELECT plan_gastar_creditos($1::uuid, 10)', [GUERO]))).toMatch(/^PL403 /);
    expect(await error(() => como(LUPITA, `SELECT plan_agregar_paquete($1::uuid, 'k1', 100)`, [GUERO]))).toMatch(/^PL403 /);
    expect(await error(() => como(LUPITA, `SELECT plan_agregar_paquete($1::uuid, 'k1', 100)`, [LUPITA]))).toMatch(/^PL403 /); // Lupita es gratis
    expect(await error(() => como(GUERO, `SELECT plan_agregar_paquete($1::uuid, 'k1', 5000)`, [GUERO]))).toMatch(/^PL422 /);
    expect(await como(GUERO, `SELECT plan_agregar_paquete($1::uuid, 'k1', 100) AS r`, [GUERO])).toEqual([{ r: 'agregado' }]);
    expect(await como(GUERO, `SELECT plan_agregar_paquete($1::uuid, 'k1', 100) AS r`, [GUERO])).toEqual([{ r: 'repetido' }]);
    expect((await planDe(GUERO))).toMatchObject({ creditos_usados: 10, creditos_extra: 100 });
    // Tope: 180 + 100.
    expect(await como(GUERO, 'SELECT plan_gastar_creditos($1::uuid, 271) AS r', [GUERO])).toEqual([{ r: false }]);
    expect(await stripe(`SELECT stripe_reiniciar_mes('evt_mes', 'sub_A1') AS r`)).toEqual([{ r: 'reiniciado' }]);
    expect(await stripe(`SELECT stripe_reiniciar_mes('evt_mes', 'sub_A1') AS r`)).toEqual([{ r: 'repetido' }]);
    expect((await planDe(GUERO))).toMatchObject({ creditos_usados: 0, creditos_extra: 0 });
  });

  it('A no ve el plan de B; sin sesión no ve nada', async () => {
    await activar();
    expect(await como(LUPITA, 'SELECT * FROM plan_negocio')).toEqual([]);
    expect(await sinSesion('SELECT * FROM plan_negocio')).toEqual([]);
    expect(await como(GUERO, 'SELECT plan FROM plan_negocio')).toEqual([{ plan: 'pro' }]);
  });
});

describe('conexiones', () => {
  it('cada negocio ve y guarda solo lo suyo; sin sesión nada; sin DELETE ni cambio de negocio/app', async () => {
    await como(GUERO, `INSERT INTO conexion (negocio_id, app, estado, cuenta_id) VALUES ($1, 'whatsapp', 'conectando', 'ca_1')
      ON CONFLICT (negocio_id, app) DO UPDATE SET estado = EXCLUDED.estado, cuenta_id = EXCLUDED.cuenta_id, desde = EXCLUDED.desde, actualizado = now()`, [GUERO]);
    await como(GUERO, `INSERT INTO conexion (negocio_id, app, estado, cuenta_id) VALUES ($1, 'whatsapp', 'conectado', 'ca_1')
      ON CONFLICT (negocio_id, app) DO UPDATE SET estado = EXCLUDED.estado, cuenta_id = EXCLUDED.cuenta_id, desde = EXCLUDED.desde, actualizado = now()`, [GUERO]);
    expect(await como(GUERO, 'SELECT app, estado FROM conexion')).toEqual([{ app: 'whatsapp', estado: 'conectado' }]);
    expect(await como(LUPITA, 'SELECT * FROM conexion')).toEqual([]);
    expect(await sinSesion('SELECT * FROM conexion')).toEqual([]);
    expect(await error(() => como(LUPITA, `INSERT INTO conexion (negocio_id, app, estado) VALUES ($1, 'instagram', 'conectado')`, [GUERO]))).toMatch(/row-level security/i);
    expect(await error(() => sinSesion(`INSERT INTO conexion (negocio_id, app, estado) VALUES ($1, 'instagram', 'conectado')`, [GUERO]))).toMatch(/row-level security/i);
    expect(negado(await error(() => como(GUERO, 'DELETE FROM conexion')))).toBe(true);
    expect(negado(await error(() => como(GUERO, `UPDATE conexion SET app = 'instagram'`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `UPDATE conexion SET negocio_id = $1`, [LUPITA])))).toBe(true);
  });
});

describe('historial', () => {
  const anotar = (negocio: string, antes: unknown, despues: unknown) =>
    como(negocio, `INSERT INTO historial (quien, canal, entidad, entidad_id, accion, antes, despues)
      VALUES ('dueño', 'voz', 'cita', 'c1', 'reagendar', $1::jsonb, $2::jsonb) RETURNING id, negocio_id, creado`, [JSON.stringify(antes), JSON.stringify(despues)])
      .then((f) => f[0]!);

  it('anota con el negocio y la hora de la base; la app no pone creado ni borra ni edita antes/después', async () => {
    const h = await anotar(GUERO, { hora: '16:00' }, { hora: '18:00' });
    expect(h.negocio_id).toBe(GUERO);
    expect(negado(await error(() => como(GUERO, `INSERT INTO historial (quien, canal, entidad, accion, creado) VALUES ('x', 'clic', 'cita', 'crear', '2000-01-01')`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `UPDATE historial SET antes = '{}'::jsonb`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `UPDATE historial SET deshecho_en = now()`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `DELETE FROM historial`)))).toBe(true);
    expect(await error(() => como(GUERO, `INSERT INTO historial (negocio_id, quien, canal, entidad, accion) VALUES ($1, 'x', 'clic', 'cita', 'crear')`, [LUPITA]))).toMatch(/row-level security/i);
    expect(await error(() => sinSesion(`INSERT INTO historial (quien, canal, entidad, accion) VALUES ('x', 'clic', 'cita', 'crear')`))).not.toBe('');
    expect(await como(LUPITA, 'SELECT * FROM historial')).toEqual([]);
    expect(await sinSesion('SELECT * FROM historial')).toEqual([]);
  });

  it('tamaño máximo de antes/después', async () => {
    expect(await error(() => anotar(GUERO, { x: 'a'.repeat(9000) }, null))).toMatch(/historial_antes_ck/);
  });

  it('deshacer: solo lo propio, una vez, devuelve el antes y anota la vuelta', async () => {
    const h = await anotar(GUERO, { hora: '16:00' }, { hora: '18:00' });
    expect(await error(() => como(LUPITA, 'SELECT * FROM historial_deshacer($1)', [h.id]))).toMatch(/^HI404 /);
    expect(await error(() => sinSesion('SELECT * FROM historial_deshacer($1)', [h.id]))).toMatch(/^HI404 /);
    const [d] = await como(GUERO, 'SELECT * FROM historial_deshacer($1, $2, $3)', [h.id, 'dueño', 'clic']);
    expect(d).toMatchObject({ entidad: 'cita', entidad_id: 'c1', accion: 'reagendar', antes: { hora: '16:00' } });
    const filas = await como(GUERO, 'SELECT id, accion, antes, despues, deshecho_en, deshecho_por_id FROM historial ORDER BY creado, accion');
    expect(filas).toHaveLength(2);
    const vuelta = filas.find((f) => f.accion === 'deshacer')!;
    expect(vuelta).toMatchObject({ antes: { hora: '18:00' }, despues: { hora: '16:00' } });
    expect(filas.find((f) => f.id === h.id)!.deshecho_por_id).toBe(vuelta.id);
    expect(await error(() => como(GUERO, 'SELECT * FROM historial_deshacer($1)', [h.id]))).toMatch(/^HI409 /);
  });
});
