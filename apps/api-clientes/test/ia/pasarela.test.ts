// T-012 tarea 8: pasarela de voz ElevenLabs → OpenRouter con SSE SIMULADO (sin red, sin llaves reales).
// R17 frase fija sin IA · R18 reenvía sin tocar messages/tools · R19 401 sin llamar · R20 usage del último trozo
// R21 pase del negocio · R10 sin texto en bitácora ni logs · dinero: tope antes de llamar, nunca reintentar,
// costo NULL si se corta o no trae usage.
import { Hono } from 'hono';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirSesion, alFallar, inyectarPuertos, rastreo, type Entorno } from '../../src/base';
import { crearBaseLocal, SegundoPlanoSimulado, type BaseLocal } from '../../src/base/simulados';
import { limpiarCacheEscalera } from '../../src/base/ia-escalera';
import { costoEstimadoCorte, FRASES_SIN_IA } from '../../src/base/ia-gasto';
import { URL_OPENROUTER } from '../../src/base/openrouter';
import { bearerValido, crearPasarela, cuerpoParaOpenRouter, razonamientoPara, exentoDeCsrf, FiltroRazonamiento, LectorSse, MAX_TOKENS_TURNO, tipoDeTrozo, type OpcionesPasarela } from '../../src/ia/pasarela';
import { DURACION_PASE_S, firmarPase, verificarPase } from '../../src/ia/pase';
import { GUERO, LUPITA, SECRETO_PRUEBA } from '../apoyo';
import { bitacora, RelojFalso } from './apoyo-ia';

const SECRETO_PASARELA = 'pasarela-secreta-de-prueba-0123456789';
const SECRETO_PASE = 'p'.repeat(40);
const LLAVE_OR = 'sk-or-prueba-asistente';
const ENV = {
  DATABASE_URL: '', SESSION_SECRET: SECRETO_PRUEBA, DEMO: '0', ORIGENES: '',
  OPENROUTER_LLAVE_ASISTENTE: LLAVE_OR, PASARELA_IA_SECRETO: SECRETO_PASARELA, PASE_IA_SECRETO: SECRETO_PASE,
} as unknown as Env;

const MARCA_PROMPT = 'PROMPT_SECRETO_Ana_3312345678';
const MARCA_RESPUESTA = 'RESPUESTA_SECRETA_Corte_150';
const TOOLS = [{ type: 'function', function: { name: 'ver_citas', description: 'Citas del día', parameters: { type: 'object', properties: { dia: { type: 'string' } }, required: [] } } }];
const MENSAJES = [
  { role: 'system', content: 'Eres el asistente del negocio.' },
  { role: 'user', content: `Hola, soy ${MARCA_PROMPT}` },
];

// ── OpenRouter simulado en streaming ────────────────────────────────────────────────────────────────

type PlanSse = { estado?: number; texto?: string; trozos?: string[]; cortarTrasTrozos?: boolean; sinFin?: boolean; lanzar?: Error; colgar?: boolean };

const trozo = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;
const ID = 'gen-1765400000-abcDEF123';
function trozosNormales(op: { costo?: number | null; sinUso?: boolean; modelo?: string } = {}): string[] {
  const base = { id: ID, object: 'chat.completion.chunk', created: 1765400000, model: op.modelo ?? 'z-ai/glm-5.3' };
  const uso = op.costo === null
    ? { prompt_tokens: 3000, completion_tokens: 150, total_tokens: 3150 }
    : { prompt_tokens: 3000, completion_tokens: 150, total_tokens: 3150, cost: op.costo ?? 0.00042 };
  return [
    ': OPENROUTER PROCESSING\n\n',
    trozo({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content: MARCA_RESPUESTA.slice(0, 10) }, finish_reason: null }] }),
    trozo({ ...base, choices: [{ index: 0, delta: { content: MARCA_RESPUESTA.slice(10) }, finish_reason: null }] }),
    trozo({ ...base, choices: [{ index: 0, delta: { content: '' }, finish_reason: 'stop' }] }),
    ...(op.sinUso ? [] : [trozo({ ...base, choices: [{ index: 0, delta: { content: '' }, finish_reason: 'stop' }], usage: uso })]),
    'data: [DONE]\n\n',
  ];
}

