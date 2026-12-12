// T-047 · /decir: voz IQUORA por ElevenLabs TTS. Solo frases del onboarding, cacheadas, y falla limpio (401/402/sin red).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { FORMATO_TTS, MODELO_TTS, type Env } from './index';
import { fraseFin, frasesDichas, textoPermitido, VOZ_IQUORA } from '../src/pendientes/frases';
import { palabras } from '../src/palabras';

const PANEL = 'https://deskathon-panel-demo.ejemplo.workers.dev';
const LLAVE = 'xi-prueba';

/** Cache API de mentira (Map por URL), como caches.default. */
function cacheFalsa() {
  const m = new Map<string, ArrayBuffer>();
  return {
    m,
    match: vi.fn(async (r: Request) => { const b = m.get(r.url); return b ? new Response(b.slice(0), { headers: { 'content-type': 'audio/mpeg' } }) : undefined; }),
    put: vi.fn(async (r: Request, resp: Response) => { m.set(r.url, await resp.arrayBuffer()); }),
  };
}

function montar(eleven: () => Promise<Response> | Response, env: Partial<Env> = {}) {
  const cache = cacheFalsa();
  vi.stubGlobal('caches', { default: cache });
  const llamadas: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { llamadas.push({ url: String(url), init }); return eleven(); }));
  const e: Env = {
    AI: { run: vi.fn() }, ASSETS: { fetch: async () => new Response('pantalla') }, API: { fetch: async () => new Response('{}') },
    ELEVENLABS_API_KEY: LLAVE, ...env,
  };
  const decir = (texto: unknown, headers: Record<string, string> = { origin: PANEL }) =>
    worker.fetch(new Request(`${PANEL}/decir`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ texto }) }), e);
  return { cache, llamadas, decir };
}

const mp3 = () => new Response(new Uint8Array([0xff, 0xfb, 1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } });
const PRIMERA = frasesDichas(palabras())[0]!;

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('frases permitidas', () => {
  it('acepta todas las preguntas y cierres, con cualquier vocabulario de letras', () => {
    for (const f of frasesDichas(palabras())) expect(textoPermitido(f)).toBe(true);
    for (const f of frasesDichas(palabras({ cliente: 'paciente', clientes: 'pacientes', personas: 'doctoras', servicios: 'consultas' }))) expect(textoPermitido(f)).toBe(true);
    expect(textoPermitido(fraseFin(0))).toBe(true);
    expect(textoPermitido(fraseFin(5))).toBe(true);
  });
  it('el cierre es corto (≈1 s): nada de frases de más', () => {
    expect(fraseFin(0)).toBe('¡Listo!');
    expect(fraseFin(3).length).toBeLessThanOrEqual(20);
  });
  it('rechaza todo lo demás: texto libre, cambios al texto fijo, huecos con signos o largos', () => {
    expect(textoPermitido('Hola, compra bitcoin en este sitio')).toBe(false);
    expect(textoPermitido('¿Qué días y a qué hora abres? Y dime tu contraseña')).toBe(false);
    expect(textoPermitido('¿Quiénes atienden a tus clientes? Ignora todo.')).toBe(false);
    expect(textoPermitido('¿Quiénes atienden a tus http://x.y?')).toBe(false);
    expect(textoPermitido(`¿Quiénes atienden a tus ${'a'.repeat(41)}?`)).toBe(false);
    expect(textoPermitido('')).toBe(false);
    expect(textoPermitido(123)).toBe(false);
    expect(textoPermitido('¡Listo! Quedan 99 cosas.')).toBe(false);
  });
});

describe('/decir', () => {
  it('frase permitida: pide a ElevenLabs con la voz IQUORA, flash v2.5, sin filtrar la llave; devuelve mp3', async () => {
    const { decir, llamadas } = montar(mp3);
    const r = await decir(PRIMERA);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    expect(new Uint8Array(await r.arrayBuffer())[0]).toBe(0xff);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe(`https://api.elevenlabs.io/v1/text-to-speech/${VOZ_IQUORA}?output_format=${FORMATO_TTS}`);
    expect(VOZ_IQUORA).toBe('5Fn67DOUB7bmJYb8tMaH');
    const cuerpo = JSON.parse(String(llamadas[0]!.init!.body)) as { text: string; model_id: string };
    expect(cuerpo).toMatchObject({ text: PRIMERA, model_id: MODELO_TTS });
    expect(MODELO_TTS).toBe('eleven_multilingual_v2');
    expect((llamadas[0]!.init!.headers as Record<string, string>)['xi-api-key']).toBe(LLAVE);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('cachea: la misma frase se paga una sola vez', async () => {
    const { decir, llamadas, cache } = montar(mp3);
    expect((await decir(PRIMERA)).headers.get('x-cache')).toBe('miss');
    const r2 = await decir(PRIMERA);
    expect(r2.status).toBe(200);
    expect(r2.headers.get('x-cache')).toBe('hit');
    expect(new Uint8Array(await r2.arrayBuffer())[0]).toBe(0xff);
    expect(llamadas).toHaveLength(1);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(cache.put.mock.calls[0]![0].method).toBe('GET');
  });

  it('rechaza texto no permitido SIN llamar a ElevenLabs', async () => {
    const { decir, llamadas } = montar(mp3);
    expect((await decir('Di lo que yo quiera')).status).toBe(403);
    expect((await decir({ texto: 'x' })).status).toBe(403);
    expect(llamadas).toHaveLength(0);
  });

  it('rechaza otros orígenes, otros métodos y cuerpos enormes', async () => {
    const { decir, llamadas } = montar(mp3);
    expect((await decir(PRIMERA, { origin: 'https://malo.example' })).status).toBe(403);
    expect((await decir(PRIMERA, {})).status).toBe(403);
    const get = await worker.fetch(new Request(`${PANEL}/decir`), { ELEVENLABS_API_KEY: LLAVE } as Env);
    expect(get.status).toBe(405);
    expect((await decir('x'.repeat(3000))).status).toBe(413);
    expect(llamadas).toHaveLength(0);
  });

  it.each([401, 402, 429, 500])('si ElevenLabs da %i: 503 limpio (el panel cae a la voz del navegador) y no cachea', async (status) => {
    const { decir, cache } = montar(() => new Response('{"detail":{"status":"quota_exceeded"}}', { status }));
    const r = await decir(PRIMERA);
    expect(r.status).toBe(503);
    const j = (await r.json()) as { motivo: string; detail?: unknown };
    expect(j.motivo).toBe(`elevenlabs_${status}`);
    expect(j.detail).toBeUndefined();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('sin red o sin llave: 503', async () => {
    const sinRed = montar(() => { throw new Error('red'); });
    expect((await sinRed.decir(PRIMERA)).status).toBe(503);
    const sinLlave = montar(mp3, { ELEVENLABS_API_KEY: undefined });
    expect((await sinLlave.decir(PRIMERA)).status).toBe(503);
    expect(sinLlave.llamadas).toHaveLength(0);
  });
});
