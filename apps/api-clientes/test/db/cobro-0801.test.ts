// T-033 · 0801_cobro_conexiones_historial.sql sin red (PGlite), como app_clientes con RLS.
// DINERO y PERMISOS: la app no escribe el plan; el cliente de Stripe no se pisa; el webhook es idempotente y no aplica
// eventos viejos; A no ve el plan, las conexiones ni el historial de B; el historial no se borra ni se edita;
// deshacer solo lo propio y una vez.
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
const desde = (cliente: string, sub: string | null, plan: string | null, estado: string, evento: string, creado: string | null = null, hasta: string | null = null) =>
  sinSesion('SELECT plan_desde_stripe($1, $2, $3, $4, $5, $6, $7) AS r', [cliente, sub, plan, estado, hasta, evento, creado]).then((f) => f[0]!.r as string);
const planDe = async (negocio: string) => (await b.pg.query<Fila>('SELECT * FROM negocio_plan WHERE negocio_id = $1', [negocio])).rows[0];

beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });
beforeEach(async () => { await b.pg.exec('DELETE FROM stripe_evento; DELETE FROM negocio_plan; DELETE FROM conexion; DELETE FROM historial;'); });

describe('plan del negocio', () => {
  it('la app no puede escribir negocio_plan directo (ni insertar, ni subir a pro, ni borrar)', async () => {
    expect(negado(await error(() => como(GUERO, `INSERT INTO negocio_plan (negocio_id, plan) VALUES ($1, 'pro')`, [GUERO])))).toBe(true);
    await como(GUERO, 'SELECT plan_guardar_cliente_stripe($1)', ['cus_Guero1']);
    expect(negado(await error(() => como(GUERO, `UPDATE negocio_plan SET plan = 'pro'`)))).toBe(true);
    expect(negado(await error(() => como(GUERO, `DELETE FROM negocio_plan`)))).toBe(true);
    expect(negado(await error(() => sinSesion(`SELECT * FROM stripe_evento`)))).toBe(true);
    expect((await planDe(GUERO))!.plan).toBe('gratis');
  });

  it('plan_guardar_cliente_stripe: sin sesión falla; guarda una vez y nunca pisa el que ya estaba', async () => {
    expect(await error(() => sinSesion('SELECT plan_guardar_cliente_stripe($1)', ['cus_X1']))).toMatch(/^PL401 /);
    expect((await como(GUERO, 'SELECT plan_guardar_cliente_stripe($1) AS c', ['cus_Guero1']))[0]!.c).toBe('cus_Guero1');
    expect((await como(GUERO, 'SELECT plan_guardar_cliente_stripe($1) AS c', ['cus_Otro2']))[0]!.c).toBe('cus_Guero1');
    expect((await planDe(GUERO))!.stripe_cliente_id).toBe('cus_Guero1');
    expect(await error(() => como(GUERO, 'SELECT plan_guardar_cliente_stripe($1)', ['no-es-cus']))).toMatch(/^PL422 /);
    // El mismo cliente de Stripe no puede quedar en dos negocios.
    expect(await error(() => como(LUPITA, 'SELECT plan_guardar_cliente_stripe($1)', ['cus_Guero1']))).toMatch(/^23505 /);
  });

  it('plan_desde_stripe aplica, es idempotente por evento y no aplica uno viejo', async () => {
    await como(GUERO, 'SELECT plan_guardar_cliente_stripe($1)', ['cus_Guero1']);
    expect(await como(GUERO, 'SELECT plan_efectivo() AS p')).toEqual([{ p: 'gratis' }]);
    expect(await desde('cus_Guero1', 'sub_A1', 'pro', 'activa', 'evt_1', '2026-12-01T10:00:00Z')).toBe('aplicado');
    expect(await como(GUERO, 'SELECT plan_efectivo() AS p')).toEqual([{ p: 'pro' }]);
    expect(await desde('cus_Guero1', 'sub_A1', 'pro', 'activa', 'evt_1', '2026-12-01T10:00:00Z')).toBe('repetido');
    expect(Number((await b.pg.query<Fila>('SELECT count(*) c FROM stripe_evento')).rows[0]!.c)).toBe(1);
    // Llega tarde uno más viejo que dice "pendiente": se anota y no cambia nada.
    expect(await desde('cus_Guero1', 'sub_A1', null, 'pendiente', 'evt_0', '2026-12-01T09:00:00Z')).toBe('viejo');
    expect((await planDe(GUERO))!.estado).toBe('activa');
    // Lupita no ve el plan de El Güero; sin sesión, plan_efectivo = gratis.
    expect(await como(LUPITA, 'SELECT * FROM negocio_plan')).toEqual([]);
    expect(await sinSesion('SELECT * FROM negocio_plan')).toEqual([]);
    expect(await sinSesion('SELECT plan_efectivo() AS p')).toEqual([{ p: 'gratis' }]);
  });

  it('cancelar vuelve a gratis; cancelar una suscripción vieja no toca la vigente; cliente desconocido no se anota', async () => {
    await como(GUERO, 'SELECT plan_guardar_cliente_stripe($1)', ['cus_Guero1']);
    await desde('cus_Guero1', 'sub_Nueva', 'recepcionista', 'activa', 'evt_10', '2026-12-02T10:00:00Z');
    expect(await desde('cus_Guero1', 'sub_Vieja', null, 'cancelada', 'evt_11', '2026-12-02T11:00:00Z')).toBe('otra_suscripcion');
    expect(await como(GUERO, 'SELECT plan_efectivo() AS p')).toEqual([{ p: 'recepcionista' }]);
    expect(await desde('cus_Guero1', 'sub_Nueva', 'recepcionista', 'cancelada', 'evt_12', '2026-12-02T12:00:00Z')).toBe('aplicado');
    expect((await planDe(GUERO))!.plan).toBe('gratis');
    expect(await desde('cus_Nadie', 'sub_X', 'pro', 'activa', 'evt_13')).toBe('sin_negocio');
    expect(Number((await b.pg.query<Fila>(`SELECT count(*) c FROM stripe_evento WHERE id = 'evt_13'`)).rows[0]!.c)).toBe(0);
    expect(await error(() => desde('cus_Guero1', 'sub_Nueva', 'oro', 'activa', 'evt_14'))).toMatch(/^PL422 /);
  });

  it('vencido no cuenta como pro', async () => {
    await como(GUERO, 'SELECT plan_guardar_cliente_stripe($1)', ['cus_Guero1']);
    await desde('cus_Guero1', 'sub_A1', 'pro', 'activa', 'evt_20', null, '2020-01-01T00:00:00Z');
    expect(await como(GUERO, 'SELECT plan_efectivo() AS p')).toEqual([{ p: 'gratis' }]);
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
