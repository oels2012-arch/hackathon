// T-020 · 0202_reservas_llave.sql: la llave de intento hace que reintentar no aparte dos citas.
// Base local PGlite: la app corre como app_clientes (b.sql); preparar datos como dueño (b.pg).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { archivos } from '../../../../db/migrar.mjs';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { GUERO, LUPITA } from '../apoyo';

const ZONA = 'America/Mexico_City';
const G = 'el-guero-barberia';
const L = 'unas-lupita';
const SC = '40000000-0000-4000-8000-000000000001'; // Corte 30 min
const SB = '40000000-0000-4000-8000-000000000002'; // Barba
const BETO = '20000000-0000-4000-8000-000000000001';
const TONO = '20000000-0000-4000-8000-000000000002';
const MEMO = '20000000-0000-4000-8000-000000000003';
const L_SERVICIO = '40000000-0000-4000-8000-000000000201';

type Fila = Record<string, any>;
let b: BaseLocal;

const app = async (q: string, p: unknown[] = []) => (await b.sql.query(q, p)) as Fila[];
const dueno = async (q: string, p: unknown[] = []) => (await b.pg.query<Fila>(q, p)).rows;
const err = async (fn: () => Promise<unknown>) => {
  try { await fn(); return null; } catch (e) { return e as { code?: string }; }
};
/** Lunes de dentro de dos semanas + d días, a las h hora local (nunca domingo ni pasado). */
const slot = async (d: number, h: number) =>
  (await dueno(`SELECT ((date_trunc('week', now() AT TIME ZONE '${ZONA}') + make_interval(days => 14 + $1, mins => $2)) AT TIME ZONE '${ZONA}') AS x`,
    [d, Math.round(h * 60)]))[0]!.x as Date;
const conLlave = (slug: string, persona: string | null, inicio: Date, llave: string | null, tel = '3311110000', servicio = SC) =>
  app(`SELECT * FROM reservar_publico_llave($1,$2,$3,$4,$5,$6,$7)`, [slug, servicio, persona, inicio, 'Ana', tel, llave]).then((r) => r[0]!);
const citasDe = async (negocio: string, llave: string) =>
  (await dueno(`SELECT count(*)::int n FROM cita WHERE negocio_id = $1 AND llave_intento = $2`, [negocio, llave]))[0]!.n as number;

beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });

describe('0202 llave de intento', () => {
  it('se aplica después de 0201 y es idempotente', async () => {
    expect(b.aplicadas.indexOf('migraciones/0202_reservas_llave.sql')).toBeGreaterThan(b.aplicadas.indexOf('migraciones/0201_reservas.sql'));
    await b.pg.exec(archivos('migraciones').find((a) => a.nombre === 'migraciones/0202_reservas_llave.sql')!.sql);
    // 0201 se puede volver a correr y no deja llamadas ambiguas.
    await b.pg.exec(archivos('migraciones').find((a) => a.nombre === 'migraciones/0201_reservas.sql')!.sql);
    const r = await conLlave(G, TONO, await slot(0, 18), crypto.randomUUID(), '3311110099');
    expect(r.repetida).toBe(false);
  });

  it('misma llave 2 veces seguidas: 1 sola cita y la misma respuesta (con la misma liga)', async () => {
    const k = crypto.randomUUID();
    const t = await slot(0, 10);
    const a = await conLlave(G, TONO, t, k);
    const b2 = await conLlave(G, TONO, t, k);
    expect(a.repetida).toBe(false);
    expect(b2.repetida).toBe(true);
    const { repetida: _x, ...ra } = a; const { repetida: _y, ...rb } = b2;
    expect(rb).toEqual(ra);
    expect(rb.token_cancelar.length).toBeGreaterThanOrEqual(32);
    expect(await citasDe(GUERO, k)).toBe(1);
  });

  it('misma llave 2 veces a la vez: 1 sola cita', async () => {
    const k = crypto.randomUUID();
    const t = await slot(0, 11);
    const [x, y] = await Promise.all([conLlave(G, null, t, k), conLlave(G, null, t, k)]);
    expect(x.cita_id).toBe(y.cita_id);
    expect([x.repetida, y.repetida].sort()).toEqual([false, true]);
    expect(await citasDe(GUERO, k)).toBe(1);
  });

  it('"con quien sea" reintentado con la misma llave no aparta con otro barbero', async () => {
    const k = crypto.randomUUID();
    const t = await slot(0, 12);
    const a = await conLlave(G, null, t, k);
    expect(a.persona_id).toBe(BETO);
    const b2 = await conLlave(G, null, t, k);
    expect(b2.persona_id).toBe(BETO);
    expect(b2.cita_id).toBe(a.cita_id);
    const n = (await dueno(`SELECT count(*)::int n FROM cita WHERE negocio_id = $1 AND inicio = $2 AND estado = 'confirmada'`, [GUERO, t]))[0]!.n;
    expect(n).toBe(1); // Memo y Toño siguen libres a esa hora
  });

  it('llaves distintas, misma hora y persona: la segunda da RS409', async () => {
    const t = await slot(0, 13);
    await conLlave(G, MEMO, t, crypto.randomUUID(), '3311110001');
    expect((await err(() => conLlave(G, MEMO, t, crypto.randomUUID(), '3311110002')))?.code).toBe('RS409');
  });

  it('la misma llave en otro negocio no choca', async () => {
    const k = crypto.randomUUID();
    const a = await conLlave(G, TONO, await slot(1, 12), k);
    const l = await conLlave(L, null, await slot(1, 12), k, '3311110003', L_SERVICIO);
    expect(l.repetida).toBe(false);
    expect(l.cita_id).not.toBe(a.cita_id);
    expect(await citasDe(GUERO, k)).toBe(1);
    expect(await citasDe(LUPITA, k)).toBe(1);
  });

  it('sin llave: igual que hoy (cada llamada crea su cita; repetir la hora da RS409)', async () => {
    const t = await slot(1, 15);
    const a = await conLlave(G, TONO, t, null, '3311110004');
    expect(a.repetida).toBe(false);
    expect((await err(() => conLlave(G, TONO, t, null, '3311110004')))?.code).toBe('RS409');
    const c = (await dueno(`SELECT llave_intento FROM cita WHERE id = $1`, [a.cita_id]))[0]!;
    expect(c.llave_intento).toBeNull();
  });

  it('la llave usada para otra cita (otra hora, servicio o persona) da RS006', async () => {
    const k = crypto.randomUUID();
    const t = await slot(2, 10);
    await conLlave(G, TONO, t, k, '3311110005');
    const otra = await slot(2, 11);
    expect((await err(() => conLlave(G, TONO, otra, k, '3311110005')))?.code).toBe('RS006');
    expect((await err(() => conLlave(G, TONO, t, k, '3311110005', SB)))?.code).toBe('RS006');
    expect((await err(() => conLlave(G, MEMO, t, k, '3311110005')))?.code).toBe('RS006');
    // "Con quien sea" acepta la persona que ya quedó.
    expect((await conLlave(G, null, t, k, '3311110005')).repetida).toBe(true);
  });

  it('el índice único es el respaldo: no se puede repetir (negocio, llave) a mano', async () => {
    const k = crypto.randomUUID();
    await conLlave(G, TONO, await slot(2, 14), k, '3311110006');
    const e = await err(() => dueno(`UPDATE cita SET llave_intento = $1 WHERE id = (SELECT id FROM cita WHERE negocio_id = $2 AND llave_intento IS NULL LIMIT 1)`, [k, GUERO]));
    expect(e?.code).toBe('23505');
  });

  it('la llave queda fuera de lo público y restaura app.negocio_id', async () => {
    const t = (await slot(3, 16)).toISOString();
    const [, v] = await b.sql.transaction((tx) => [
      tx`SELECT * FROM reservar_publico_llave(${G}, ${SC}, ${MEMO}, ${t}, 'Gus', '3311110007', ${crypto.randomUUID()})`,
      tx`SELECT current_setting('app.negocio_id', true) v`,
    ]);
    expect((v as Fila[])[0]!.v ?? '').toBe('');
    const o = await app(`SELECT * FROM ocupado_publico($1, now(), now() + interval '60 days') LIMIT 1`, [G]);
    expect(Object.keys(o[0]!).sort().join()).toBe('fin,inicio,persona_id');
  });

  it('PUBLIC sin EXECUTE; slug inexistente → RS404', async () => {
    const acl = (await dueno(`SELECT proacl::text a FROM pg_proc WHERE proname = 'reservar_publico_llave'`))[0]!.a as string;
    expect(acl).toContain('app_clientes=X');
    expect(acl).not.toMatch(/(^|[{,])=X/);
    expect((await err(() => conLlave('no-existe', null, new Date(Date.now() + 9 * 864e5), crypto.randomUUID())))?.code).toBe('RS404');
  });
});
