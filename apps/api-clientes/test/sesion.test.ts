// R20: sesión firmada; sin sesión válida → 401 NO_AUTORIZADO.
import { describe, expect, it, vi, beforeAll } from 'vitest';
import { Hono } from 'hono';
import { ErrorApiEsquema } from '@deskathon/shared';
import { abrirSesion, alFallar, rastreo, requiereSesion, type Entorno } from '../src/base';
import { COOKIE_SESION } from '../src/base/sesion';
import { app, cookieDe, entorno, GUERO } from './apoyo';

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const a = new Hono<Entorno>();
a.use('*', rastreo);
a.onError(alFallar);
a.post('/entrar', async (c) => {
  await abrirSesion(c, GUERO, Number(c.req.query('ahora') ?? Date.now()));
  return c.body(null, 204);
});
a.get('/mio', requiereSesion, (c) => c.json({ negocioId: c.get('negocioId') }));

async function entrar(ahora?: number) {
  const res = await a.request(`/entrar${ahora ? `?ahora=${ahora}` : ''}`, { method: 'POST' }, entorno());
  return { res, cookie: cookieDe(res) };
}

describe('sesión (R20)', () => {
  it('la cookie es HttpOnly, Secure y SameSite=None', async () => {
    const { res } = await entrar();
    const sc = res.headers.get('set-cookie') ?? '';
    expect(sc).toContain(`${COOKIE_SESION}=`);
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/Secure/i);
    expect(sc).toMatch(/SameSite=None/i);
  });

  it('con cookie válida sabe de qué negocio es', async () => {
    const { cookie } = await entrar();
    const res = await a.request('/mio', { headers: { Cookie: cookie } }, entorno());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ negocioId: GUERO });
  });

  it('sin cookie → 401 NO_AUTORIZADO con forma única', async () => {
    const res = await app.request('/yo', {}, entorno());
    expect(res.status).toBe(401);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('NO_AUTORIZADO');
  });

  it('firma inválida (valor alterado) → 401', async () => {
    const { cookie } = await entrar();
    const alterada = cookie.replace(GUERO, '10000000-0000-4000-8000-000000000002');
    expect(alterada).not.toBe(cookie);
    const res = await a.request('/mio', { headers: { Cookie: alterada } }, entorno());
    expect(res.status).toBe(401);
  });

  it('firmada con otro secreto → 401', async () => {
    const { cookie } = await entrar();
    const res = await a.request('/mio', { headers: { Cookie: cookie } }, entorno({ SESSION_SECRET: 'y'.repeat(64) }));
    expect(res.status).toBe(401);
  });

  it('sesión vencida → 401', async () => {
    const { cookie } = await entrar(Date.now() - 13 * 60 * 60 * 1000);
    const res = await a.request('/mio', { headers: { Cookie: cookie } }, entorno());
    expect(res.status).toBe(401);
  });
});
