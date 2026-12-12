// T-037 · /oir NO llama a Whisper sin el sí de la API (POST /voz/consumo por el binding API). Falla cerrado.
import { describe, expect, it, vi } from 'vitest';
import worker, { CABECERA_VOZ_INTERNA, CABECERAS_SEGURIDAD, segundosWav, type Env } from './index';

const SECRETO_VOZ = 's'.repeat(48);

const PANEL = 'https://deskathon-panel.ejemplo.workers.dev';

/** WAV 16 kHz mono 16 bits con `seg` segundos de silencio. */
function wav(seg: number, byteRate = 32_000): Uint8Array {
  const datos = Math.round(seg * 32_000);
  const b = new Uint8Array(44 + datos);
  const v = new DataView(b.buffer);
  b.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
  v.setUint32(4, 36 + datos, true);
  b.set([...'WAVEfmt '].map((c) => c.charCodeAt(0)), 8);
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16_000, true); v.setUint32(28, byteRate, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  b.set([...'data'].map((c) => c.charCodeAt(0)), 36);
  v.setUint32(40, datos, true);
  return b;
}

function montar(api: (req: Request) => Promise<Response>) {
  const ai = { run: vi.fn(async () => ({ text: ' hola ' })) };
  const llamadasApi: Request[] = [];
  const env: Env = {
    AI: ai,
    ASSETS: { fetch: async () => new Response('pantalla') },
    API: { fetch: async (r: Request) => { llamadasApi.push(r.clone()); return api(r); } },
    VOZ_INTERNA_SECRETO: SECRETO_VOZ,
  };
  const oir = (audio: Uint8Array, headers: Record<string, string> = {}) =>
    worker.fetch(new Request(`${PANEL}/oir`, { method: 'POST', headers: { origin: PANEL, cookie: 'yakedo_sesion=abc', ...headers }, body: audio as unknown as BodyInit }), env);
  return { ai, llamadasApi, oir, env };
}
const respuesta = (cuerpo: unknown, status = 200) => async () => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });

describe('segundos del audio', () => {
  it('WAV de 16 kHz: bytes / 32,000, redondeado hacia arriba (mínimo 1); no WAV → null', () => {
    expect(segundosWav(wav(10))).toBe(10);
    expect(segundosWav(wav(0.2))).toBe(1);
    expect(segundosWav(wav(10.1))).toBe(11);
    expect(segundosWav(new Uint8Array(100))).toBeNull();
  });
  it('un encabezado que diga "más rápido" no hace que cuente menos', () => {
    expect(segundosWav(wav(10, 192_000))).toBe(10);
  });
});

describe('/oir pide permiso antes de Whisper', () => {
  it('con permiso: manda cookie, Origin del panel y los segundos a /voz/consumo; luego Whisper', async () => {
    const { ai, llamadasApi, oir } = montar(respuesta({ permitido: true, motivo: 'ok', segundos_hoy: 10, tope_hoy: 180 }));
    const r = await oir(wav(10));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { texto: string }).texto).toBe('hola');
    expect(ai.run).toHaveBeenCalledTimes(1);
    const p = llamadasApi[0]!;
    expect(new URL(p.url).pathname).toBe('/voz/consumo');
    expect(p.method).toBe('POST');
    expect(p.headers.get('cookie')).toBe('yakedo_sesion=abc');
    expect(p.headers.get('origin')).toBe(PANEL);
    expect(p.headers.get('content-type')).toBe('application/json');
    expect(p.headers.get(CABECERA_VOZ_INTERNA)).toBe(SECRETO_VOZ);
    expect(await p.json()).toEqual({ segundos: 10 });
  });

  it('sin permiso → 429 "Llegaste al límite de voz de hoy" y NO llama a Whisper', async () => {
    const { ai, oir } = montar(respuesta({ permitido: false, motivo: 'tope_negocio', segundos_hoy: 180, tope_hoy: 180 }));
    const r = await oir(wav(5));
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: 'Llegaste al límite de voz de hoy', motivo: 'tope_negocio' });
    expect(ai.run).not.toHaveBeenCalled();
  });

  it.each([
    ['la API se cae (lanza)', async () => { throw new Error('caída'); }],
    ['la API responde 500', respuesta({ error: 'x' }, 500)],
    ['la API responde algo raro', respuesta({ hola: 1 })],
    ['la API responde texto', async () => new Response('no json')],
    ['CSRF de la API (403)', respuesta({ error: { codigo: 'PROHIBIDO' } }, 403)],
  ])('falla cerrado si %s → 503 y sin Whisper', async (_n, api) => {
    const { ai, oir } = montar(api as (r: Request) => Promise<Response>);
    const r = await oir(wav(5));
    expect(r.status).toBe(503);
    expect(ai.run).not.toHaveBeenCalled();
  });

  it('sin sesión (la API dice 401) → 401 y sin Whisper', async () => {
    const { ai, oir } = montar(respuesta({ error: { codigo: 'NO_AUTORIZADO' } }, 401));
    expect((await oir(wav(5))).status).toBe(401);
    expect(ai.run).not.toHaveBeenCalled();
  });

  it('audio que no es WAV → 415 sin preguntar ni llamar a Whisper', async () => {
    const { ai, llamadasApi, oir } = montar(respuesta({ permitido: true }));
    expect((await oir(new Uint8Array(2000).fill(7))).status).toBe(415);
    expect(llamadasApi).toHaveLength(0);
    expect(ai.run).not.toHaveBeenCalled();
  });

  it('WAV comprimido (formato ≠ 1, p. ej. 0x0055 MP3 o 0x0011 ADPCM) → 415 sin preguntar ni llamar a Whisper', async () => {
    const { ai, llamadasApi, oir } = montar(respuesta({ permitido: true }));
    for (const formato of [0x0055, 0x0011, 0x0003, 0]) {
      const a = wav(5);
      new DataView(a.buffer).setUint16(20, formato, true);
      expect(segundosWav(a)).toBeNull();
      expect((await oir(a)).status).toBe(415);
    }
    // El byte 20 se lee little-endian: 0x0100 (= 1 en big-endian) no es PCM.
    const be = wav(5);
    new DataView(be.buffer).setUint16(20, 1, false);
    expect((await oir(be)).status).toBe(415);
    expect(llamadasApi).toHaveLength(0);
    expect(ai.run).not.toHaveBeenCalled();
    expect(segundosWav(wav(5))).toBe(5);
  });

  it('origen ajeno → 403 sin preguntar ni llamar a Whisper', async () => {
    const { ai, llamadasApi, oir } = montar(respuesta({ permitido: true }));
    expect((await oir(wav(5), { origin: 'https://malo.example' })).status).toBe(403);
    expect(llamadasApi).toHaveLength(0);
    expect(ai.run).not.toHaveBeenCalled();
  });
});

