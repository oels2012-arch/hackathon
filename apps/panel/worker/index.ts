/**
 * Worker deskathon-panel: sirve la pantalla (assets) y una sola ruta propia:
 *   POST /oir  — audio (WAV 16 kHz) → Whisper en Workers AI → { texto, ms }.
 * Es lo único de la voz gratis que cuesta (centavos por minuto). Sin secretos: usa el binding AI.
 * Candados: solo POST, solo desde el panel (o localhost), solo WAV, máximo ~1 MB (≈ 30 s de voz), y
 * T-037: ANTES de Whisper pide permiso a la API (POST /voz/consumo por el binding API, con la cookie del dueño y los
 * segundos del audio). La API cuenta por negocio y por día (Gratis: 3 min) y un total global del día. Si dice que no
 * → 429 "Llegaste al límite de voz de hoy"; sin sesión → 401; si la API no responde → 503. Nunca llama a Whisper sin sí.
 * Auditoría 11 dic: /voz/consumo solo acepta al panel. Este Worker manda la cabecera `x-voz-interna` con el secreto
 * VOZ_INTERNA_SECRETO (`npx wrangler secret put VOZ_INTERNA_SECRETO`, el mismo valor en deskathon-api-clientes).
 * T-047 · POST /decir {texto} — la voz IQUORA del onboarding: ElevenLabs Text-to-Speech directo (sin agente ni LLM),
 * modelo eleven_flash_v2_5 (el más rápido y barato), mp3. Candados: solo POST, solo desde el panel (o localhost) y SOLO
 * las frases del onboarding (src/pendientes/frases.ts: plantillas de las preguntas + cierres). Nada de proxy abierto.
 * Cada frase se cachea con la Cache API (caches.default) por su huella: se paga una vez por centro de datos.
 * Llave: secreto ELEVENLABS_API_KEY (`npx wrangler secret put ELEVENLABS_API_KEY`). Sin llave o si ElevenLabs falla
 * (401/402 sin créditos/red) → 503 y el panel habla con la voz del navegador.
 * Toda respuesta lleva cabeceras de seguridad (conSeguridad): HSTS, nosniff, Referrer-Policy, X-Frame-Options,
 * Permissions-Policy (micrófono solo aquí) y una CSP prudente que NO toca scripts ni conexiones (ElevenLabs/LiveKit, Stripe).
 */

import { limpiarFrase, textoPermitido, VOZ_IQUORA } from '../src/pendientes/frases';

interface Ai { run(modelo: string, entrada: Record<string, unknown>): Promise<{ text?: string } & Record<string, unknown>> }
interface Assets { fetch(req: Request): Promise<Response> }
interface Servicio { fetch(req: Request): Promise<Response> }
/** API: service binding a deskathon-api-clientes (T-016: mismo origen para que Safari no bloquee la cookie). */
export interface Env {
  AI: Ai; ASSETS: Assets; API: Servicio;
  /** Secreto compartido con deskathon-api-clientes para POST /voz/consumo (≥ 32). Nunca en el repo. */
  VOZ_INTERNA_SECRETO?: string;
  /** T-047 · Llave de ElevenLabs para /decir (TTS con la voz IQUORA). Secreto del Worker, nunca en el repo. */
  ELEVENLABS_API_KEY?: string;
}

/** Lo mínimo del contexto de ejecución que usamos (waitUntil para guardar en caché sin hacer esperar). */
export interface Ctx { waitUntil(p: Promise<unknown>): void }

/** Cabecera del secreto panel → API (el mismo nombre que CABECERA_VOZ_INTERNA en apps/api-clientes/src/voz). */
export const CABECERA_VOZ_INTERNA = 'x-voz-interna';

/** Cabeceras de seguridad de TODA respuesta del panel. La CSP no lleva script-src/connect-src/default-src a propósito. */
export const CABECERAS_SEGURIDAD: Readonly<Record<string, string>> = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()',
  'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
};

/** Copia la respuesta con las cabeceras de seguridad (las de assets/API pueden venir inmutables). */
export function conSeguridad(r: Response): Response {
  // Un upgrade (101, WebSocket) no se puede copiar con new Response: va tal cual (hoy no hay ninguno).
  if (r.status === 101 || (r as Response & { webSocket?: unknown }).webSocket) return r;
  const headers = new Headers(r.headers);
  for (const [k, v] of Object.entries(CABECERAS_SEGURIDAD)) headers.set(k, v);
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers });
}

const PREFIJO_API = '/api';

