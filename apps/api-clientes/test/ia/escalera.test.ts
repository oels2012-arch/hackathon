// T-012 tareas 2 y 3: migración 0701 (escalera, tope, bitácora) y lectura de la escalera con caché y respaldo.
// R5 tabla · R7 escalera por defecto = semilla · R8 cambio de fila visible en < 1 min sin desplegar.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { CACHE_ESCALERA_MS, ESCALERA_POR_DEFECTO, leerEscalera, limpiarCacheEscalera } from '../../src/base/ia-escalera';
import type { SqlNeon } from '../../src/base/puertos';

let b: BaseLocal;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  b = await crearBaseLocal();
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});
beforeEach(() => limpiarCacheEscalera());

describe('migración 0701_ia', () => {
  it('se aplica después de 0601 y crea las tres tablas', async () => {
    expect(b.aplicadas.indexOf('migraciones/0701_ia.sql')).toBeGreaterThan(b.aplicadas.indexOf('migraciones/0601_candado_negocio.sql'));
    const t = (await b.pg.query<{ t: string }>(`select table_name t from information_schema.tables where table_name like 'ia\\_%' order by 1`)).rows;
    expect(t.map((x) => x.t)).toEqual(['ia_ejecucion', 'ia_escalera', 'ia_tope']);
  });

  it('semilla: la escalera de la tabla es la misma que la del código (R7)', async () => {
    const filas = (await b.pg.query<{ tarea: string; escalon: string; modelos: string[] }>('select tarea, escalon, modelos from ia_escalera order by tarea')).rows;
    expect(Object.fromEntries(filas.map((f) => [f.tarea, { tarea: f.tarea, escalon: f.escalon, modelos: f.modelos }]))).toEqual(ESCALERA_POR_DEFECTO);
  });

  it('semilla de topes: asistente $10/mes, lector $5/mes, $0.50 por negocio al día', async () => {
    const filas = (await b.pg.query('select producto, limite_usd_mes, limite_usd_dia_negocio from ia_tope order by producto')).rows;
    expect(filas).toEqual([
      { producto: 'asistente', limite_usd_mes: '10.00', limite_usd_dia_negocio: '0.5000' },
      { producto: 'lector', limite_usd_mes: '5.00', limite_usd_dia_negocio: '0.5000' },
    ]);
  });

  it('CHECKs: escalón, 1–4 modelos, nombres exactos sin espacios ni alias', async () => {
    const mal = [
      `insert into ia_escalera values ('x', 'carisimo', array['a/b'])`,
      `insert into ia_escalera values ('x', 'medio', array[]::text[])`,
      `insert into ia_escalera values ('x', 'medio', array['a/b','a/c','a/d','a/e','a/f'])`,
      `insert into ia_escalera values ('x', 'medio', array['~anthropic/claude-latest'])`,
      `insert into ia_escalera values ('x', 'medio', array['un modelo con espacios'])`,
      `insert into ia_tope values ('otro', 1, null)`,
      `insert into ia_tope values ('asistente', -1, null) on conflict (producto) do update set limite_usd_mes = -1`,
    ];
    for (const s of mal) await expect(b.pg.query(s), s).rejects.toThrow(/check constraint|violates/i);
  });

  it('la app (app_clientes) solo LEE escalera y tope', async () => {
    expect(((await b.sql`select count(*)::int n from ia_escalera`) as { n: number }[])[0]?.n).toBe(2);
    await expect(b.sql`update ia_escalera set escalon = 'potente'`).rejects.toThrow(/permission denied/i);
    await expect(b.sql`update ia_tope set limite_usd_mes = 1000`).rejects.toThrow(/permission denied/i);
    await expect(b.sql`insert into ia_tope values ('lector', 1, null)`).rejects.toThrow(/permission denied/i);
  });

  it('volver a correr la migración no duplica la semilla ni pisa lo cambiado a mano', async () => {
    await b.pg.query(`update ia_tope set limite_usd_mes = 7 where producto = 'lector'`);
    const sql = (await import('node:fs')).readFileSync(new URL('../../../../db/clientes/migraciones/0701_ia.sql', import.meta.url), 'utf8');
    await b.pg.exec(sql);
    expect((await b.pg.query('select count(*)::int n from ia_escalera')).rows[0]).toEqual({ n: 2 });
    expect((await b.pg.query(`select limite_usd_mes from ia_tope where producto = 'lector'`)).rows[0]).toEqual({ limite_usd_mes: '7.00' });
    await b.pg.query(`update ia_tope set limite_usd_mes = 5 where producto = 'lector'`);
  });
});

