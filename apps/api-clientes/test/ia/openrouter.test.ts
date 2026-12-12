// T-012 tarea 5: puerto IA por OpenRouter con fetch SIMULADO (sin red, sin llaves reales).
// R1 llave por producto · R3 sin llaves de otros proveedores · R4 llave fuera del código · R6 model + models
// R9/R12 bitácora en segundo plano · R13 tope antes de llamar · R15 402/403 sin reintento.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FalloApi, Interruptor, llamarIA } from '../../src/base';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { limpiarCacheEscalera } from '../../src/base/ia-escalera';
import { costoEstimadoCorte, FalloOpenRouter, reintentableIA } from '../../src/base/ia-gasto';
import type { SqlNeon } from '../../src/base/puertos';
import { IAOpenRouter, jsonDeTexto, leerRespuesta, reintentableOpenRouter, URL_OPENROUTER } from '../../src/base/openrouter';
import { PUERTOS_POR_DEFECTO, iaSinConectar } from '../../src/base/puertos';
import { GUERO } from '../apoyo';
import { bitacora, OpenRouterSimulado, RelojFalso, respuestaOk, segundoPlanoEsperable } from './apoyo-ia';

const LLAVES = { lector: 'sk-or-prueba-lector', asistente: 'sk-or-prueba-asistente' };
const EXTRACCION = { servicios: [{ nombre: 'Corte', precio_centavos: 15000, confianza: 0.97 }] };
const senal = () => new AbortController().signal;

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
  limpiarCacheEscalera();
  await b.pg.exec(`delete from ia_ejecucion; update ia_tope set limite_usd_mes = case producto when 'asistente' then 10 else 5 end, limite_usd_dia_negocio = 0.5`);
});

function puerto(or: OpenRouterSimulado, extra: Partial<ConstructorParameters<typeof IAOpenRouter>[0]> = {}) {
  const sp = segundoPlanoEsperable();
  let t = 0;
  const ia = new IAOpenRouter({
    llaves: LLAVES, sql: b.sql, negocioId: GUERO, fetch: or.fetch, segundoPlano: sp.correr,
    cronometro: () => (t += 250), ...extra,
  });
  return { ia, sp };
}