describe('auditoría: secreto interno y cabeceras de seguridad', () => {
  it('la API dice 404 (secreto que no cuadra) → 503 y sin Whisper', async () => {
    const { ai, oir } = montar(respuesta({ error: 'No encontrado' }, 404));
    expect((await oir(wav(5))).status).toBe(503);
    expect(ai.run).not.toHaveBeenCalled();
  });

  it('por /api nadie cuela la cabecera del secreto (se borra antes de ir a la API)', async () => {
    const { llamadasApi, env } = montar(respuesta({ ok: true }));
    await worker.fetch(new Request(`${PANEL}/api/voz/consumo`, { method: 'POST', headers: { origin: PANEL, [CABECERA_VOZ_INTERNA]: SECRETO_VOZ }, body: '{"segundos":5}' }), env);
    expect(new URL(llamadasApi[0]!.url).pathname).toBe('/voz/consumo');
    expect(llamadasApi[0]!.headers.get(CABECERA_VOZ_INTERNA)).toBeNull();
  });

  it('TODA respuesta lleva las cabeceras: pantalla, /api, /oir (bien y con error)', async () => {
    const { oir, env } = montar(respuesta({ permitido: true }));
    const respuestas = [
      await worker.fetch(new Request(`${PANEL}/`), env),
      await worker.fetch(new Request(`${PANEL}/pro`), env),
      await worker.fetch(new Request(`${PANEL}/api/yo`), env),
      await oir(wav(5)),
      await oir(wav(5), { origin: 'https://malo.example' }),
      await worker.fetch(new Request(`${PANEL}/oir`), env),
    ];
    for (const r of respuestas) {
      for (const [k, v] of Object.entries(CABECERAS_SEGURIDAD)) expect(r.headers.get(k), k).toBe(v);
    }
    const h = respuestas[0]!.headers;
    expect(h.get('strict-transport-security')).toBe('max-age=31536000; includeSubDomains');
    expect(h.get('x-content-type-options')).toBe('nosniff');
    expect(h.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(h.get('x-frame-options')).toBe('DENY');
    expect(h.get('permissions-policy')).toBe('microphone=(self), camera=(), geolocation=()');
    expect(h.get('content-security-policy')).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'");
    // La CSP no debe romper la voz (ElevenLabs/LiveKit) ni Stripe: nada de script-src, connect-src ni default-src.
    expect(h.get('content-security-policy')).not.toMatch(/script-src|connect-src|default-src/);
    expect(await respuestas[0]!.text()).toBe('pantalla');
    expect(respuestas[3]!.status).toBe(200);
  });

  it('respeta las cabeceras propias de la respuesta (content-type, set-cookie)', async () => {
    const { env } = montar(async () => new Response('{}', { status: 201, headers: { 'content-type': 'application/json', 'set-cookie': 'a=b' } }));
    const r = await worker.fetch(new Request(`${PANEL}/api/sesion/demo`, { method: 'POST', headers: { origin: PANEL } }), env);
    expect(r.status).toBe(201);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(r.headers.get('set-cookie')).toBe('a=b');
    expect(r.headers.get('x-frame-options')).toBe('DENY');
  });
});