/** T-016 · "/api/yo" → "/yo"; "/api" → "/". null si la ruta no es de la API. */
export function rutaApi(pathname: string): string | null {
  if (pathname === PREFIJO_API) return '/';
  if (pathname.startsWith(`${PREFIJO_API}/`)) return pathname.slice(PREFIJO_API.length);
  return null;
}

const MODELO = '@cf/openai/whisper-large-v3-turbo';
const MAX_BYTES = 1_100_000;
const CONTEXTO = 'Dueño de un negocio en México hablando con su asistente sobre citas, clientes, ventas y su equipo.';

/** Bytes por segundo del WAV que manda el panel (16 kHz, mono, 16 bits). */
const BYTES_POR_SEGUNDO = 32_000;

/**
 * Segundos de un WAV PCM (RIFF/WAVE, formato 1). null si no es WAV PCM sin comprimir. Se usa el MENOR entre el byteRate del encabezado y 32,000:
 * un encabezado que diga "más rápido" no logra que el audio cuente menos segundos (cuenta de más, nunca de menos).
 */
export function segundosWav(audio: Uint8Array): number | null {
  if (audio.length < 44) return null;
  const txt = (i: number) => String.fromCharCode(audio[i]!, audio[i + 1]!, audio[i + 2]!, audio[i + 3]!);
  if (txt(0) !== 'RIFF' || txt(8) !== 'WAVE') return null;
  const vista = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  // Solo PCM sin comprimir (formato 1, byte 20, little-endian): con audio comprimido, bytes / 32,000 contaría de menos.
  if (vista.getUint16(20, true) !== 1) return null;
  const byteRate = vista.getUint32(28, true);
  const porSegundo = Math.min(byteRate > 0 ? byteRate : BYTES_POR_SEGUNDO, BYTES_POR_SEGUNDO);
  return Math.max(1, Math.ceil((audio.length - 44) / porSegundo));
}

export type Permiso = { ok: true } | { ok: false; status: 401 | 429 | 503; error: string; motivo?: string };

/** Pide permiso a la API para gastar los segundos de Whisper. Falla CERRADO: cualquier cosa rara = no. */
export async function pedirPermisoVoz(req: Request, env: Env, segundos: number): Promise<Permiso> {
  const caida: Permiso = { ok: false, status: 503, error: 'No se pudo revisar tu límite de voz. Intenta en un momento.' };
  const headers = new Headers({ 'content-type': 'application/json', origin: req.headers.get('origin') ?? new URL(req.url).origin });
  const cookie = req.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  // Sin secreto la API contesta 404 → aquí 503 (falla cerrado): nunca se oye sin permiso.
  if (env.VOZ_INTERNA_SECRETO) headers.set(CABECERA_VOZ_INTERNA, env.VOZ_INTERNA_SECRETO);
  try {
    const r = await env.API.fetch(new Request(new URL('/voz/consumo', req.url).toString(), {
      method: 'POST', headers, body: JSON.stringify({ segundos }), redirect: 'manual',
    }));
    if (r.status === 401) return { ok: false, status: 401, error: 'Inicia sesión para usar la voz.' };
    if (!r.ok) return caida;
    const d = (await r.json()) as { permitido?: unknown; motivo?: unknown };
    if (d.permitido === true) return { ok: true };
    if (d.permitido === false) return { ok: false, status: 429, error: 'Llegaste al límite de voz de hoy', motivo: typeof d.motivo === 'string' ? d.motivo : undefined };
    return caida;
  } catch {
    return caida;
  }
}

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

export async function oir(req: Request, env: Env): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'Solo POST' }, 405);
  if (!origenPermitido(req)) return json(req, { error: 'Origen no permitido' }, 403);
  const largo = Number(req.headers.get('content-length') ?? '0');
  if (largo > MAX_BYTES) return json(req, { error: 'Audio muy largo' }, 413);
  const audio = new Uint8Array(await req.arrayBuffer());
  if (!audio.length) return json(req, { error: 'Sin audio' }, 400);
  if (audio.length > MAX_BYTES) return json(req, { error: 'Audio muy largo' }, 413);
  const segundos = segundosWav(audio);
  if (segundos === null) return json(req, { error: 'El audio debe ser WAV PCM sin comprimir' }, 415);

  const permiso = await pedirPermisoVoz(req, env, segundos);
  if (!permiso.ok) return json(req, { error: permiso.error, ...(permiso.motivo ? { motivo: permiso.motivo } : {}) }, permiso.status);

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