describe('extraer (Lector)', () => {
  it('R1 + R6: llave del lector, model = principal y models = escalera completa; devuelve el JSON', async () => {
    const or = new OpenRouterSimulado().programar({ json: respuestaOk(JSON.stringify(EXTRACCION)) });
    const { ia, sp } = puerto(or);
    expect(await ia.extraer({ tipo: 'imagen', contenido: '/9j/AAAA', vocabulario: { personas: 'barberos' } }, senal())).toEqual(EXTRACCION);
    expect(or.pedidos).toHaveLength(1);
    const [p] = or.pedidos;
    expect(p!.url).toBe(URL_OPENROUTER);
    expect(p!.llave).toBe('Bearer sk-or-prueba-lector');
    expect(p!.cuerpo.model).toBe('qwen/qwen3.7-flash');
    expect(p!.cuerpo.models).toEqual(['qwen/qwen3.7-flash', 'anthropic/claude-haiku-5.5', 'anthropic/claude-sonnet-5.5']);
    expect(p!.cuerpo.response_format).toEqual({ type: 'json_object' });
    // La imagen va como data URL con su tipo, y el vocabulario en las instrucciones.
    expect(JSON.stringify(p!.cuerpo.messages)).toContain('data:image/jpeg;base64,/9j/AAAA');
    expect(JSON.stringify(p!.cuerpo.messages)).toContain('barberos');
    await sp.esperar();
  });

  it('PDF va como archivo', async () => {
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('{}') });
    await puerto(or).ia.extraer({ tipo: 'pdf', contenido: 'JVBERi0x' }, senal());
    expect(JSON.stringify(or.pedidos[0]!.cuerpo.messages)).toContain('data:application/pdf;base64,JVBERi0x');
  });

  it('R9 + R12: la bitácora se escribe en segundo plano con usage.cost, modelo que respondió y latencia', async () => {
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('{}', { modelo: 'anthropic/claude-haiku-5.5', costo: 0.00042, entrada: 2100, salida: 750, id: 'gen-777-xyz' }) });
    const { ia, sp } = puerto(or);
    await ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal());
    expect(sp.cuantas).toBe(1);
    expect(await bitacora(b.pg)).toHaveLength(0); // la respuesta no espera a la bitácora
    await sp.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({
      negocio_id: GUERO, producto: 'lector', tarea: 'lector_foto', escalon: 'economico', modelo_pedido: 'qwen/qwen3.7-flash',
      modelo_respondio: 'anthropic/claude-haiku-5.5', generacion_id: 'gen-777-xyz', tokens_entrada: 2100, tokens_salida: 750,
      costo_usd: '0.00042000', latencia_ms: 250, resultado: 'ok',
    })]);
    expect(ia.ejecuciones).toHaveLength(1);
  });

  it('respuesta que no es JSON: error no reintentable (ya se anotó lo que costó)', async () => {
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('no sé leer esto') });
    const { ia, sp } = puerto(or);
    const e = await ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal()).catch((x) => x);
    expect(e).toBeInstanceOf(FalloOpenRouter);
    expect(reintentableIA(e)).toBe(false);
    await sp.esperar();
    expect((await bitacora(b.pg))[0]).toMatchObject({ costo_usd: '0.00016000' });
  });

  it('jsonDeTexto tolera ```json', () => {
    expect(jsonDeTexto('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
});

describe('redactar (asistente)', () => {
  it('R1: llave del asistente y escalera del asistente; tarea desconocida usa la del asistente', async () => {
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('¡Listo!', { modelo: 'anthropic/claude-haiku-5.5' }) });
    const { ia, sp } = puerto(or);
    expect(await ia.redactar({ tarea: 'alta_pregunta', prompt: 'hola' }, senal())).toBe('¡Listo!');
    expect(or.pedidos[0]!.llave).toBe('Bearer sk-or-prueba-asistente');
    // El principal va solo (sin `models`): si tarda o falla, el puerto pide al respaldo (ver "respaldo del asistente").
    expect(or.pedidos[0]!.cuerpo).toMatchObject({ model: 'z-ai/glm-5.3' });
    expect(or.pedidos[0]!.cuerpo).not.toHaveProperty('models');
    await sp.esperar();
    expect((await bitacora(b.pg))[0]).toMatchObject({ producto: 'asistente', tarea: 'alta_pregunta', escalon: 'medio' });
  });

  it('sin llave del producto: IA_NO_DISPONIBLE sin llamar ni anotar', async () => {
    const or = new OpenRouterSimulado();
    const { ia, sp } = puerto(or, { llaves: { lector: 'x' } });
    const e = await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal()).catch((x) => x);
    expect(e).toBeInstanceOf(FalloApi);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(or.pedidos).toHaveLength(0);
    expect(sp.cuantas).toBe(0);
  });
});

