// Auditoría 11 dic · /oir de punta a punta: Worker del panel → (service binding) API real con PGlite → Whisper simulado.
// El panel manda el secreto VOZ_INTERNA_SECRETO; sin él (o con otro) la API dice 404 y el panel no oye (503).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../src/index';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { cookieDe, entorno } from '../apoyo';

// El Worker del panel se carga por ruta (fuera del typecheck de esta app: compila con otros tipos de Cloudflare).
interface EnvPanel {
  AI: { run(m: string, e: Record<string, unknown>): Promise<{ text?: string }> };
  ASSETS: { fetch(r: Request): Promise<Response> };
  API: { fetch(r: Request): Promise<Response> };
  VOZ_INTERNA_SECRETO?: string;
}
const RUTA_PANEL = new URL('../../../panel/worker/index.ts', import.meta.url).href;
const panel = ((await import(/* @vite-ignore */ RUTA_PANEL)) as { default: { fetch(r: Request, e: EnvPanel): Promise<Response> } }).default;

const PANEL = 'https://deskathon-panel.ejemplo.workers.dev';
const SECRETO = 'k'.repeat(48);
const ENV_API = entorno({ DEMO: '1', ORIGENES: PANEL, VOZ_INTERNA_SECRETO: SECRETO });

function wav(seg: number): Uint8Array {
  const datos = seg * 32_000;
  const b = new Uint8Array(44 + datos);
  const v = new DataView(b.buffer);
  b.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0);
  v.setUint32(4, 36 + datos, true);
  b.set([...'WAVEfmt '].map((c) => c.charCodeAt(0)), 8);
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16_000, true); v.setUint32(28, 32_000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  b.set([...'data'].map((c) => c.charCodeAt(0)), 36);
  v.setUint32(40, datos, true);
  return b;
}

describe('/oir de punta a punta con la API real', () => {
  let b: BaseLocal;
  beforeAll(async () => { vi.spyOn(console, 'log').mockImplementation(() => {}); b = await crearBaseLocal(); });
  afterAll(async () => { await b.cerrar(); vi.restoreAllMocks(); });

  const montar = (secretoPanel: string | undefined) => {
    const api = crearApp({ sql: b.sql, sqlStripe: b.sqlStripe });
    const ai = { run: vi.fn(async () => ({ text: ' agenda a Juan mañana ' })) };
    const env: EnvPanel = {
      AI: ai,
      ASSETS: { fetch: async () => new Response('pantalla') },
      API: { fetch: (r: Request) => Promise.resolve(api.fetch(r, ENV_API)) },
      VOZ_INTERNA_SECRETO: secretoPanel,
    };
    return { ai, env };
  };
  const entrar = async (env: EnvPanel) =>
    cookieDe(await panel.fetch(new Request(`${PANEL}/api/sesion/demo`, { method: 'POST', headers: { origin: PANEL, 'content-type': 'application/json' }, body: '{}' }), env));
  const oir = (env: EnvPanel, cookie: string) =>
    panel.fetch(new Request(`${PANEL}/oir`, { method: 'POST', headers: { origin: PANEL, cookie }, body: wav(4) as unknown as BodyInit }), env);

  it('con el mismo secreto en los dos lados: 200, texto de Whisper y la API contó los segundos', async () => {
    const { ai, env } = montar(SECRETO);
    const cookie = await entrar(env);
    expect(cookie).toMatch(/=/);
    const r = await oir(env, cookie);
    expect(r.status).toBe(200);
    expect(((await r.json()) as { texto: string }).texto).toBe('agenda a Juan mañana');
    expect(r.headers.get('x-frame-options')).toBe('DENY');
    expect(ai.run).toHaveBeenCalledTimes(1);
    expect((await b.pg.query<{ segundos: number }>('SELECT sum(segundos)::int AS segundos FROM voz_consumo')).rows[0]!.segundos).toBe(4);
  });

  it('panel sin secreto o con otro: la API dice 404 → el panel responde 503 y NO llama a Whisper', async () => {
    for (const s of [undefined, 'z'.repeat(48)]) {
      const { ai, env } = montar(s);
      const r = await oir(env, await entrar(env));
      expect(r.status).toBe(503);
      expect(ai.run).not.toHaveBeenCalled();
    }
  });

  it('desde el navegador por /api/voz/consumo (aunque traiga la cabecera) → 404', async () => {
    const { env } = montar(SECRETO);
    const cookie = await entrar(env);
    const r = await panel.fetch(new Request(`${PANEL}/api/voz/consumo`, {
      method: 'POST', headers: { origin: PANEL, cookie, 'content-type': 'application/json', 'x-voz-interna': SECRETO }, body: '{"segundos":100}',
    }), env);
    expect(r.status).toBe(404);
  });
});