// ── T-047 · /decir ───────────────────────────────────────────────────────────
// 12 dic (Eddy): flash sonaba robótico. Multilingual v2 es el más expresivo; como cada frase se cachea, su latencia se paga una vez.
export const MODELO_TTS = 'eleven_multilingual_v2';
/** Voz natural y entusiasta: estabilidad baja (más expresión), estilo alto, misma voz IQUORA. */
export const AJUSTES_VOZ = { stability: 0.32, similarity_boost: 0.8, style: 0.55, use_speaker_boost: true } as const;
export const FORMATO_TTS = 'mp3_44100_64';
const MAX_CUERPO_DECIR = 2_000;

async function huella(texto: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${VOZ_IQUORA}|${MODELO_TTS}|${JSON.stringify(AJUSTES_VOZ)}|${FORMATO_TTS}|${texto}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cacheDelWorker(): Cache | null {
  const c = (globalThis as { caches?: { default?: Cache } }).caches;
  return c?.default ?? null;
}

function audio(req: Request, cuerpo: BodyInit | null, cache: 'hit' | 'miss'): Response {
  return new Response(cuerpo, {
    status: 200,
    headers: { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400', 'x-cache': cache, ...cors(req) },
  });
}

export async function decir(req: Request, env: Env, ctx?: Ctx): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return json(req, { error: 'Solo POST' }, 405);
  if (!origenPermitido(req)) return json(req, { error: 'Origen no permitido' }, 403);
  if (Number(req.headers.get('content-length') ?? '0') > MAX_CUERPO_DECIR) return json(req, { error: 'Muy largo' }, 413);
  const crudo = await req.text();
  if (crudo.length > MAX_CUERPO_DECIR) return json(req, { error: 'Muy largo' }, 413);
  let texto: unknown;
  try { texto = (JSON.parse(crudo) as { texto?: unknown }).texto; } catch { return json(req, { error: 'JSON roto' }, 400); }
  if (!textoPermitido(texto)) return json(req, { error: 'Texto no permitido' }, 403);
  const frase = limpiarFrase(texto);

  const cache = cacheDelWorker();
  const llave = new Request(new URL(`/__decir/${await huella(frase)}`, req.url).toString(), { method: 'GET' });
  try {
    const guardado = await cache?.match(llave);
    if (guardado) return audio(req, guardado.body, 'hit');
  } catch { /* sin caché: se pide a ElevenLabs */ }

  if (!env.ELEVENLABS_API_KEY) return json(req, { error: 'Voz no disponible', motivo: 'sin_llave' }, 503);
  let r: Response;
  try {
    r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOZ_IQUORA}?output_format=${FORMATO_TTS}`, {
      method: 'POST',
      headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text: frase, model_id: MODELO_TTS, voice_settings: AJUSTES_VOZ }),
    });
  } catch {
    return json(req, { error: 'Voz no disponible', motivo: 'sin_red' }, 503);
  }
  if (!r.ok) {
    // 401 llave mala, 402/429 sin créditos o límite: el panel cae a la voz del navegador. Nunca se reenvía el detalle.
    console.error('tts', r.status);
    return json(req, { error: 'Voz no disponible', motivo: `elevenlabs_${r.status}` }, 503);
  }
  const bytes = await r.arrayBuffer();
  if (cache) {
    const guardar = cache
      .put(llave, new Response(bytes.slice(0), { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=31536000, immutable' } }))
      .catch(() => {});
    if (ctx) ctx.waitUntil(guardar); else await guardar;
  }
  return audio(req, bytes, 'miss');
}

async function atender(req: Request, env: Env, ctx?: Ctx): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === '/oir') return oir(req, env);
  if (url.pathname === '/decir') return decir(req, env, ctx);
  // T-016: /api/* va a la API por dentro de Cloudflare (misma petición, sin el prefijo; respuesta tal cual).
  const ruta = rutaApi(url.pathname);
  if (ruta !== null) {
    url.pathname = ruta;
    const reenvio = new Request(url.toString(), new Request(req, { redirect: 'manual' }));
    // El secreto interno solo lo pone /oir: nadie lo cuela desde el navegador por /api.
    reenvio.headers.delete(CABECERA_VOZ_INTERNA);
    return env.API.fetch(reenvio);
  }
  return env.ASSETS.fetch(req);
}

export default {
  async fetch(req: Request, env: Env, ctx?: Ctx): Promise<Response> {
    return conSeguridad(await atender(req, env, ctx));
  },
};
