// T-012 tarea 4 (DINERO): tope del mes por producto, tope del día por negocio, bitácora y 402/403.
// R12 segundo plano · R13 tope del mes · R14 tope del día por negocio · R15 402/403 = tope, sin reintento.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FalloApi, llamarIA, Interruptor } from '../../src/base';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import {
  aCentesimos8, clasificarFallo, decidirTope, FalloOpenRouter, filaBitacora, registrarEjecucion, reintentableIA, revisarTope,
  type Ejecucion,
} from '../../src/base/ia-gasto';
import type { SqlNeon } from '../../src/base/puertos';
import { GUERO, LUPITA } from '../apoyo';
import { bitacora } from './apoyo-ia';

// 15 dic 2026, 12:00 en Ciudad de México (UTC-6).
const AHORA = new Date('2026-12-15T18:00:00Z');
const ayerNoche = new Date('2026-12-15T05:00:00Z'); // 14 dic 23:00 local: este mes, pero NO hoy
const mesPasado = new Date('2026-11-30T23:00:00Z'); // noviembre en UTC

let b: BaseLocal;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  b = await crearBaseLocal();
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});
beforeEach(async () => {
  await b.pg.exec(`delete from ia_ejecucion; update ia_tope set limite_usd_mes = case producto when 'asistente' then 10 else 5 end, limite_usd_dia_negocio = 0.5`);
});

const base = (x: Partial<Ejecucion> = {}): Ejecucion => ({
  negocioId: GUERO, producto: 'lector', tarea: 'lector_foto', escalon: 'economico', modeloPedido: 'qwen/qwen3.7-flash',
  resultado: 'ok', costoUsd: 0.0002, creado: AHORA, ...x,
});

describe('decidirTope (puro)', () => {
  const g = (mes: string, gasto: string, dia: string | null = null, gdia = '0') =>
    ({ limite_usd_mes: mes, gasto_mes: gasto, limite_usd_dia_negocio: dia, gasto_dia_negocio: gdia });
  it('deja pasar debajo del límite; llegar exacto ya corta', () => {
    expect(decidirTope(g('5.00', '4.99999999'), null)).toEqual({ permitido: true });
    expect(decidirTope(g('5.00', '5.00000000'), null)).toEqual({ permitido: false, motivo: 'tope_mes' });
    expect(decidirTope(g('0.00', '0'), null)).toEqual({ permitido: false, motivo: 'tope_mes' });
  });
  it('tope por negocio solo si hay negocio y límite', () => {
    expect(decidirTope(g('5', '0', '0.5', '0.5'), GUERO)).toEqual({ permitido: false, motivo: 'tope_dia_negocio' });
    expect(decidirTope(g('5', '0', '0.5', '0.5'), null)).toEqual({ permitido: true });
    expect(decidirTope(g('5', '0', null, '99'), GUERO)).toEqual({ permitido: true });
  });
  it('sin fila de tope o límite ilegible = sin IA', () => {
    expect(decidirTope(undefined, null)).toEqual({ permitido: false, motivo: 'sin_tope' });
    expect(decidirTope(g('abc', '0'), null)).toEqual({ permitido: false, motivo: 'sin_tope' });
  });
  it('compara sin flotantes (0.1 + 0.2 no engaña)', () => {
    expect(aCentesimos8('0.30000000')).toBe(30_000_000n);
    expect(aCentesimos8(0.1 + 0.2)).toBe(30_000_000n);
    expect(decidirTope(g('0.3', String(0.1 + 0.2)), null)).toEqual({ permitido: false, motivo: 'tope_mes' });
  });
});

