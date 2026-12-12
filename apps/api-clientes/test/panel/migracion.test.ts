// T-030 · 0501_panel.sql sobre la base unificada: nota_cliente y cita_marca con RLS forzado, índices, aislamiento y reaplicable.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, reaplicar, type BaseLocal } from '../../src/base/simulados';
import { GUERO, LUPITA } from '../apoyo';

const CARLOS = '60000000-0000-4000-8000-000000000002'; // Juan Carlos Ramírez (semilla de main)
let b: BaseLocal;
beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });

const comoNegocio = async (id: string, sql: string, params: unknown[] = []) =>
  (await consultarComoNegocio(b.sql, id, (tx) => [tx.query(sql, params)]))[0]!;

describe('0501_panel', () => {
  it('tablas con RLS activado y forzado', async () => {
    const r = await b.pg.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('nota_cliente', 'cita_marca') ORDER BY relname`);
    expect(r.rows).toEqual([
      { relname: 'cita_marca', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'nota_cliente', relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });
  it('índices de las vistas existen', async () => {
    const r = await b.pg.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE indexname LIKE 'panel_%' ORDER BY 1`);
    expect(r.rows.map((x) => x.indexname)).toEqual([
      'panel_cita_cliente_inicio_idx', 'panel_cita_estado_inicio_idx', 'panel_cita_marca_cita_idx',
      'panel_cita_persona_inicio_idx', 'panel_cliente_nombre_idx', 'panel_nota_cliente_idx',
    ]);
  });
  it('nota: su negocio la escribe y la ve; otro negocio no la ve ni puede escribirla a nombre del primero', async () => {
    await comoNegocio(GUERO, `INSERT INTO nota_cliente (negocio_id, cliente_id, texto) VALUES ($1, $2, 'prefiere navaja')`, [GUERO, CARLOS]);
    expect((await comoNegocio(GUERO, 'SELECT texto FROM nota_cliente')).map((f) => f.texto)).toEqual(['prefiere navaja']);
    expect(await comoNegocio(LUPITA, 'SELECT texto FROM nota_cliente')).toEqual([]);
    await expect(comoNegocio(LUPITA, `INSERT INTO nota_cliente (negocio_id, cliente_id, texto) VALUES ($1, $2, 'x')`, [GUERO, CARLOS])).rejects.toThrow();
    // cliente de otro negocio: la FK compuesta lo impide
    await expect(comoNegocio(LUPITA, `INSERT INTO nota_cliente (negocio_id, cliente_id, texto) VALUES ($1, $2, 'x')`, [LUPITA, CARLOS])).rejects.toThrow();
  });
  it('nota: texto de 1 a 1000 caracteres', async () => {
    await expect(comoNegocio(GUERO, `INSERT INTO nota_cliente (negocio_id, cliente_id, texto) VALUES ($1, $2, '  ')`, [GUERO, CARLOS])).rejects.toThrow();
    await expect(comoNegocio(GUERO, `INSERT INTO nota_cliente (negocio_id, cliente_id, texto) VALUES ($1, $2, repeat('a', 1001))`, [GUERO, CARLOS])).rejects.toThrow();
  });
  it('la app solo puede leer y agregar (sin UPDATE ni DELETE de notas ni de bitácora)', async () => {
    await expect(comoNegocio(GUERO, `UPDATE nota_cliente SET texto = 'cambiada'`)).rejects.toThrow();
    await expect(comoNegocio(GUERO, `DELETE FROM nota_cliente`)).rejects.toThrow();
    await expect(comoNegocio(GUERO, `DELETE FROM cita_marca`)).rejects.toThrow();
  });
  it('sin negocio fijado no ve nada', async () => {
    expect((await b.sql.query('SELECT * FROM nota_cliente')) as unknown[]).toEqual([]);
    expect((await b.sql.query('SELECT * FROM cita_marca')) as unknown[]).toEqual([]);
  });
  it('aplicar otra vez no truena ni duplica', async () => {
    expect(await reaplicar(b.pg)).toEqual([]);
    expect((await comoNegocio(GUERO, 'SELECT count(*)::int AS n FROM nota_cliente'))[0]!.n).toBe(1);
  });
});
