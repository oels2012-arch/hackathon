// T-037 · Tope de gasto de la demo Pro (DINERO): suma IA + voz, decide "agotado", lee ElevenLabs sin filtrar texto.
import { describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { alFallar, rastreo, type Entorno } from '../../src/base';
import { crearDemoGasto, decidirGasto, desdeSegundos, dolaresDeVoz, numero, type GastoDemo } from '../../src/plan/demo-gasto';
import { crearBaseLocal } from '../../src/base/simulados';
import { crearApp } from '../../src/index';
import { entorno, GUERO, LUPITA } from '../apoyo';

describe('decidir el tope', () => {
  it('por debajo del tope: no agotado', () => {
    expect(decidirGasto(20, 3.5, 6, true)).toEqual({ tope_usd: 20, ia_usd: 3.5, voz_usd: 6, total_usd: 9.5, agotado: false, voz_medida: true });
  });
  it('justo en el tope o arriba: agotado', () => {
    expect(decidirGasto(20, 10, 10, true).agotado).toBe(true);
    expect(decidirGasto(20, 0.01, 25, true).agotado).toBe(true);
  });
  it('tope 0 = demo sin IA ni voz desde el inicio', () => {
    expect(decidirGasto(0, 0, 0, false).agotado).toBe(true);
  });
  it('variables: número inválido o negativo → valor por defecto', () => {
    expect(numero(undefined, 20)).toBe(20);
    expect(numero('', 20)).toBe(20);
    expect(numero('abc', 20)).toBe(20);
    expect(numero('-5', 20)).toBe(20);
    expect(numero('7.5', 20)).toBe(7.5);
  });
  it('DEMO_DESDE acepta ISO o segundos; inválido = desde siempre', () => {
    expect(desdeSegundos('1765500000')).toBe(1765500000);
    expect(desdeSegundos('2026-12-11T00:00:00Z')).toBe(Date.parse('2026-12-11T00:00:00Z') / 1000);
    expect(desdeSegundos('no')).toBe(0);
  });
  it('voz: usa cost_fiat si viene; si no, minutos × precio', () => {
    expect(dolaresDeVoz([{ cost_fiat: 0.4 }, { call_duration_secs: 120 }], 0.1)).toBeCloseTo(0.6);
    expect(dolaresDeVoz([{ cost_fiat: -1, call_duration_secs: 60 }], 0.1)).toBeCloseTo(0.1);
  });
});

function armar(opciones: Parameters<typeof crearDemoGasto>[0]) {
  const a = new Hono<Entorno>();
  a.use('*', rastreo);
  a.onError(alFallar);
  a.route('/', crearDemoGasto(opciones));
  return a;
}

describe('GET /demo/gasto', () => {
  it('sin DEMO=1 → 404 (no existe fuera de la demo)', async () => {
    const r = await armar({ ia: async () => 0 }).request('/demo/gasto', {}, entorno({ DEMO: '0' }));
    expect(r.status).toBe(404);
  });

  it('suma IA + voz de ElevenLabs (con su llave en el encabezado, paginado) y respeta DEMO_TOPE_USD', async () => {
    const pedidos: { url: string; llave: string | null }[] = [];
    const f = vi.fn(async (url: string, init: RequestInit) => {
      pedidos.push({ url, llave: new Headers(init.headers).get('xi-api-key') });
      const pagina2 = new URL(url).searchParams.get('cursor') === 'c2';
      return Response.json(pagina2
        ? { conversations: [{ call_duration_secs: 600 }], has_more: false }
        : { conversations: [{ cost_fiat: 1.5, transcript_summary: 'no debe salir' }], has_more: true, next_cursor: 'c2' });
    });
    const env = { ...entorno({ DEMO: '1' }), DEMO_TOPE_USD: '3', ELEVENLABS_API_KEY: 'xi-prueba', VOZ_USD_MINUTO: '0.1' } as Env;
    const r = await armar({ ia: async () => 0.75, fetch: f }).request('/demo/gasto', {}, env);
    expect(r.status).toBe(200);
    const j = (await r.json()) as GastoDemo;
    expect(j).toEqual({ tope_usd: 3, ia_usd: 0.75, voz_usd: 2.5, total_usd: 3.25, agotado: true, voz_medida: true });
    expect(JSON.stringify(j)).not.toMatch(/no debe salir|xi-prueba/);
    expect(pedidos).toHaveLength(2);
    expect(pedidos.every((p) => p.llave === 'xi-prueba')).toBe(true);
  });

  it('sin llave de ElevenLabs: voz_medida=false (el panel suma lo suyo); tope por defecto 20', async () => {
    const r = await armar({ ia: async () => 1 }).request('/demo/gasto', {}, entorno({ DEMO: '1' }));
    expect(await r.json()).toEqual({ tope_usd: 20, ia_usd: 1, voz_usd: 0, total_usd: 1, agotado: false, voz_medida: false });
  });

  it('ElevenLabs caído → voz_medida=false, no truena', async () => {
    const env = { ...entorno({ DEMO: '1' }), ELEVENLABS_API_KEY: 'x' } as Env;
    const r = await armar({ ia: async () => 0, fetch: async () => new Response('no', { status: 500 }) }).request('/demo/gasto', {}, env);
    expect(((await r.json()) as GastoDemo).voz_medida).toBe(false);
  });

  it('caché de 30 s: no pregunta a ElevenLabs por cada visitante', async () => {
    let t = 0;
    const f = vi.fn(async () => Response.json({ conversations: [], has_more: false }));
    const app = armar({ ia: async () => 0, fetch: f, ahoraMs: () => t });
    const env = { ...entorno({ DEMO: '1' }), ELEVENLABS_API_KEY: 'x' } as Env;
    await app.request('/demo/gasto', {}, env);
    await app.request('/demo/gasto', {}, env);
    expect(f).toHaveBeenCalledTimes(1);
    t = 31_000;
    await app.request('/demo/gasto', {}, env);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('GET /demo/gasto con la base (PGlite + 0701)', () => {
  it('IA = suma de la bitácora del negocio de ejemplo; filas de otro negocio o sin negocio no cuentan', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const b = await crearBaseLocal();
    try {
      const fila = (n: string | null, usd: number) =>
        b.pg.query(`INSERT INTO ia_ejecucion (negocio_id, producto, tarea, escalon, modelo_pedido, costo_usd, resultado) VALUES ($1, 'asistente', 'asistente', 'medio', 'anthropic/claude-haiku-5.5', $2, 'ok')`, [n, usd]);
      await fila(GUERO, 0.25);
      await fila(GUERO, 0.5);
      await fila(LUPITA, 9);
      await fila(null, 9);
      const r = await crearApp({ sql: b.sql }).request('/demo/gasto', {}, entorno({ DEMO: '1' }));
      expect(r.status).toBe(200);
      const j = (await r.json()) as GastoDemo;
      expect(j.ia_usd).toBeCloseTo(0.75);
      expect(j.agotado).toBe(false);
    } finally {
      await b.cerrar();
      spy.mockRestore();
    }
  });
});