describe('revisarTope contra la base (R13, R14)', () => {
  it('sin gasto: pasa', async () => {
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: GUERO, ahora: AHORA })).toEqual({ permitido: true });
  });

  it('R13: suma el mes del producto de TODOS los negocios (aunque el RLS no deje verlos) y corta al llegar', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: 3, negocioId: LUPITA }));
    await registrarEjecucion(b.sql, base({ costoUsd: 1.5, negocioId: null, creado: ayerNoche }));
    await registrarEjecucion(b.sql, base({ costoUsd: 100, creado: mesPasado })); // otro mes: no cuenta
    await registrarEjecucion(b.sql, base({ costoUsd: 100, producto: 'asistente', tarea: 'asistente', escalon: 'medio' })); // otro producto
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: null, ahora: AHORA })).toEqual({ permitido: true });
    await registrarEjecucion(b.sql, base({ costoUsd: 0.5, negocioId: null }));
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: null, ahora: AHORA })).toEqual({ permitido: false, motivo: 'tope_mes' });
    expect(await revisarTope(b.sql, { producto: 'asistente', negocioId: null, ahora: AHORA })).toEqual({ permitido: false, motivo: 'tope_mes' });
  });

  it('R13: con limite_usd_mes = 0 no pasa nada', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_mes = 0`);
    expect(await revisarTope(b.sql, { producto: 'asistente', negocioId: GUERO, ahora: AHORA })).toEqual({ permitido: false, motivo: 'tope_mes' });
  });

  it('R14: el negocio que rebasó su día se queda sin IA; los demás siguen; mañana vuelve', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: 0.3 }));
    await registrarEjecucion(b.sql, base({ costoUsd: 0.4, creado: ayerNoche })); // ayer (hora local): no cuenta hoy
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: GUERO, ahora: AHORA })).toEqual({ permitido: true });
    await registrarEjecucion(b.sql, base({ costoUsd: 0.2 }));
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: GUERO, ahora: AHORA })).toEqual({ permitido: false, motivo: 'tope_dia_negocio' });
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: LUPITA, ahora: AHORA })).toEqual({ permitido: true });
    // Mañana 00:30 hora de México.
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: GUERO, ahora: new Date('2026-12-16T06:30:00Z') })).toEqual({ permitido: true });
  });

  it('R14: sin límite diario (null) solo aplica el del mes', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = null`);
    await registrarEjecucion(b.sql, base({ costoUsd: 2 }));
    expect(await revisarTope(b.sql, { producto: 'lector', negocioId: GUERO, ahora: AHORA })).toEqual({ permitido: true });
  });

  it('si la base no responde, NO deja pasar (dinero: falla cerrado)', async () => {
    const rota = (() => Promise.reject(new Error('caída'))) as unknown as SqlNeon;
    expect(await revisarTope(rota, { producto: 'lector', negocioId: GUERO, ahora: AHORA })).toEqual({ permitido: false, motivo: 'sin_base' });
  });

  it('ia_gasto solo da totales; la app no puede sumar leyendo la tabla de otros', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: 1, negocioId: LUPITA }));
    expect(((await b.sql`select count(*)::int n from ia_ejecucion`) as { n: number }[])[0]?.n).toBe(0); // sin sesión: 0 filas
  });
});

