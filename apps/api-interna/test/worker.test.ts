// La entrada del Worker (src/index.ts) exporta un `default` con `fetch` y contesta sin base configurada.
import { describe, it, expect } from 'vitest';
import worker from '../src/index';

describe('entrada del Worker', () => {
  it('exporta default con fetch', () => {
    expect(typeof worker.fetch).toBe('function');
  });
  it('responde /salud por fetch: sin DATABASE_URL_INTERNA la puerta abre y la base dice "falla" (503)', async () => {
    const r = await worker.fetch(new Request('http://interna.local/salud'), { AVISO_SECRETO: '', SESSION_SECRET_INTERNO: '' });
    expect(r.status).toBe(503);
    const j = (await r.json()) as { ok: boolean; puerta: string; base: string };
    expect(j).toMatchObject({ ok: false, puerta: 'ok', base: 'falla' });
    expect(r.headers.get('x-rastreo')).toBeTruthy();
  });
  it('rutas con sesión responden 401 por fetch, sin tocar la base', async () => {
    const env = { AVISO_SECRETO: 'x'.repeat(32), SESSION_SECRET_INTERNO: 'y'.repeat(32) };
    const r = await worker.fetch(new Request('http://interna.local/metricas/resumen'), env);
    expect(r.status).toBe(401);
  });
});
