/**
 * Worker deskathon-panel: sirve la pantalla (assets) y una sola ruta propia:
 *   POST /oir  — audio (WAV 16 kHz) → Whisper en Workers AI → { texto, ms }.
 * Es lo único de la voz gratis que cuesta (centavos por minuto). Sin secretos: usa el binding AI.
 * Candados: solo POST, solo desde el panel (o localhost), máximo ~1 MB (≈ 30 s de voz).
 */

interface Ai { run(modelo: string, entrada: Record<string, unknown>): Promise<{ text?: string } & Record<string, unknown>> }
interface Assets { fetch(req: Request): Promise<Response> }
export interface Env { AI: Ai; ASSETS: Assets }

const MODELO = '@cf/openai/whisper-large-v3-turbo';
const MAX_BYTES = 1_100_000;
const CONTEXTO = 'Dueño de un negocio en México hablando con su asistente sobre citas, clientes, ventas y su equipo.';

function origenPermitido(req: Request): boolean {
  const origen = req.headers.get('origin');
  if (!origen) return req.headers.get('sec-fetch-site') === 'same-origin';
  const host = new URL(req.url).host;
  try {
    const o = new URL(origen);
    return o.host === host || o.hostname === 'localhost' || o.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin');
  return o && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)
    ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type, x-pista', vary: 'origin' }
    : {};
}

function json(req: Request, cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors(req) } });
}

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function oir(req: Request, env: Env): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'Solo POST' }, 405);
  if (!origenPermitido(req)) return json(req, { error: 'Origen no permitido' }, 403);
  const largo = Number(req.headers.get('content-length') ?? '0');
  if (largo > MAX_BYTES) return json(req, { error: 'Audio muy largo' }, 413);
  const audio = new Uint8Array(await req.arrayBuffer());
  if (!audio.length) return json(req, { error: 'Sin audio' }, 400);
  if (audio.length > MAX_BYTES) return json(req, { error: 'Audio muy largo' }, 413);

  let pista = '';
  try { pista = decodeURIComponent(req.headers.get('x-pista') ?? '').slice(0, 400); } catch { /* pista rota: se ignora */ }

  const t0 = Date.now();
  try {
    const r = await env.AI.run(MODELO, {
      audio: base64(audio),
      task: 'transcribe',
      language: 'es',
      vad_filter: true,
      condition_on_previous_text: false,
      initial_prompt: pista ? `${CONTEXTO} Nombres: ${pista}.` : CONTEXTO,
    });
    return json(req, { texto: (r.text ?? '').trim(), ms: Date.now() - t0 });
  } catch (e) {
    console.error('whisper', e instanceof Error ? e.message : e);
    return json(req, { error: 'No se pudo oír', ms: Date.now() - t0 }, 502);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/oir') return oir(req, env);
    return env.ASSETS.fetch(req);
  },
};
