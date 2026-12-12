// T-012 tarea 4 (DINERO): tope del mes por producto, tope del día por negocio, bitácora y 402/403.
// R12 segundo plano · R13 tope del mes · R14 tope del día por negocio · R15 402/403 = tope, sin reintento.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FalloApi, llamarIA, Interruptor } from '../../src/base';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import {
  aCentesimos8, clasificarFallo, costoEstimadoCorte, decidirTope, MODELO_PRECIOS_ESTIMADO, PRECIO_ENTRADA_ESTIMADO_USD, PRECIO_SALIDA_ESTIMADO_USD, FalloOpenRouter, filaBitacora, registrarEjecucion, reintentableIA, revisarTope,
  type Ejecucion,
} from '../../src/base/ia-gasto';
import { consultarComoNegocio } from '../../src/base/db';
import { ESCALERA_POR_DEFECTO, limpiarCacheEscalera } from '../../src/base/ia-escalera';
import { IAOpenRouter } from '../../src/base/openrouter';
import type { SqlNeon } from '../../src/base/puertos';
import { GUERO, LUPITA } from '../apoyo';
import { bitacora, OpenRouterSimulado, respuestaOk, segundoPlanoEsperable } from './apoyo-ia';

// ia_gasto usa el reloj de la base (now()). Los gastos "de otro día" se escriben directo como dueño.
const AYER_LOCAL = `date_trunc('day', now(), 'America/Mexico_City') - interval '1 minute'`; // ayer, hora de México
const MES_PASADO = `date_trunc('month', now(), 'UTC') - interval '1 hour'`;
/** Gasto ya hecho, con fecha controlada (como dueño de la base). */
async function gastoEn(cuando: string, costo: number, negocio: string | null = GUERO, producto = 'lector') {
  await b.pg.query(`insert into ia_ejecucion (negocio_id, producto, tarea, escalon, modelo_pedido, costo_usd, resultado, creado)
    values ($1, $2, 'lector_foto', 'economico', 'a/b', $3, 'ok', ${cuando})`, [negocio, producto, costo]);
}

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
  resultado: 'ok', costoUsd: 0.0002, ...x,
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
  const tope = (producto: 'lector' | 'asistente', negocioId: string | null) => revisarTope(b.sql, { producto, negocioId });

  it('sin gasto: pasa', async () => {
    expect(await tope('lector', GUERO)).toEqual({ permitido: true });
  });

  it('R13: suma el mes del producto de TODOS los negocios (aunque el RLS no deje verlos) y corta al llegar', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: 3, negocioId: LUPITA }));
    await registrarEjecucion(b.sql, base({ costoUsd: 1.5, negocioId: null }));
    await gastoEn(MES_PASADO, 100); // otro mes: no cuenta
    await registrarEjecucion(b.sql, base({ costoUsd: 100, producto: 'asistente', tarea: 'asistente', escalon: 'medio' })); // otro producto
    expect(await tope('lector', null)).toEqual({ permitido: true });
    await registrarEjecucion(b.sql, base({ costoUsd: 0.5, negocioId: null }));
    expect(await tope('lector', null)).toEqual({ permitido: false, motivo: 'tope_mes' });
    expect(await tope('asistente', null)).toEqual({ permitido: false, motivo: 'tope_mes' });
  });

  it('R13: con limite_usd_mes = 0 no pasa nada', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_mes = 0`);
    expect(await tope('asistente', GUERO)).toEqual({ permitido: false, motivo: 'tope_mes' });
  });

  it('R14: el negocio que rebasó su día se queda sin IA; los demás siguen; lo de ayer no cuenta', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: 0.3 }));
    await gastoEn(AYER_LOCAL, 0.4); // ayer (hora local): no cuenta hoy
    expect(await tope('lector', GUERO)).toEqual({ permitido: true });
    await registrarEjecucion(b.sql, base({ costoUsd: 0.2 }));
    expect(await tope('lector', GUERO)).toEqual({ permitido: false, motivo: 'tope_dia_negocio' });
    expect(await tope('lector', LUPITA)).toEqual({ permitido: true });
  });

  it('R14: sin límite diario (null) solo aplica el del mes', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = null`);
    await registrarEjecucion(b.sql, base({ costoUsd: 2 }));
    expect(await tope('lector', GUERO)).toEqual({ permitido: true });
  });

  it('si la base no responde, NO deja pasar (dinero: falla cerrado) y el motivo es sin_base', async () => {
    const rota = (() => Promise.reject(new Error('caída'))) as unknown as SqlNeon;
    Object.assign(rota, { transaction: () => Promise.reject(new Error('caída')) });
    expect(await revisarTope(rota, { producto: 'lector', negocioId: GUERO })).toEqual({ permitido: false, motivo: 'sin_base' });
    expect(await revisarTope(rota, { producto: 'lector', negocioId: null })).toEqual({ permitido: false, motivo: 'sin_base' });
  });

  it('un negocio NO puede obtener el gasto de otro (como app_clientes)', async () => {
    await registrarEjecucion(b.sql, base({ costoUsd: 0.45, negocioId: LUPITA }));
    // Con la sesión de El Güero, ia_gasto solo da SU día: 0 (lo de Lupita no aparece).
    const [filas] = await consultarComoNegocio(b.sql, GUERO, (sql) => [sql`select * from ia_gasto('lector')`]);
    expect(filas?.[0]).toMatchObject({ gasto_dia_negocio: '0' });
    const [deLupita] = await consultarComoNegocio(b.sql, LUPITA, (sql) => [sql`select * from ia_gasto('lector')`]);
    expect(deLupita?.[0]).toMatchObject({ gasto_dia_negocio: '0.45000000' });
    // Sin sesión: nada de gasto del día.
    expect(((await b.sql`select * from ia_gasto('lector')`) as Record<string, unknown>[])[0]).toMatchObject({ gasto_dia_negocio: '0' });
    // Ya no existe la forma vieja que recibía negocio y fecha.
    await expect(b.sql`select * from ia_gasto('lector', ${LUPITA}::uuid, now())`).rejects.toThrow(/does not exist/i);
    // Y la tabla, sin sesión, no muestra filas.
    expect(((await b.sql`select count(*)::int n from ia_ejecucion`) as { n: number }[])[0]?.n).toBe(0);
  });

  it('HUECO CONOCIDO (aceptado): dos llamadas a la vez justo debajo del tope pasan las dos', async () => {
    // Ver el comentario en ia-gasto.ts: revisar y anotar no es atómico; el respaldo es el límite de la llave.
    limpiarCacheEscalera();
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = null`);
    await registrarEjecucion(b.sql, base({ costoUsd: 4.9999, negocioId: null }));
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('{}', { costo: 0.01 }) });
    const sp = segundoPlanoEsperable();
    const ia = new IAOpenRouter({ llaves: { lector: 'k' }, sql: b.sql, negocioId: null, fetch: or.fetch, segundoPlano: sp.correr });
    const s = new AbortController().signal;
    await Promise.all([ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s)]);
    await sp.esperar();
    expect(or.pedidos).toHaveLength(2); // las dos llegaron a OpenRouter
    expect(await tope('lector', null)).toEqual({ permitido: false, motivo: 'tope_mes' }); // gasto 5.0199 > 5: se pasó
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

describe('respaldo: gasto pendiente y estimado de un intento cortado (dinero)', () => {
  const g = { limite_usd_mes: '10.00', gasto_mes: '9.99900000', limite_usd_dia_negocio: '0.5000', gasto_dia_negocio: '0.10000000' };

  it('decidirTope suma lo pendiente (aún sin escribir) al mes y al día antes de dejar pasar el respaldo', () => {
    expect(decidirTope(g, GUERO)).toEqual({ permitido: true });
    expect(decidirTope(g, GUERO, 0.0009)).toEqual({ permitido: true });
    expect(decidirTope(g, GUERO, 0.001)).toEqual({ permitido: false, motivo: 'tope_mes' }); // llegar ya corta
    expect(decidirTope({ ...g, gasto_mes: '1' }, GUERO, 0.4)).toEqual({ permitido: false, motivo: 'tope_dia_negocio' });
    expect(decidirTope({ ...g, gasto_mes: '1' }, null, 0.4)).toEqual({ permitido: true }); // sin negocio: solo el mes
    expect(decidirTope(g, GUERO, -5)).toEqual({ permitido: true }); // un pendiente negativo no "regala" saldo
  });

  it('costoEstimadoCorte: hacia arriba, entrada (bytes/2) + salida (max_tokens o 1024), nunca 0', () => {
    // 2000 bytes → 1000 tokens × $0.10/M + 300 × $1.50/M = 0.0001 + 0.00045
    expect(costoEstimadoCorte(2000, 300)).toBeCloseTo(0.00055, 10);
    expect(costoEstimadoCorte(2000)).toBeCloseTo(0.0001 + 1024 * 1.5e-6, 10);
    expect(costoEstimadoCorte(0, 'raro')).toBeGreaterThan(0);
    expect(costoEstimadoCorte(Number.NaN, 0)).toBeGreaterThan(0);
    // Más caro que lo que de verdad cobraría GLM 5.3 ($0.0697/M entrada, $1.40/M salida) con ~4 caracteres por token.
    const real = (2000 / 4) * 0.0697e-6 + 300 * 1.4e-6;
    expect(costoEstimadoCorte(2000, 300)).toBeGreaterThan(real);
  });
});

describe('precios del estimado atados al principal del asistente', () => {
  it('si el principal de `asistente` deja de ser el de los precios, esta prueba falla hasta revisar PRECIO_*_ESTIMADO_USD', () => {
    // Al cambiar de principal: busca su precio en https://openrouter.ai/api/v1/models, sube los precios del
    // estimado si hace falta (ia-gasto.ts) y actualiza MODELO_PRECIOS_ESTIMADO y la tabla de abajo.
    expect(ESCALERA_POR_DEFECTO.asistente!.modelos[0]).toBe(MODELO_PRECIOS_ESTIMADO);
    const precioReal: Record<string, { entrada: number; salida: number }> = {
      'z-ai/glm-5.3': { entrada: 0.0697e-6, salida: 1.4e-6 }, // 11 dic 2026
    };
    const real = precioReal[MODELO_PRECIOS_ESTIMADO];
    expect(real, 'falta el precio real del principal en esta prueba').toBeDefined();
    expect(PRECIO_ENTRADA_ESTIMADO_USD).toBeGreaterThanOrEqual(real!.entrada);
    expect(PRECIO_SALIDA_ESTIMADO_USD).toBeGreaterThanOrEqual(real!.salida);
  });
});