describe('leerEscalera (R5, R7, R8)', () => {
  it('lee de la tabla: escalón y modelos en orden', async () => {
    expect(await leerEscalera(b.sql, 'lector_foto')).toEqual({ ...ESCALERA_POR_DEFECTO.lector_foto, origen: 'tabla' });
    expect(await leerEscalera(b.sql, 'asistente')).toMatchObject({ escalon: 'medio', modelos: ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'anthropic/claude-sonnet-5.5'] });
  });

  it('R8: Eddy cambia una fila → se usa en menos de 1 minuto, sin desplegar', async () => {
    let t = 1_000_000;
    const ahora = () => t;
    expect((await leerEscalera(b.sql, 'lector_foto', { ahora })).modelos[0]).toBe('qwen/qwen3.7-flash');
    await b.pg.query(`update ia_escalera set escalon = 'medio', modelos = array['anthropic/claude-haiku-5.5'] where tarea = 'lector_foto'`);
    t += 30_000; // dentro de la caché: todavía el anterior
    expect((await leerEscalera(b.sql, 'lector_foto', { ahora })).modelos[0]).toBe('qwen/qwen3.7-flash');
    t += CACHE_ESCALERA_MS; // ya venció (< 1 min desde que expiró la anterior lectura)
    expect(await leerEscalera(b.sql, 'lector_foto', { ahora })).toMatchObject({ escalon: 'medio', modelos: ['anthropic/claude-haiku-5.5'], origen: 'tabla' });
    expect(CACHE_ESCALERA_MS).toBeLessThanOrEqual(60_000);
    await b.pg.query(`update ia_escalera set escalon = 'economico', modelos = $1 where tarea = 'lector_foto'`, [ESCALERA_POR_DEFECTO.lector_foto!.modelos]);
  });

  it('R7: si la tabla no responde, usa la escalera por defecto del código (y no la guarda en caché)', async () => {
    const rota = (() => Promise.reject(new Error('Neon caído'))) as unknown as SqlNeon;
    expect(await leerEscalera(rota, 'lector_foto')).toEqual({ ...ESCALERA_POR_DEFECTO.lector_foto, origen: 'codigo' });
    expect(await leerEscalera(rota, 'asistente')).toEqual({ ...ESCALERA_POR_DEFECTO.asistente, origen: 'codigo' });
    expect((await leerEscalera(b.sql, 'lector_foto')).origen).toBe('tabla');
  });

  it('tarea sin fila: usa la del respaldo, con su propio nombre de tarea', async () => {
    expect(await leerEscalera(b.sql, 'alta_pregunta')).toMatchObject({ tarea: 'alta_pregunta', escalon: 'medio', origen: 'tabla' });
    expect(await leerEscalera(b.sql, 'otra_cosa', { respaldo: 'lector_foto' })).toMatchObject({ tarea: 'otra_cosa', escalon: 'economico' });
  });

  it('quien la usa no puede ensuciar la caché (copias)', async () => {
    const a = await leerEscalera(b.sql, 'asistente');
    a.modelos.push('x/y');
    expect((await leerEscalera(b.sql, 'asistente')).modelos).toHaveLength(3);
  });
});