describe('registrarEjecucion (R9, R12)', () => {
  it('guarda tarea, escalón, modelos, tokens, costo real, latencia, resultado y negocio', async () => {
    await registrarEjecucion(b.sql, base({
      modeloRespondio: 'anthropic/claude-haiku-5.5', generacionId: 'gen-123-abc', tokensEntrada: 2000, tokensSalida: 800,
      costoUsd: 0.00016123, latenciaMs: 1234,
    }));
    const [f] = await bitacora(b.pg);
    expect(f).toMatchObject({
      negocio_id: GUERO, producto: 'lector', tarea: 'lector_foto', escalon: 'economico', modelo_pedido: 'qwen/qwen3.7-flash',
      modelo_respondio: 'anthropic/claude-haiku-5.5', generacion_id: 'gen-123-abc', tokens_entrada: 2000, tokens_salida: 800,
      costo_usd: '0.00016123', latencia_ms: 1234, resultado: 'ok', aceptado: null,
    });
  });

  it('el negocio solo puede anotar a su nombre (RLS) y no puede cambiar más que `aceptado`', async () => {
    const f = await registrarEjecucion(b.sql, base());
    const { consultarComoNegocio } = await import('../../src/base/db');
    await expect(consultarComoNegocio(b.sql, GUERO, (sql) => [
      sql`insert into ia_ejecucion (negocio_id, producto, tarea, escalon, modelo_pedido, resultado) values (${LUPITA}, 'lector', 'lector_foto', 'economico', 'a/b', 'ok')`,
    ])).rejects.toThrow(/row-level security/i);
    await expect(consultarComoNegocio(b.sql, GUERO, (sql) => [sql`update ia_ejecucion set costo_usd = 0 where id = ${f.id}`])).rejects.toThrow(/permission denied/i);
    await consultarComoNegocio(b.sql, GUERO, (sql) => [sql`update ia_ejecucion set aceptado = true where id = ${f.id}`]);
    const [, n] = await consultarComoNegocio(b.sql, LUPITA, (sql) => [sql`update ia_ejecucion set aceptado = false where id = ${f.id}`, sql`select count(*)::int n from ia_ejecucion`]);
    expect(n?.[0]?.n).toBe(0);
    expect((await bitacora(b.pg))[0]?.aceptado).toBe(true);
    await expect(b.sql`delete from ia_ejecucion`).rejects.toThrow(/permission denied/i);
  });

  it('costos raros se guardan como 0; tokens negativos como 0; modelo con forma de texto no se guarda', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: -1, tokensEntrada: -5, modeloRespondio: 'Hola, soy un texto libre', generacionId: 'id con espacios' }));
    expect((await bitacora(b.pg))[0]).toMatchObject({ costo_usd: '0.00000000', tokens_entrada: 0, modelo_respondio: null, generacion_id: null });
  });

  it('lo obligatorio con forma inválida no se anota', () => {
    expect(() => filaBitacora(base({ modeloPedido: 'un modelo' }))).toThrow(/modelo/);
    expect(() => filaBitacora(base({ tarea: 'Lee esta foto' }))).toThrow(/tarea/);
    expect(() => filaBitacora(base({ negocioId: 'x' }))).toThrow(/negocio/);
    expect(() => filaBitacora(base({ resultado: 'raro' as never }))).toThrow(/resultado/);
  });
});

describe('402 / 403 de OpenRouter (R15)', () => {
  it('402 = sin saldo; 403 "Key limit exceeded" = tope; ninguno se reintenta', () => {
    expect(clasificarFallo(402, '{"error":{"message":"Insufficient credits"}}')).toEqual({ resultado: 'sin_saldo', reintentable: false });
    expect(clasificarFallo(403, '{"error":{"code":403,"message":"Key limit exceeded"}}')).toEqual({ resultado: 'tope', reintentable: false });
  });
  it('otros: 429 y 5xx se reintentan; 400/401/403 normal no', () => {
    expect(clasificarFallo(429)).toEqual({ resultado: 'error', reintentable: true });
    expect(clasificarFallo(502)).toEqual({ resultado: 'error', reintentable: true });
    expect(clasificarFallo(408)).toEqual({ resultado: 'tiempo', reintentable: true });
    expect(clasificarFallo(400)).toEqual({ resultado: 'error', reintentable: false });
    expect(clasificarFallo(401)).toEqual({ resultado: 'error', reintentable: false });
    expect(clasificarFallo(403, 'Forbidden')).toEqual({ resultado: 'error', reintentable: false });
  });
  it('con reintentableIA, llamarIA no reintenta un tope ni abre el corte', async () => {
    let intentos = 0;
    const corte = new Interruptor({ umbral: 1 });
    const e = await llamarIA(async () => { intentos++; throw new FalloOpenRouter('sin_saldo', false, 402); },
      { timeoutMs: 100, reintentos: 2, corte, reintentable: reintentableIA, dormir: async () => {} }).catch((x) => x);
    expect(e).toBeInstanceOf(FalloApi);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(intentos).toBe(1);
    expect(corte.estado).toBe('cerrado');
    expect(reintentableIA(new FalloApi('IA_NO_DISPONIBLE'))).toBe(false);
    expect(reintentableIA(new FalloOpenRouter('error', true, 503))).toBe(true);
  });
});