class OpenRouterSse {
  readonly pedidos: { url: string; llave: string | null; cuerpo: Record<string, unknown> }[] = [];
  cancelado = false;
  constructor(private readonly plan: PlanSse) {}
  readonly fetch = async (url: string, init: RequestInit): Promise<Response> => {
    this.pedidos.push({ url, llave: new Headers(init.headers).get('authorization'), cuerpo: JSON.parse(String(init.body)) });
    const p = this.plan;
    if (p.lanzar) throw p.lanzar;
    if (p.colgar) {
      return new Promise<Response>((_, rechazar) => {
        init.signal?.addEventListener('abort', () => rechazar(new DOMException('abortado', 'AbortError')));
      });
    }
    if (p.estado && p.estado !== 200) return new Response(p.texto ?? '{}', { status: p.estado });
    const cod = new TextEncoder();
    const trozos = [...(p.trozos ?? trozosNormales())];
    const yo = this;
    const cuerpo = new ReadableStream<Uint8Array>({
      pull(ctrl) {
        const t = trozos.shift();
        if (t !== undefined) return ctrl.enqueue(cod.encode(t));
        if (p.sinFin) return new Promise<void>(() => {});
        if (p.cortarTrasTrozos) return ctrl.error(new TypeError('Network connection lost'));
        ctrl.close();
      },
      cancel() {
        yo.cancelado = true;
      },
    });
    return new Response(cuerpo, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
}

// ── App de prueba: lo que montará index.ts (sin el candado CSRF, ver OBJECIÓN en el reporte) ─────────

let b: BaseLocal;
let logs: string[] = [];

function appCon(or: { fetch: OpenRouterSse['fetch'] }, op: OpcionesPasarela = {}) {
  const a = new Hono<Entorno>();
  a.use('*', rastreo);
  a.use('*', inyectarPuertos({ sql: b.sql }));
  a.onError(alFallar);
  a.post('/entrar/:id', async (c) => {
    await abrirSesion(c, c.req.param('id'));
    return c.body(null, 204);
  });
  let t = 0;
  a.route('/', crearPasarela({ fetch: or.fetch, cronometro: () => (t += 100), ...op }));
  return a;
}

async function pedir(a: Hono<Entorno>, op: { auth?: string | null; cuerpo?: unknown; ruta?: string; env?: Env } = {}) {
  const ec = new SegundoPlanoSimulado();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (op.auth !== null) headers.authorization = op.auth ?? `Bearer ${SECRETO_PASARELA}`;
  const cuerpo = op.cuerpo ?? { model: 'asistente', messages: MENSAJES, tools: TOOLS, temperature: 0.5, max_tokens: 300, stream: true };
  const res = await a.request(op.ruta ?? '/ia/v1/chat/completions', { method: 'POST', headers, body: JSON.stringify(cuerpo) }, op.env ?? ENV, ec);
  return { res, ec };
}

const conPase = async (negocio = GUERO) => ({
  model: 'asistente', messages: MENSAJES, tools: TOOLS, stream: true,
  elevenlabs_extra_body: { pase: (await firmarPase(negocio, SECRETO_PASE)).pase },
});

beforeAll(async () => {
  b = await crearBaseLocal();
});
afterAll(async () => {
  await b.cerrar();
});
beforeEach(async () => {
  limpiarCacheEscalera();
  logs = [];
  const guardar = (...a: unknown[]) => void logs.push(a.map(String).join(' '));
  vi.spyOn(console, 'log').mockImplementation(guardar);
  vi.spyOn(console, 'warn').mockImplementation(guardar);
  vi.spyOn(console, 'error').mockImplementation(guardar);
  await b.pg.exec(`delete from ia_ejecucion; update ia_tope set limite_usd_mes = case producto when 'asistente' then 10 else 5 end, limite_usd_dia_negocio = 0.5`);
});
afterEach(() => {
  vi.restoreAllMocks();
});

// ── R19: llave ──────────────────────────────────────────────────────────────────────────────────────

describe('R19: sin llave correcta → 401 y no llama', () => {
  it.each([
    ['sin header', null],
    ['llave equivocada', 'Bearer otra-cosa'],
    ['sin "Bearer"', SECRETO_PASARELA],
    ['la llave de OpenRouter no sirve aquí', `Bearer ${LLAVE_OR}`],
  ])('%s', async (_n, auth) => {
    const or = new OpenRouterSse({});
    const { res, ec } = await pedir(appCon(or), { auth });
    expect(res.status).toBe(401);
    expect((await res.json()) as unknown).toMatchObject({ error: { codigo: 'NO_AUTORIZADO' } });
    await ec.esperar();
    expect(or.pedidos).toHaveLength(0);
    expect(await bitacora(b.pg)).toHaveLength(0);
  });

  it('si el Worker no tiene PASARELA_IA_SECRETO, nadie entra (ni con "Bearer " vacío)', async () => {
    const or = new OpenRouterSse({});
    const env = { ...ENV, PASARELA_IA_SECRETO: undefined } as unknown as Env;
    expect((await pedir(appCon(or), { env })).res.status).toBe(401);
    expect((await pedir(appCon(or), { env, auth: 'Bearer ' })).res.status).toBe(401);
    expect((await pedir(appCon(or), { env, auth: 'Bearer undefined' })).res.status).toBe(401);
    expect(or.pedidos).toHaveLength(0);
  });

  it('bearerValido compara exacto', async () => {
    expect(await bearerValido(`Bearer ${SECRETO_PASARELA}`, SECRETO_PASARELA)).toBe(true);
    expect(await bearerValido(`bearer ${SECRETO_PASARELA}`, SECRETO_PASARELA)).toBe(true);
    expect(await bearerValido(`Bearer ${SECRETO_PASARELA}x`, SECRETO_PASARELA)).toBe(false);
    expect(await bearerValido(`Bearer ${SECRETO_PASARELA.slice(1)}`, SECRETO_PASARELA)).toBe(false);
    expect(await bearerValido(undefined, SECRETO_PASARELA)).toBe(false);
  });

  it('cuerpo roto o sin messages → 400 sin llamar', async () => {
    const or = new OpenRouterSse({});
    const a = appCon(or);
    expect((await pedir(a, { cuerpo: { model: 'asistente' } })).res.status).toBe(400);
    const ec = new SegundoPlanoSimulado();
    const roto = await a.request('/ia/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${SECRETO_PASARELA}`, 'content-type': 'application/json' }, body: '{no' }, ENV, ec);
    expect(roto.status).toBe(400);
    expect(or.pedidos).toHaveLength(0);
  });
});

// ── R13/R14/R15/R17: tope ───────────────────────────────────────────────────────────────────────────

async function leerFrase(res: Response) {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toContain('text/event-stream');
  const texto = await res.text();
  expect(texto.endsWith('data: [DONE]\n\n')).toBe(true);
  const contenido = texto.split('\n').filter((l) => l.startsWith('data: {')).map((l) => JSON.parse(l.slice(6)))
    .map((o) => o.choices[0].delta.content ?? '').join('');
  return contenido;
}

describe('tope: revisado ANTES de llamar; si topa, frase fija y no llama', () => {
  it('R13: tope del mes en 0 → frase fija, 0 llamadas, fila `tope` con costo 0', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_mes = 0 where producto = 'asistente'`);
    const or = new OpenRouterSse({});
    const { res, ec } = await pedir(appCon(or));
    expect(await leerFrase(res)).toBe(FRASES_SIN_IA.asistente);
    await ec.esperar();
    expect(or.pedidos).toHaveLength(0);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ producto: 'asistente', resultado: 'tope', costo_usd: '0.00000000', negocio_id: null })]);
  });

  it('R14 + R21: con pase, el negocio que ya gastó su tope del día no llama; sin pase sí (solo tope del mes)', async () => {
    await b.pg.query(`insert into ia_ejecucion (negocio_id, producto, tarea, escalon, modelo_pedido, costo_usd, resultado)
      values ($1, 'asistente', 'asistente', 'medio', 'a/b', 0.6, 'ok')`, [GUERO]);
    const or = new OpenRouterSse({});
    const a = appCon(or);
    expect(await leerFrase((await pedir(a, { cuerpo: await conPase(GUERO) })).res)).toBe(FRASES_SIN_IA.asistente);
    expect(or.pedidos).toHaveLength(0);
    // Otro negocio con su pase: pasa.
    const lupita = await pedir(a, { cuerpo: await conPase(LUPITA) });
    await lupita.res.text();
    expect(or.pedidos).toHaveLength(1);
    // Sin pase: negocio vacío, solo tope del mes → pasa.
    const sinPase = await pedir(a);
    await sinPase.res.text();
    expect(or.pedidos).toHaveLength(2);
  });

  it('sin llave de OpenRouter → frase fija y no llama', async () => {
    const or = new OpenRouterSse({});
    const env = { ...ENV, OPENROUTER_LLAVE_ASISTENTE: undefined } as unknown as Env;
    expect(await leerFrase((await pedir(appCon(or), { env })).res)).toBe(FRASES_SIN_IA.asistente);
    expect(or.pedidos).toHaveLength(0);
  });

  it('R15: OpenRouter 402 → frase fija, `sin_saldo` con costo 0 y UNA sola llamada', async () => {
    const or = new OpenRouterSse({ estado: 402, texto: '{"error":{"code":402,"message":"Insufficient credits"}}' });
    const { res, ec } = await pedir(appCon(or));
    expect(await leerFrase(res)).toBe(FRASES_SIN_IA.asistente);
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'sin_saldo', costo_usd: '0.00000000' })]);
  });

  it('R15: 403 "Key limit exceeded" → `tope`', async () => {
    const or = new OpenRouterSse({ estado: 403, texto: '{"error":{"code":403,"message":"Key limit exceeded"}}' });
    const { res, ec } = await pedir(appCon(or));
    expect(await leerFrase(res)).toBe(FRASES_SIN_IA.asistente);
    await ec.esperar();
    expect((await bitacora(b.pg))[0]).toMatchObject({ resultado: 'tope' });
  });

  it('500 de OpenRouter en el principal y en el respaldo → 503 IA_NO_DISPONIBLE, una llamada por modelo, costo 0', async () => {
    const or = new OpenRouterSse({ estado: 500 });
    const { res, ec } = await pedir(appCon(or));
    expect(res.status).toBe(503);
    expect((await res.json()) as unknown).toMatchObject({ error: { codigo: 'IA_NO_DISPONIBLE' } });
    await ec.esperar();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual(['z-ai/glm-5.3', 'anthropic/claude-haiku-5.5']);
    expect((await bitacora(b.pg)).map((f) => [f.modelo_pedido, f.resultado, f.costo_usd]).sort()).toEqual([
      ['anthropic/claude-haiku-5.5', 'error', '0.00000000'], ['z-ai/glm-5.3', 'error', '0.00000000'],
    ]);
  });
});

// ── R18/R20: stream normal ──────────────────────────────────────────────────────────────────────────

describe('stream normal', () => {
  it('R18: reenvía messages y tools sin tocar; el principal solo (sin `models`); stream; quita extra_body; llave del asistente', async () => {
    const or = new OpenRouterSse({});
    const cuerpo = { ...(await conPase()), temperature: 0.5, max_tokens: 300, user_id: 'conv_123' };
    const { res } = await pedir(appCon(or), { cuerpo });
    await res.text();
    expect(or.pedidos).toHaveLength(1);
    const [p] = or.pedidos;
    expect(p!.url).toBe(URL_OPENROUTER);
    expect(p!.llave).toBe(`Bearer ${LLAVE_OR}`);
    expect(p!.cuerpo.messages).toEqual(MENSAJES);
    expect(p!.cuerpo.tools).toEqual(TOOLS);
    expect(p!.cuerpo).toMatchObject({ temperature: 0.5, max_tokens: 300, stream: true });
    expect(p!.cuerpo.model).toBe('z-ai/glm-5.3');
    expect(p!.cuerpo).not.toHaveProperty('models'); // el respaldo lo decide la pasarela (lento o error), no OpenRouter
    expect(p!.cuerpo).not.toHaveProperty('elevenlabs_extra_body');
    expect(p!.cuerpo).not.toHaveProperty('user_id');
  });

  it('R18 + R20: devuelve los trozos tal cual y anota el costo del `usage` del último trozo, con el negocio del pase', async () => {
    const or = new OpenRouterSse({});
    const { res, ec } = await pedir(appCon(or), { cuerpo: await conPase() });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(await res.text()).toBe(trozosNormales().join(''));
    await ec.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({
      negocio_id: GUERO, producto: 'asistente', tarea: 'asistente', escalon: 'medio', modelo_pedido: 'z-ai/glm-5.3',
      modelo_respondio: 'z-ai/glm-5.3', generacion_id: ID, tokens_entrada: 3000, tokens_salida: 150,
      costo_usd: '0.00042000', resultado: 'ok',
    })]);
    expect(Number((await bitacora(b.pg))[0]!.latencia_ms)).toBeGreaterThan(0);
  });

  it('alias /ia/v1 hace lo mismo', async () => {
    const or = new OpenRouterSse({});
    const { res } = await pedir(appCon(or), { ruta: '/ia/v1' });
    expect(await res.text()).toBe(trozosNormales().join(''));
    expect(or.pedidos).toHaveLength(1);
  });

  it('pase falso, vencido o de otro secreto → negocio vacío en la bitácora', async () => {
    const or = new OpenRouterSse({});
    const a = appCon(or);
    const malos = [
      'abc.def',
      (await firmarPase(GUERO, 'otro-secreto-'.repeat(4))).pase,
      (await firmarPase(GUERO, SECRETO_PASE, Date.now() - (DURACION_PASE_S + 1) * 1000)).pase,
    ];
    for (const pase of malos) {
      const { res, ec } = await pedir(a, { cuerpo: { messages: MENSAJES, elevenlabs_extra_body: { pase } } });
      await res.text();
      await ec.esperar();
    }
    const filas = await bitacora(b.pg);
    expect(filas).toHaveLength(3);
    expect(filas.every((f) => f.negocio_id === null)).toBe(true);
  });
});

// ── Cortes: costo NULL y sin reintento ──────────────────────────────────────────────────────────────

describe('cortes: costo desconocido (NULL, nunca 0) y sin reintento', () => {
  it('OpenRouter corta el stream a media respuesta', async () => {
    const or = new OpenRouterSse({ trozos: trozosNormales().slice(0, 3), cortarTrasTrozos: true });
    const { res, ec } = await pedir(appCon(or));
    await expect(res.text()).rejects.toThrow();
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'error', costo_usd: null, modelo_respondio: 'z-ai/glm-5.3' })]);
  });

  it('stream completo pero sin `usage` → costo NULL', async () => {
    const or = new OpenRouterSse({ trozos: trozosNormales({ sinUso: true }) });
    const { res, ec } = await pedir(appCon(or));
    await res.text();
    await ec.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'ok', costo_usd: null })]);
  });

  it('`usage` sin `cost` → costo NULL pero con tokens', async () => {
    const or = new OpenRouterSse({ trozos: trozosNormales({ costo: null }) });
    const { res, ec } = await pedir(appCon(or));
    await res.text();
    await ec.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ costo_usd: null, tokens_entrada: 3000, tokens_salida: 150 })]);
  });

  it('trozo de error a media respuesta (HTTP 200) → `error`; el costo del usage si vino', async () => {
    const base = { id: ID, object: 'chat.completion.chunk', model: 'openai/gpt-6-luna' };
    const trozos = [
      trozo({ ...base, choices: [{ index: 0, delta: { content: 'Hola' }, finish_reason: null }] }),
      trozo({ ...base, error: { code: 502, message: 'Provider disconnected mid-stream' }, choices: [{ index: 0, delta: { content: '' }, finish_reason: 'error' }] }),
    ];
    const or = new OpenRouterSse({ trozos });
    const { res, ec } = await pedir(appCon(or));
    expect(await res.text()).toBe(trozos.join('')); // ElevenLabs ve el error tal cual
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'error', costo_usd: null, modelo_respondio: 'openai/gpt-6-luna' })]);
  });

  it('ElevenLabs cuelga a media respuesta (el usuario interrumpe) → se cancela OpenRouter y costo NULL', async () => {
    const or = new OpenRouterSse({});
    const { res, ec } = await pedir(appCon(or));
    const lector = res.body!.getReader();
    await lector.read();
    await lector.cancel('interrumpido');
    await ec.esperar();
    expect(or.cancelado).toBe(true);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'error', costo_usd: null })]);
  });

  it('fetch falla sin respuesta (principal y respaldo) → 503; principal con costo ESTIMADO, respaldo NULL; una llamada por modelo', async () => {
    const or = new OpenRouterSse({ lanzar: new TypeError('fetch failed') });
    const { res, ec } = await pedir(appCon(or));
    expect(res.status).toBe(503);
    await ec.esperar();
    expect(or.pedidos).toHaveLength(2);
    const estimado = costoEstimadoCorte(JSON.stringify(or.pedidos[0]!.cuerpo).length, or.pedidos[0]!.cuerpo.max_tokens);
    const filas = await bitacora(b.pg);
    expect(filas.find((f) => f.modelo_pedido === 'z-ai/glm-5.3')).toMatchObject({ resultado: 'error', costo_usd: estimado.toFixed(8) });
    expect(filas.find((f) => f.modelo_pedido === 'anthropic/claude-haiku-5.5')).toMatchObject({ resultado: 'error', costo_usd: null });
  });

  it('OpenRouter no contesta a tiempo (ni el principal ni el respaldo) → 503, `tiempo`, una llamada por modelo', async () => {
    const or = new OpenRouterSse({ colgar: true });
    const { res, ec } = await pedir(appCon(or, { esperaPrincipalMs: 20, esperaRespaldoMs: 20, esperaMaxMs: 20 }));
    expect(res.status).toBe(503);
    await ec.esperar();
    expect(or.pedidos).toHaveLength(2);
    const filas = await bitacora(b.pg);
    expect(filas.map((f) => f.resultado)).toEqual(['tiempo', 'tiempo']);
    expect(filas.find((f) => f.modelo_pedido === 'anthropic/claude-haiku-5.5')!.costo_usd).toBeNull();
    expect(Number(filas.find((f) => f.modelo_pedido === 'z-ai/glm-5.3')!.costo_usd)).toBeGreaterThan(0);
  });
});

// ── R10: sin texto ──────────────────────────────────────────────────────────────────────────────────

describe('R10: nada del prompt ni de la respuesta en la bitácora ni en los logs; ningún secreto en los logs', () => {
  it.each([
    ['normal', {}],
    ['cortado', { trozos: trozosNormales().slice(0, 3), cortarTrasTrozos: true }],
    ['402', { estado: 402, texto: `{"error":{"message":"${MARCA_RESPUESTA}"}}` }],
    ['500', { estado: 500, texto: `{"error":{"message":"${MARCA_RESPUESTA}"}}` }],
  ] as [string, PlanSse][])('%s', async (_n, plan) => {
    const or = new OpenRouterSse(plan);
    const { res, ec } = await pedir(appCon(or), { cuerpo: await conPase() });
    await res.text().catch(() => {});
    await ec.esperar();
    const filas = JSON.stringify(await bitacora(b.pg));
    const todo = filas + '\n' + logs.join('\n');
    expect(logs.length).toBeGreaterThan(0);
    for (const prohibido of [MARCA_PROMPT, MARCA_RESPUESTA, MARCA_RESPUESTA.slice(0, 10), SECRETO_PASARELA, LLAVE_OR, SECRETO_PASE, 'Eres el asistente']) {
      expect(todo, prohibido).not.toContain(prohibido);
    }
  });

  it('el lector SSE solo guarda metadatos', () => {
    const l = new LectorSse();
    for (const t of trozosNormales()) l.procesar(t);
    l.cerrar();
    expect(JSON.stringify(l)).not.toContain(MARCA_RESPUESTA.slice(0, 10));
    expect(l).toMatchObject({ terminado: true, conError: false, modelo: 'z-ai/glm-5.3', uso: { costoUsd: 0.00042 } });
  });

  it('el lector SSE aguanta trozos partidos a la mitad de una línea y CRLF', () => {
    const l = new LectorSse();
    const todo = trozosNormales().join('').replace(/\n/g, '\r\n');
    for (let i = 0; i < todo.length; i += 7) l.procesar(todo.slice(i, i + 7));
    l.cerrar();
    expect(l.uso).toEqual({ tokensEntrada: 3000, tokensSalida: 150, costoUsd: 0.00042 });
    expect(l.terminado).toBe(true);
  });
});

// ── R21: pase ───────────────────────────────────────────────────────────────────────────────────────

describe('R21: pase del negocio', () => {
  it('firma y verifica; vence en 30 min; no acepta otro secreto, cambios ni secretos cortos', async () => {
    const ahora = Date.UTC(2026, 11, 15, 18);
    const { pase, vence } = await firmarPase(GUERO, SECRETO_PASE, ahora);
    expect(vence).toBe(new Date(ahora + DURACION_PASE_S * 1000).toISOString());
    expect(await verificarPase(pase, SECRETO_PASE, ahora)).toBe(GUERO);
    expect(await verificarPase(pase, SECRETO_PASE, ahora + DURACION_PASE_S * 1000)).toBeNull();
    expect(await verificarPase(pase, 'q'.repeat(40), ahora)).toBeNull();
    const [datos, firma] = pase.split('.');
    const otro = btoa(JSON.stringify({ n: LUPITA, v: 9_999_999_999 })).replace(/=+$/, '');
    expect(await verificarPase(`${otro}.${firma}`, SECRETO_PASE, ahora)).toBeNull();
    expect(await verificarPase(`${datos}.${firma}x`, SECRETO_PASE, ahora)).toBeNull();
    expect(await verificarPase(undefined, SECRETO_PASE, ahora)).toBeNull();
    expect(await verificarPase(pase, 'corto', ahora)).toBeNull();
    await expect(firmarPase(GUERO, 'corto')).rejects.toThrow();
    await expect(firmarPase('no-es-uuid', SECRETO_PASE)).rejects.toThrow();
  });

  it('POST /ia/pase: sin sesión 401; con sesión da un pase de SU negocio', async () => {
    const a = appCon(new OpenRouterSse({}));
    expect((await a.request('/ia/pase', { method: 'POST' }, ENV)).status).toBe(401);
    const entrar = await a.request(`/entrar/${GUERO}`, { method: 'POST' }, ENV);
    const cookie = (entrar.headers.get('set-cookie') ?? '').split(';')[0]!;
    const res = await a.request('/ia/pase', { method: 'POST', headers: { cookie } }, ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { pase } = (await res.json()) as { pase: string };
    expect(await verificarPase(pase, SECRETO_PASE)).toBe(GUERO);
  });
});

// ── Ajustes de la revisión ──────────────────────────────────────────────────────────────────────────

describe('revisión 1: lista blanca de campos y tope de max_tokens', () => {
  it('solo pasan messages, tools, tool_choice, temperature y max_tokens; se tira plugins, provider, reasoning…', async () => {
    const or = new OpenRouterSse({});
    const cuerpo = {
      ...(await conPase()), tool_choice: 'auto', temperature: 0.3, max_tokens: 5000, user_id: 'conv_1',
      plugins: [{ id: 'web' }], provider: { order: ['caro'] }, reasoning: { effort: 'high' }, top_p: 0.1,
      models: ['openai/o9-carisimo'], model: 'openai/o9-carisimo', usage: { include: true }, transforms: ['x'],
    };
    const { res } = await pedir(appCon(or), { cuerpo });
    await res.text();
    const enviado = or.pedidos[0]!.cuerpo;
    expect(Object.keys(enviado).sort()).toEqual(['max_tokens', 'messages', 'model', 'reasoning', 'stream', 'temperature', 'tool_choice', 'tools']);
    // `reasoning` es el NUESTRO (GLM piensa poco), nunca el que mandó ElevenLabs.
    expect(enviado).toMatchObject({ tool_choice: 'auto', temperature: 0.3, max_tokens: MAX_TOKENS_TURNO, stream: true, model: 'z-ai/glm-5.3', reasoning: { effort: 'low' } });
    expect(enviado.messages).toEqual(MENSAJES);
    expect(enviado.tools).toEqual(TOOLS);
  });

  it('max_tokens: respeta uno menor, topa uno mayor y pone el tope si falta o viene raro', () => {
    const m = ['a/b'];
    expect(cuerpoParaOpenRouter({ messages: [], max_tokens: 300 }, m).max_tokens).toBe(300);
    expect(cuerpoParaOpenRouter({ messages: [], max_tokens: 99_999 }, m).max_tokens).toBe(MAX_TOKENS_TURNO);
    expect(cuerpoParaOpenRouter({ messages: [] }, m).max_tokens).toBe(MAX_TOKENS_TURNO);
    expect(cuerpoParaOpenRouter({ messages: [], max_tokens: -5 }, m).max_tokens).toBe(MAX_TOKENS_TURNO);
    expect(cuerpoParaOpenRouter({ messages: [], max_tokens: '5000' }, m).max_tokens).toBe(MAX_TOKENS_TURNO);
    expect(MAX_TOKENS_TURNO).toBe(1024);
  });
});

describe('revisión 2: PASARELA_IA_SECRETO de al menos 32 caracteres', () => {
  it('un secreto corto no deja entrar a nadie, ni con la llave exacta', async () => {
    const corto = 'c'.repeat(31);
    const or = new OpenRouterSse({});
    const env = { ...ENV, PASARELA_IA_SECRETO: corto } as unknown as Env;
    expect((await pedir(appCon(or), { env, auth: `Bearer ${corto}` })).res.status).toBe(401);
    expect(or.pedidos).toHaveLength(0);
    expect(await bearerValido(`Bearer ${corto}`, corto)).toBe(false);
    expect(await bearerValido(`Bearer ${'c'.repeat(32)}`, 'c'.repeat(32))).toBe(true);
  });
});

describe('revisión 3: tiempo máximo del stream', () => {
  it('un stream que no termina se corta: `tiempo`, costo NULL, OpenRouter cancelado, una llamada', async () => {
    const or = new OpenRouterSse({ trozos: trozosNormales().slice(0, 2), sinFin: true });
    const { res, ec } = await pedir(appCon(or, { tiempoMaxStreamMs: 50 }));
    expect(res.status).toBe(200);
    await expect(res.text()).rejects.toThrow(/tiempo/);
    await ec.esperar();
    expect(or.cancelado).toBe(true);
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'tiempo', costo_usd: null })]);
  });

  it('un stream que termina a tiempo no se ve afectado (una sola fila, `ok`)', async () => {
    const or = new OpenRouterSse({});
    const { res, ec } = await pedir(appCon(or, { tiempoMaxStreamMs: 5_000 }));
    expect(await res.text()).toBe(trozosNormales().join(''));
    await ec.esperar();
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ resultado: 'ok', costo_usd: '0.00042000' })]);
  });
});

describe('revisión 4: regla exacta de excepción CSRF', () => {
  it.each([
    ['/ia/v1', true],
    ['/ia/v1/', true],
    ['/ia/v1/chat/completions', true],
    ['/ia/pase', false],
    ['/ia/v10', false],
    ['/ia/v1x/chat/completions', false],
    ['/ia', false],
    ['/IA/v1', false],
    ['/otra/ia/v1', false],
    ['/reservas', false],
  ])('%s → %s', (ruta, exento) => {
    expect(exentoDeCsrf(ruta)).toBe(exento);
  });
});

// ── Respaldo por lentitud o error: GLM 5.3 principal, Haiku 5.5 respaldo (Eddy, 11 dic) ─────────────

const GLM = 'z-ai/glm-5.3';
const HAIKU = 'anthropic/claude-haiku-5.5';

type PlanModelo = { tardaEncabezadosMs?: number; tardaPrimerTrozoMs?: number; tardaAntesDe?: { indice: number; ms: number }; estado?: number; texto?: string; lanzar?: Error; trozos?: string[]; costo?: number };

/** OpenRouter simulado que responde según `model` y "tarda" moviendo el reloj falso (sin esperar de verdad). */
class OpenRouterPorModelo {
  readonly pedidos: { cuerpo: Record<string, unknown> }[] = [];
  readonly cancelados = new Set<string>();
  constructor(private readonly reloj: RelojFalso, private readonly planes: Record<string, PlanModelo>) {}
  readonly fetch = async (_url: string, init: RequestInit): Promise<Response> => {
    const cuerpo = JSON.parse(String(init.body)) as Record<string, unknown>;
    this.pedidos.push({ cuerpo });
    const modelo = String(cuerpo.model);
    const p = this.planes[modelo] ?? {};
    if (p.tardaEncabezadosMs) {
      this.reloj.avanzar(p.tardaEncabezadosMs, () => !!init.signal?.aborted);
      if (init.signal?.aborted) throw new DOMException('abortado', 'AbortError');
    }
    if (p.lanzar) throw p.lanzar;
    if (p.estado) return new Response(p.texto ?? '{}', { status: p.estado });
    const cod = new TextEncoder();
    const trozos = [...(p.trozos ?? trozosNormales({ modelo, costo: p.costo }))];
    let primero = true;
    let indice = 0;
    const yo = this;
    const sse = new ReadableStream<Uint8Array>({
      pull(ctrl) {
        const t = trozos.shift();
        if (t === undefined) return ctrl.close();
        if (p.tardaAntesDe?.indice === indice++) yo.reloj.avanzar(p.tardaAntesDe.ms, () => !!init.signal?.aborted);
        if (primero && t.startsWith('data:')) {
          primero = false;
          if (p.tardaPrimerTrozoMs) yo.reloj.avanzar(p.tardaPrimerTrozoMs, () => !!init.signal?.aborted);
        }
        try {
          ctrl.enqueue(cod.encode(t));
        } catch {
          /* ya cancelado */
        }
      },
      cancel() {
        yo.cancelados.add(modelo);
      },
    });
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
}

function appConReloj(or: { fetch: OpenRouterSse['fetch'] }, reloj: RelojFalso, op: OpcionesPasarela = {}) {
  return appCon(or, { cronometro: reloj.cronometro, programar: reloj.programar, ...op });
}

/** Líneas de log JSON con ese evento. */
const eventos = (evento: string) => logs.flatMap((l) => {
  try {
    const o = JSON.parse(l) as Record<string, unknown>;
    return o.evento === evento ? [o] : [];
  } catch {
    return [];
  }
});

const filasPorModelo = async () => Object.fromEntries((await bitacora(b.pg)).map((f) => [String(f.modelo_pedido), f]));
const estimadoDe = (or: OpenRouterPorModelo) =>
  costoEstimadoCorte(JSON.stringify(or.pedidos[0]!.cuerpo).length, or.pedidos[0]!.cuerpo.max_tokens).toFixed(8);

describe('respaldo: GLM principal, Haiku si GLM tarda más de 2.5 s al primer trozo o falla', () => {
  it('la escalera del asistente es GLM → Haiku y el límite por defecto es 2500 ms', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, {});
    const { res } = await pedir(appConReloj(or, reloj));
    await res.text();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM]);
    expect(reloj.programadas[0]).toBe(2_500);
  });

  it('IA_ESPERA_MS cambia el límite sin tocar código', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, {});
    const { res } = await pedir(appConReloj(or, reloj), { env: { ...ENV, IA_ESPERA_MS: '1800' } as unknown as Env });
    await res.text();
    expect(reloj.programadas[0]).toBe(1_800);
  });

  it('principal rápido (800 ms) → solo GLM; una fila con su costo real; log con primer trozo, modelo y respaldo: false', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { tardaPrimerTrozoMs: 800 } });
    const { res, ec } = await pedir(appConReloj(or, reloj), { cuerpo: await conPase() });
    expect(await res.text()).toBe(trozosNormales({ modelo: GLM }).join(''));
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ modelo_pedido: GLM, modelo_respondio: GLM, resultado: 'ok', costo_usd: '0.00042000' })]);
    expect(eventos('ia_pasarela')).toEqual([expect.objectContaining({ primer_trozo_ms: 800, modelo: GLM, modelo_pedido: GLM, respaldo: false, completo: true })]);
    expect(eventos('ia_pasarela_respaldo')).toHaveLength(0);
  });

  it.each([
    ['el primer trozo tarda 3 s', { tardaPrimerTrozoMs: 3_000 }],
    ['los encabezados tardan 3 s', { tardaEncabezadosMs: 3_000 }],
  ] as [string, PlanModelo][])('%s → corta GLM a los 2.5 s y contesta Haiku; GLM con costo ESTIMADO, Haiku con el real', async (_n, plan) => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: plan, [HAIKU]: { costo: 0.0003 } });
    const { res, ec } = await pedir(appConReloj(or, reloj), { cuerpo: await conPase() });
    // ElevenLabs recibe SOLO lo de Haiku (nada de lo que GLM alcanzó a mandar).
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU, costo: 0.0003 }).join(''));
    await ec.esperar();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM, HAIKU]);
    expect(or.pedidos[1]!.cuerpo).not.toHaveProperty('models');
    expect(or.pedidos[1]!.cuerpo.messages).toEqual(MENSAJES); // el mismo turno, sin tocar
    if (plan.tardaPrimerTrozoMs) expect(or.cancelados.has(GLM)).toBe(true); // se le cortó a OpenRouter
    // Dinero: dos filas. GLM pudo cobrar → estimado conservador (> 0, cuenta en el tope). Haiku → usage.cost.
    const f = await filasPorModelo();
    expect(Object.keys(f).sort()).toEqual([HAIKU, GLM]);
    expect(f[GLM]).toMatchObject({ resultado: 'tiempo', costo_usd: estimadoDe(or), negocio_id: GUERO, latencia_ms: 2_500 });
    expect(Number(f[GLM]!.costo_usd)).toBeGreaterThan(0);
    expect(f[HAIKU]).toMatchObject({ resultado: 'ok', costo_usd: '0.00030000', modelo_respondio: HAIKU, negocio_id: GUERO });
    // El tope de hoy ya ve las dos (nada se perdió ni se contó doble).
    const gasto = (await b.pg.query<{ g: string }>(`select sum(costo_usd)::text g from ia_ejecucion where negocio_id = $1`, [GUERO])).rows[0]!.g;
    expect(Number(gasto)).toBeCloseTo(Number(estimadoDe(or)) + 0.0003, 8);
    // Medición: primer trozo real (desde la petición) = 2.5 s de espera + lo de Haiku; respaldo: true.
    expect(eventos('ia_pasarela')).toEqual([expect.objectContaining({
      modelo: HAIKU, modelo_pedido: HAIKU, respaldo: true, motivo_respaldo: 'lento', espera_principal_ms: 2_500, primer_trozo_ms: 2_500, completo: true,
    })]);
    expect(eventos('ia_pasarela_respaldo')).toEqual([expect.objectContaining({ motivo: 'lento', modelo_principal: GLM, espera_ms: 2_500 })]);
    // Sin texto ni secretos en ningún log.
    for (const prohibido of [MARCA_PROMPT, MARCA_RESPUESTA.slice(0, 10), SECRETO_PASE, LLAVE_OR]) expect(logs.join('\n')).not.toContain(prohibido);
  });

  it('principal da error 500 → Haiku contesta; el 500 no cobra (costo 0)', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { estado: 500 } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    await ec.esperar();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM, HAIKU]);
    const f = await filasPorModelo();
    expect(f[GLM]).toMatchObject({ resultado: 'error', costo_usd: '0.00000000' });
    expect(f[HAIKU]).toMatchObject({ resultado: 'ok', costo_usd: '0.00042000' });
    expect(eventos('ia_pasarela')).toEqual([expect.objectContaining({ respaldo: true, motivo_respaldo: 'error', modelo: HAIKU })]);
  });

  it('principal: se cae la conexión → Haiku; GLM con costo estimado (pudo llegar y cobrarse)', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { lanzar: new TypeError('fetch failed') } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    await ec.esperar();
    const f = await filasPorModelo();
    expect(f[GLM]).toMatchObject({ resultado: 'error', costo_usd: estimadoDe(or) });
    expect(f[HAIKU]).toMatchObject({ resultado: 'ok' });
  });

  it('principal: trozo de error ANTES de la primera palabra → Haiku', async () => {
    const reloj = new RelojFalso();
    const error = trozo({ id: ID, model: GLM, error: { code: 502, message: 'Provider down' }, choices: [{ index: 0, delta: { content: '' }, finish_reason: 'error' }] });
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { trozos: [': OPENROUTER PROCESSING\n\n', error] } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    await ec.esperar();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM, HAIKU]);
    expect((await filasPorModelo())[GLM]).toMatchObject({ resultado: 'error', modelo_respondio: GLM });
  });

  it('principal 402 (sin saldo) → frase fija, SIN respaldo (la llave es la misma)', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { estado: 402, texto: '{"error":{"code":402}}' } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(await leerFrase(res)).toBe(FRASES_SIN_IA.asistente);
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ modelo_pedido: GLM, resultado: 'sin_saldo', costo_usd: '0.00000000' })]);
  });

  it('tope del día casi lleno: GLM tarda, su estimado ya no cabe → NO se pide a Haiku; frase fija; filas `tiempo` + `tope`', async () => {
    // $0.0001 al día: alcanza para empezar (gasto 0) pero no para el estimado del corte (~$0.0015).
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = 0.0001 where producto = 'asistente'`);
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { tardaPrimerTrozoMs: 3_000 } });
    const { res, ec } = await pedir(appConReloj(or, reloj), { cuerpo: await conPase() });
    expect(await leerFrase(res)).toBe(FRASES_SIN_IA.asistente);
    await ec.esperar();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM]);
    const f = await filasPorModelo();
    expect(f[GLM]).toMatchObject({ resultado: 'tiempo', costo_usd: estimadoDe(or) });
    expect(f[HAIKU]).toMatchObject({ resultado: 'tope', costo_usd: '0.00000000' });
    expect(eventos('ia_pasarela_sin_ia')).toEqual([expect.objectContaining({ motivo: 'tope_dia_negocio', respaldo: true, motivo_respaldo: 'lento' })]);
  });

  it('tope del día casi lleno pero el principal dio 500 (costo 0) → sí se pide a Haiku', async () => {
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = 0.0001 where producto = 'asistente'`);
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { estado: 500 } });
    const { res } = await pedir(appConReloj(or, reloj), { cuerpo: await conPase() });
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM, HAIKU]);
  });

  it('el respaldo no tiene el límite de 2.5 s: Haiku tarda 7 s al primer contenido y aun así contesta', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { estado: 503 }, [HAIKU]: { tardaPrimerTrozoMs: 7_000 } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    await ec.esperar();
    expect((await filasPorModelo())[HAIKU]).toMatchObject({ resultado: 'ok' });
    expect(eventos('ia_pasarela')).toEqual([expect.objectContaining({ respaldo: true, primer_trozo_ms: 7_000 })]);
  });

  it('pero el respaldo tiene a lo más 8 s: Haiku tarda 9 s → se corta, 503, `tiempo` con costo NULL (que ElevenLabs no cuelgue)', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { tardaPrimerTrozoMs: 3_000 }, [HAIKU]: { tardaPrimerTrozoMs: 9_000 } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(res.status).toBe(503);
    await ec.esperar();
    expect(reloj.programadas.slice(0, 2)).toEqual([2_500, 8_000]);
    expect(or.cancelados.has(HAIKU)).toBe(true);
    const f = await filasPorModelo();
    expect(f[GLM]).toMatchObject({ resultado: 'tiempo' });
    expect(f[HAIKU]).toMatchObject({ resultado: 'tiempo', costo_usd: null, latencia_ms: 8_000 });
  });

  it('una vez que GLM empezó a hablar, un corte a media respuesta NO pasa a Haiku (cobraría doble)', async () => {
    const reloj = new RelojFalso();
    const or = new OpenRouterSse({ trozos: trozosNormales({ modelo: GLM }).slice(0, 3), cortarTrasTrozos: true });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    await expect(res.text()).rejects.toThrow();
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(await bitacora(b.pg)).toEqual([expect.objectContaining({ modelo_pedido: GLM, resultado: 'error', costo_usd: null })]);
  });
});

// ── Revisión: el reloj se detiene con CONTENIDO real; el razonamiento nunca va a la voz ──────────────

const base = { id: ID, object: 'chat.completion.chunk', created: 1765400000 };
const razonamiento = (modelo: string, txt: string) => trozo({ ...base, model: modelo, choices: [{ index: 0, delta: { reasoning: txt }, finish_reason: null }] });
const soloRol = (modelo: string) => trozo({ ...base, model: modelo, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }] });
const RAZON = 'PIENSO_EN_SECRETO';

describe('revisión: primer contenido real y razonamiento', () => {
  it('GLM manda razonamiento por 3 s y luego texto → gana Haiku y nada del razonamiento llega a ElevenLabs', async () => {
    const reloj = new RelojFalso();
    const trozosGlm = [': OPENROUTER PROCESSING\n\n', razonamiento(GLM, `${RAZON} 1`), razonamiento(GLM, `${RAZON} 2`), ...trozosNormales({ modelo: GLM }).slice(1)];
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { trozos: trozosGlm, tardaAntesDe: { indice: 3, ms: 3_000 } } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    const texto = await res.text();
    expect(texto).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    expect(texto).not.toContain(RAZON);
    await ec.esperar();
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM, HAIKU]);
    expect((await filasPorModelo())[GLM]).toMatchObject({ resultado: 'tiempo' });
  });

  it('un trozo solo de rol (vacío) no detiene el reloj: GLM manda el rol enseguida y el texto a los 3 s → gana Haiku', async () => {
    const reloj = new RelojFalso();
    const trozosGlm = [soloRol(GLM), ...trozosNormales({ modelo: GLM }).slice(1)];
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { trozos: trozosGlm, tardaAntesDe: { indice: 1, ms: 3_000 } } });
    const { res } = await pedir(appConReloj(or, reloj));
    expect(await res.text()).toBe(trozosNormales({ modelo: HAIKU }).join(''));
    expect(or.pedidos.map((p) => p.cuerpo.model)).toEqual([GLM, HAIKU]);
  });

  it('tool_calls cuentan como contenido: GLM llama una herramienta a tiempo → gana GLM', async () => {
    const reloj = new RelojFalso();
    const herramienta = trozo({ ...base, model: GLM, choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'ver_citas', arguments: '{}' } }] }, finish_reason: null }] });
    const fin = trozo({ ...base, model: GLM, choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.0001 } });
    const trozosGlm = [soloRol(GLM), herramienta, fin, 'data: [DONE]\n\n'];
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { trozos: trozosGlm, tardaAntesDe: { indice: 1, ms: 1_000 } } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    expect(await res.text()).toBe(trozosGlm.join(''));
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect(eventos('ia_pasarela')).toEqual([expect.objectContaining({ respaldo: false, primer_trozo_ms: 1_000, modelo: GLM })]);
  });

  it('GLM piensa rápido y contesta a tiempo → gana GLM, pero su razonamiento NO se manda a la voz (antes ni después del texto)', async () => {
    const reloj = new RelojFalso();
    const normales = trozosNormales({ modelo: GLM });
    const trozosGlm = [normales[0]!, razonamiento(GLM, `${RAZON} a`), normales[1]!, razonamiento(GLM, `${RAZON} b`), ...normales.slice(2)];
    const or = new OpenRouterPorModelo(reloj, { [GLM]: { trozos: trozosGlm, tardaAntesDe: { indice: 2, ms: 1_200 } } });
    const { res, ec } = await pedir(appConReloj(or, reloj));
    const texto = await res.text();
    expect(texto).toBe(normales.join('')); // exactamente lo de siempre, sin las líneas de razonamiento
    await ec.esperar();
    expect(or.pedidos).toHaveLength(1);
    expect((await filasPorModelo())[GLM]).toMatchObject({ resultado: 'ok', costo_usd: '0.00042000' });
  });

  it('FiltroRazonamiento: sin razonamiento la salida es idéntica aunque lleguen trozos partidos y CRLF', () => {
    for (const fin of ['\n', '\r\n']) {
      const todo = trozosNormales().join('').replace(/\n/g, fin);
      const f = new FiltroRazonamiento();
      let salida = '';
      for (let i = 0; i < todo.length; i += 7) salida += f.procesar(todo.slice(i, i + 7));
      salida += f.cerrar();
      expect(salida).toBe(todo);
    }
  });

  it('tipoDeTrozo: contenido, razonamiento u otro', () => {
    const t = (delta: unknown) => tipoDeTrozo({ choices: [{ delta }] });
    expect(t({ content: 'Hola' })).toBe('contenido');
    expect(t({ tool_calls: [{ id: 'x' }] })).toBe('contenido');
    expect(t({ content: '' })).toBe('otro');
    expect(t({ content: '   ' })).toBe('otro');
    expect(t({ role: 'assistant' })).toBe('otro');
    expect(t({ reasoning: 'mmm' })).toBe('razonamiento');
    expect(t({ content: '', reasoning_details: [{ type: 'reasoning.text' }] })).toBe('razonamiento');
    expect(tipoDeTrozo({ usage: { cost: 1 } })).toBe('otro');
  });
});

describe('razonamiento de GLM en voz', () => {
  it('a GLM se le pide pensar poco (habla en < 1 s); a Haiku no se le manda nada', () => {
    expect(cuerpoParaOpenRouter({ messages: [] }, ['z-ai/glm-5.3']).reasoning).toEqual({ effort: 'low' });
    expect(cuerpoParaOpenRouter({ messages: [] }, ['anthropic/claude-haiku-5.5']).reasoning).toBeUndefined();
    expect(razonamientoPara(undefined)).toBeNull();
  });
  it('lo que mande ElevenLabs en reasoning se sigue tirando', () => {
    expect(cuerpoParaOpenRouter({ messages: [], reasoning: { effort: 'high' } }, ['anthropic/claude-haiku-5.5']).reasoning).toBeUndefined();
  });
});