describe('tope y saldo (R13, R15)', () => {
  it('R13: con el tope del mes alcanzado NO llama a OpenRouter, anota "tope" y responde IA_NO_DISPONIBLE', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_mes = 0 where producto = 'lector'`);
    const or = new OpenRouterSimulado();
    const { ia, sp } = puerto(or);
    const e = await ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal()).catch((x) => x);
    expect(e).toBeInstanceOf(FalloApi);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(String((e as FalloApi).cause)).toMatch(/tope/);
    expect(or.pedidos).toHaveLength(0);
    await sp.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'tope', costo_usd: '0.00000000', tokens_entrada: 0 })]);
  });

  it('R14: el negocio que ya gastó su día no llama; sin negocio sí (solo tope del mes)', async () => {
    await b.pg.query(`insert into ia_ejecucion (negocio_id, producto, tarea, escalon, modelo_pedido, costo_usd, resultado, creado)
      values ($1, 'lector', 'lector_foto', 'economico', 'a/b', 0.5, 'ok', now())`, [GUERO]);
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('{}') });
    expect(await puerto(or).ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal()).catch((x) => x)).toBeInstanceOf(FalloApi);
    expect(or.pedidos).toHaveLength(0);
    await puerto(or, { negocioId: null }).ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal());
    expect(or.pedidos).toHaveLength(1);
  });

  it.each([
    [402, '{"error":{"code":402,"message":"Insufficient credits"}}', 'sin_saldo'],
    [403, '{"error":{"code":403,"message":"Key limit exceeded"}}', 'tope'],
  ] as const)('R15: %i → %s, sin reintento (aunque llamarIA tenga reintentos) y anotado', async (estado, cuerpo, resultado) => {
    const or = new OpenRouterSimulado().programar({ estado, texto: cuerpo });
    const { ia, sp } = puerto(or);
    // Como lo llama el Lector hoy: SIN predicado de reintento. Aun así no se vuelve a pegar a OpenRouter.
    const e = await llamarIA((s) => ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), {
      timeoutMs: 1_000, reintentos: 2, corte: new Interruptor(), dormir: async () => {},
    }).catch((x) => x);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(or.pedidos).toHaveLength(1);
    await sp.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado, costo_usd: '0.00000000' })]);
    // Con el predicado, además, no abre el corte.
    const corte = new Interruptor({ umbral: 1 });
    await llamarIA((s) => ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), { timeoutMs: 1_000, corte, reintentable: reintentableIA }).catch(() => {});
    expect(corte.estado).toBe('cerrado');
  });

  it('5xx sí se reintenta y el segundo intento sale bien (dos filas: error y ok)', async () => {
    const or = new OpenRouterSimulado().programar({ estado: 502, texto: 'bad gateway' }, { json: respuestaOk('{}') });
    const { ia, sp } = puerto(or);
    await llamarIA((s) => ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), {
      timeoutMs: 1_000, reintentos: 2, corte: new Interruptor(), reintentable: reintentableIA, dormir: async () => {},
    });
    expect(or.pedidos).toHaveLength(2);
    await sp.esperar();
    expect((await bitacora(b.pg)).map((f) => f.resultado).sort()).toEqual(['error', 'ok']);
  });

  it('tiempo agotado: se anota "tiempo" con costo DESCONOCIDO (NULL) y no se reintenta (pudo cobrar)', async () => {
    const lento = (_u: string, init: RequestInit) => new Promise<Response>((_, mal) => {
      init.signal?.addEventListener('abort', () => mal(new Error('abortado')));
    });
    const or = new OpenRouterSimulado();
    let llamadas = 0;
    const { ia, sp } = puerto(or, { fetch: (u, i) => { llamadas++; return lento(u, i); } });
    const e = await llamarIA((s) => ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), {
      timeoutMs: 20, reintentos: 2, corte: new Interruptor(), reintentable: reintentableOpenRouter, dormir: async () => {},
    }).catch((x) => x);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(llamadas).toBe(1);
    await new Promise((r) => setTimeout(r, 10));
    await sp.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'tiempo', costo_usd: null })]);
  });

  it('corte de red sin respuesta o 200 ilegible: costo NULL, sin reintento', async () => {
    const or = new OpenRouterSimulado().programar({ lanzar: new TypeError('network') }, { texto: '{"id":"gen-1","choices":[' });
    for (let i = 0; i < 2; i++) {
      const { ia, sp } = puerto(or); // un puerto por petición, como en el Worker
      await llamarIA((s) => ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), {
        timeoutMs: 1_000, reintentos: 2, corte: new Interruptor(), reintentable: reintentableOpenRouter, dormir: async () => {},
      }).catch(() => {});
      await sp.esperar();
    }
    expect(or.pedidos).toHaveLength(2); // uno por llamada, ninguno repetido
    expect((await bitacora(b.pg)).map((f) => [f.resultado, f.costo_usd])).toEqual([['error', null], ['error', null]]);
  });

  it('reintentableOpenRouter: ni tiempo, ni abort, ni 402/403; sí 429/5xx', async () => {
    const { TiempoAgotado } = await import('../../src/base/ia');
    expect(reintentableOpenRouter(new TiempoAgotado(10))).toBe(false);
    expect(reintentableOpenRouter(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(false);
    expect(reintentableOpenRouter(new FalloOpenRouter('sin_saldo', false, 402))).toBe(false);
    expect(reintentableOpenRouter(new FalloOpenRouter('error', true, 503))).toBe(true);
  });

  it('si la base falla al revisar el tope, se anota "sin_base" (no "tope") y no se llama', async () => {
    const or = new OpenRouterSimulado();
    const anotadas: unknown[] = [];
    // La base contesta la escalera pero falla en ia_gasto; la bitácora se captura aparte.
    const sql = ((partes: TemplateStringsArray, ...v: unknown[]) => {
      const texto = partes.join('?');
      if (texto.includes('ia_gasto')) return Promise.reject(new Error('caída'));
      if (texto.includes('insert into ia_ejecucion')) { anotadas.push(v); return Promise.resolve([]); }
      return (b.sql as unknown as (p: TemplateStringsArray, ...x: unknown[]) => unknown)(partes, ...v);
    }) as unknown as SqlNeon;
    const { ia, sp } = puerto(or, { sql, negocioId: null });
    const e = await ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal()).catch((x) => x);
    expect(String((e as FalloApi).cause)).toBe('sin_base');
    expect(or.pedidos).toHaveLength(0);
    await sp.esperar();
    expect(anotadas).toHaveLength(1);
    expect(anotadas[0]).toContain('sin_base');
    expect(anotadas[0]).not.toContain('tope');
  });
});

describe('candado contra doble cobro con las opciones que usa HOY el Lector (reintentos: 1, sin reintentable)', () => {
  // Igual que lector/index.ts: { timeoutMs, reintentos: 1, baseMs: 200, corte } — solo el tiempo límite es más corto.
  const comoLector = (ia: IAOpenRouter, timeoutMs = 1_000) =>
    llamarIA((s) => ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, s), { timeoutMs, reintentos: 1, baseMs: 200, corte: new Interruptor() });
  const filas = async () => (await bitacora(b.pg)).map((f) => [f.resultado, f.costo_usd]).sort((x, y) => String(x[0]).localeCompare(String(y[0])));

  it('tiempo agotado: 1 solo pedido; el reintento se rechaza y se anota "sin_reintento"', async () => {
    const or = new OpenRouterSimulado();
    let pedidos = 0;
    const lento = (_u: string, init: RequestInit) => {
      pedidos++;
      return new Promise<Response>((_, mal) => init.signal?.addEventListener('abort', () => mal(new Error('abortado'))));
    };
    const { ia, sp } = puerto(or, { fetch: lento });
    const e = await comoLector(ia, 20).catch((x) => x);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(pedidos).toBe(1);
    await sp.esperar();
    expect(await filas()).toEqual([['sin_reintento', '0.00000000'], ['tiempo', null]]);
  });

  it('200 ilegible: 1 solo pedido', async () => {
    const or = new OpenRouterSimulado().programar({ texto: '{"id":"gen-1","choices":[' });
    const { ia, sp } = puerto(or);
    await comoLector(ia).catch(() => {});
    expect(or.pedidos).toHaveLength(1);
    await sp.esperar();
    expect(await filas()).toEqual([['error', null], ['sin_reintento', '0.00000000']]);
  });

  it('contenido que no es JSON (ya cobrado): 1 solo pedido', async () => {
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('no sé leer esto') });
    const { ia, sp } = puerto(or);
    await comoLector(ia).catch(() => {});
    expect(or.pedidos).toHaveLength(1);
    await sp.esperar();
    expect(await filas()).toEqual([['ok', '0.00016000'], ['sin_reintento', '0.00000000']]);
  });

  it('un 5xx (OpenRouter no cobra) sí se reintenta y sale bien', async () => {
    const or = new OpenRouterSimulado().programar({ estado: 503, texto: 'x' }, { json: respuestaOk('{}') });
    const { ia } = puerto(or);
    await comoLector(ia);
    expect(or.pedidos).toHaveLength(2);
  });
});

describe('si la bitácora no se puede escribir', () => {
  it('el gasto queda en el log estructurado (costo, generación, producto, negocio), sin texto', async () => {
    const lineas: string[] = [];
    const espia = vi.spyOn(console, 'error').mockImplementation((l: unknown) => { lineas.push(String(l)); });
    const or = new OpenRouterSimulado().programar({ json: respuestaOk('PROMPT_O_RESPUESTA_SECRETA', { costo: 0.00042, id: 'gen-999-log' }) });
    const sql = ((partes: TemplateStringsArray, ...v: unknown[]) => {
      if (partes.join('?').includes('insert into ia_ejecucion')) return Promise.reject(new Error('Neon caído'));
      return (b.sql as unknown as (p: TemplateStringsArray, ...x: unknown[]) => unknown)(partes, ...v);
    }) as unknown as SqlNeon;
    Object.assign(sql, { transaction: () => Promise.reject(new Error('Neon caído')) });
    // Sin negocio: revisarTope va por sql directo; con negocio, transaction (también caída → sin_base). Usamos sin negocio.
    const { ia, sp } = puerto(or, { sql, negocioId: null });
    await ia.redactar({ tarea: 'asistente', prompt: 'PROMPT_O_RESPUESTA_SECRETA' }, senal());
    // (en el Worker, iaOpenRouterDe manda este log por registrarEn: lleva el rastreo de la petición)
    await sp.esperar();
    espia.mockRestore();
    const falla = lineas.map((l) => JSON.parse(l)).find((l) => l.evento === 'ia_bitacora_falla');
    expect(falla).toMatchObject({ nivel: 'error', producto: 'asistente', negocio_id: null, costo_usd: 0.00042, generacion_id: 'gen-999-log', resultado: 'ok' });
    expect(lineas.join('\n')).not.toContain('SECRETA');
    expect(await bitacora(b.pg)).toEqual([]);
  });
});

describe('leerRespuesta', () => {
  it('lee usage.cost y tolera lo que falte', () => {
    expect(leerRespuesta(respuestaOk('x', { costo: 0.001 })).uso).toEqual({ tokensEntrada: 2000, tokensSalida: 800, costoUsd: 0.001 });
    expect(leerRespuesta({})).toEqual({ contenido: '', modelo: null, generacionId: null, uso: { tokensEntrada: 0, tokensSalida: 0, costoUsd: 0 } });
  });
});

describe('llaves (R3, R4)', () => {
  const raiz = new URL('../../', import.meta.url).pathname;
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const r = join(dir, n);
      if (n === 'node_modules' || n.startsWith('.')) return [];
      return statSync(r).isDirectory() ? archivos(r) : [r];
    });
  const codigo = [...archivos(join(raiz, 'src')), join(raiz, 'wrangler.jsonc'), join(raiz, 'env.d.ts')].map((f) => [f, readFileSync(f, 'utf8')] as const);

  it('R3: ni una variable de llave directa de Anthropic, OpenAI, Google u otro proveedor', () => {
    const prohibidas = /\b(ANTHROPIC_API_KEY|OPENAI_API_KEY|GOOGLE_API_KEY|GEMINI_API_KEY|MISTRAL_API_KEY|GROQ_API_KEY|TOGETHER_API_KEY|XAI_API_KEY|COHERE_API_KEY|CLAUDE_API_KEY)\b/;
    expect(codigo.filter(([, t]) => prohibidas.test(t)).map(([f]) => f)).toEqual([]);
  });
  it('R4: ninguna llave de OpenRouter escrita en código ni en wrangler.jsonc', () => {
    expect(codigo.filter(([, t]) => /sk-or-v1-[A-Za-z0-9]{16,}/.test(t)).map(([f]) => f)).toEqual([]);
  });
  it('todavía sin conectar: el puerto por defecto sigue siendo "IA sin conectar"', () => {
    expect(PUERTOS_POR_DEFECTO.ia).toBe(iaSinConectar);
  });
});

// ── Respaldo del asistente sin streaming: GLM principal (límite a la respuesta completa), Haiku respaldo ──────

describe('respaldo del asistente (redactar): GLM y, si tarda más de 2.5 s o falla, Haiku una vez', () => {
  const GLM = 'z-ai/glm-5.3';
  const HAIKU = 'anthropic/claude-haiku-5.5';
  type Plan = { tardaMs?: number; estado?: number; lanzar?: Error; costo?: number };

  function porModelo(reloj: RelojFalso, planes: Record<string, Plan>) {
    const pedidos: Record<string, unknown>[] = [];
    const fetch = async (_u: string, init: RequestInit): Promise<Response> => {
      const cuerpo = JSON.parse(String(init.body)) as Record<string, unknown>;
      pedidos.push(cuerpo);
      const p = planes[String(cuerpo.model)] ?? {};
      if (p.tardaMs) {
        reloj.avanzar(p.tardaMs, () => !!init.signal?.aborted);
        if (init.signal?.aborted) throw new DOMException('abortado', 'AbortError');
      }
      if (p.lanzar) throw p.lanzar;
      if (p.estado) return new Response('{"error":{}}', { status: p.estado });
      return new Response(JSON.stringify(respuestaOk(`hola de ${String(cuerpo.model)}`, { modelo: String(cuerpo.model), costo: p.costo })), { status: 200 });
    };
    return { pedidos, fetch };
  }
  function puertoReloj(planes: Record<string, Plan>, extra: Partial<ConstructorParameters<typeof IAOpenRouter>[0]> = {}) {
    const reloj = new RelojFalso();
    const or = porModelo(reloj, planes);
    const lineas: Record<string, unknown>[] = [];
    const sp = segundoPlanoEsperable();
    const ia = new IAOpenRouter({
      llaves: LLAVES, sql: b.sql, negocioId: GUERO, fetch: or.fetch, segundoPlano: sp.correr,
      cronometro: reloj.cronometro, programar: reloj.programar, log: (_n, evento, datos) => void lineas.push({ evento, ...datos }), ...extra,
    });
    return { ia, sp, or, reloj, lineas };
  }
  const filas = async () => Object.fromEntries((await bitacora(b.pg)).map((f) => [String(f.modelo_pedido), f]));
  const estimado = (cuerpo: Record<string, unknown>) => costoEstimadoCorte(JSON.stringify(cuerpo).length).toFixed(8);

  it('principal rápido → solo GLM, una fila con su costo; límite de 2500 ms', async () => {
    const { ia, sp, or, reloj } = puertoReloj({ [GLM]: { tardaMs: 900 } });
    expect(await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal())).toBe(`hola de ${GLM}`);
    await sp.esperar();
    expect(or.pedidos.map((p) => p.model)).toEqual([GLM]);
    expect(reloj.programadas).toEqual([2_500]);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ modelo_pedido: GLM, resultado: 'ok', costo_usd: '0.00016000' })]);
  });

  it('principal tarda 3 s → se corta a los 2.5 s y contesta Haiku; GLM con estimado, Haiku con su costo', async () => {
    const { ia, sp, or, lineas } = puertoReloj({ [GLM]: { tardaMs: 3_000 }, [HAIKU]: { costo: 0.0002 } });
    expect(await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal())).toBe(`hola de ${HAIKU}`);
    await sp.esperar();
    expect(or.pedidos.map((p) => p.model)).toEqual([GLM, HAIKU]);
    const f = await filas();
    expect(f[GLM]).toMatchObject({ resultado: 'tiempo', costo_usd: estimado(or.pedidos[0]!), latencia_ms: 2_500 });
    expect(Number(f[GLM]!.costo_usd)).toBeGreaterThan(0);
    expect(f[HAIKU]).toMatchObject({ resultado: 'ok', costo_usd: '0.00020000', modelo_respondio: HAIKU });
    expect(lineas).toEqual([expect.objectContaining({ evento: 'ia_respaldo', motivo: 'lento', modelo_principal: GLM, espera_ms: 2_500 })]);
  });

  it.each([
    ['503', { estado: 503 }],
    ['400', { estado: 400 }],
  ] as [string, Plan][])('principal da %s → Haiku; el error no cobra (costo 0)', async (_n, plan) => {
    const { ia, sp, or } = puertoReloj({ [GLM]: plan });
    expect(await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal())).toBe(`hola de ${HAIKU}`);
    await sp.esperar();
    expect(or.pedidos.map((p) => p.model)).toEqual([GLM, HAIKU]);
    expect((await filas())[GLM]).toMatchObject({ resultado: 'error', costo_usd: '0.00000000' });
  });

  it('principal: conexión caída → Haiku; GLM con costo estimado', async () => {
    const { ia, sp, or } = puertoReloj({ [GLM]: { lanzar: new TypeError('network') } });
    expect(await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal())).toBe(`hola de ${HAIKU}`);
    await sp.esperar();
    expect((await filas())[GLM]).toMatchObject({ resultado: 'error', costo_usd: estimado(or.pedidos[0]!) });
  });

  it('principal 402 → sin respaldo (es dinero)', async () => {
    const { ia, sp, or } = puertoReloj({ [GLM]: { estado: 402 } });
    const e = await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal()).catch((x) => x);
    expect(e).toBeInstanceOf(FalloOpenRouter);
    await sp.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'sin_saldo', costo_usd: '0.00000000' })]);
  });

  it('tope del día casi lleno: GLM tarda y su estimado ya no cabe → NO se pide a Haiku; filas `tiempo` + `tope`', async () => {
    // $0.0001 al día: alcanza para empezar (gasto 0) pero no para el estimado del corte (1024 tokens de salida ≈ $0.0015).
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = 0.0001 where producto = 'asistente'`);
    const { ia, sp, or } = puertoReloj({ [GLM]: { tardaMs: 3_000 } });
    const e = await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, senal()).catch((x) => x);
    expect((e as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(String((e as FalloApi).cause)).toMatch(/tope_dia_negocio/);
    await sp.esperar();
    expect(or.pedidos.map((p) => p.model)).toEqual([GLM]);
    const f = await filas();
    expect(f[GLM]).toMatchObject({ resultado: 'tiempo', costo_usd: estimado(or.pedidos[0]!) });
    expect(f[HAIKU]).toMatchObject({ resultado: 'tope', costo_usd: '0.00000000' });
  });

  it('si se corta la señal de quien llama (su tiempo límite), NO hay respaldo: como siempre, `tiempo` con costo NULL', async () => {
    const control = new AbortController();
    let pedidos = 0;
    const { ia, sp } = puertoReloj({}, {
      fetch: async () => {
        pedidos++;
        control.abort();
        throw new DOMException('abortado', 'AbortError');
      },
    });
    const e = await ia.redactar({ tarea: 'asistente', prompt: 'hola' }, control.signal).catch((x) => x);
    expect(e).toBeInstanceOf(FalloOpenRouter);
    await sp.esperar();
    expect(pedidos).toBe(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ modelo_pedido: GLM, resultado: 'tiempo', costo_usd: null })]);
  });

  it('el Lector no usa este límite (una foto tarda más de 2.5 s): un solo pedido con su escalera completa', async () => {
    const { ia, sp, or, reloj } = puertoReloj({ 'qwen/qwen3.7-flash': { tardaMs: 9_000 } });
    await ia.extraer({ tipo: 'imagen', contenido: '/9j/' }, senal()).catch(() => {});
    await sp.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(or.pedidos[0]!.models).toEqual(['qwen/qwen3.7-flash', 'anthropic/claude-haiku-5.5', 'anthropic/claude-sonnet-5.5']);
    expect(reloj.programadas).toEqual([]);
  });
});
