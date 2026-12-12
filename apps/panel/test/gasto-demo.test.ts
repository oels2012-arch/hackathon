// T-037 · Tope de gasto de la demo Pro (DINERO) del lado del panel: junta servidor + navegador y pide el pase.
import { beforeEach, describe, expect, it } from 'vitest';
import { combinar, dolares, entrarDemo, leerServidor, olvidarPase, pedirPase, type GastoServidor } from '../src/asistente/gastoDemo';

const srv = (x: Partial<GastoServidor> = {}): GastoServidor => ({ tope_usd: 20, ia_usd: 1, voz_usd: 2, total_usd: 3, agotado: false, voz_medida: true, ...x });

describe('combinar', () => {
  it('con servidor que mide todo: manda el servidor, lo local no suma', () => {
    expect(combinar(srv(), { vozSegundos: 6000, respuestas: 999 })).toEqual({ tope: 20, ia: 1, voz: 2, total: 3, agotado: false, estimado: false });
  });
  it('servidor sin medir voz: suma la voz que midió el navegador (estimado)', () => {
    const g = combinar(srv({ voz_usd: 0, voz_medida: false }), { vozSegundos: 600, respuestas: 0 }, 20, 0.1);
    expect(g.voz).toBeCloseTo(1);
    expect(g.total).toBeCloseTo(2);
    expect(g.estimado).toBe(true);
  });
  it('la voz local puede llevar al tope aunque el servidor diga que no', () => {
    const g = combinar(srv({ ia_usd: 19.5, voz_usd: 0, voz_medida: false, agotado: false }), { vozSegundos: 600, respuestas: 0 }, 20, 0.1);
    expect(g.agotado).toBe(true);
  });
  it('servidor dice agotado → agotado', () => {
    expect(combinar(srv({ agotado: true }), { vozSegundos: 0, respuestas: 0 }).agotado).toBe(true);
  });
  it('sin servidor: tope local y estimado por respuestas + minutos', () => {
    const g = combinar(null, { vozSegundos: 60, respuestas: 10 }, 5, 0.1);
    expect(g).toMatchObject({ tope: 5, estimado: true, agotado: false });
    expect(g.total).toBeCloseTo(0.12);
    expect(combinar(null, { vozSegundos: 3000, respuestas: 0 }, 5, 0.1).agotado).toBe(true);
  });
  it('tope 0: agotado desde el inicio', () => {
    expect(combinar(null, { vozSegundos: 0, respuestas: 0 }, 0).agotado).toBe(true);
  });
});

describe('leerServidor', () => {
  it('rechaza formas raras (manda el navegador)', () => {
    expect(leerServidor(null)).toBeNull();
    expect(leerServidor({ tope_usd: '20' })).toBeNull();
    expect(leerServidor({ ...srv(), ia_usd: -1 })).toBeNull();
    expect(leerServidor(srv())).toEqual(srv());
  });
});

describe('pedirPase', () => {
  beforeEach(() => olvidarPase());
  it('sin sesión: abre la sesión de la demo y vuelve a pedir; con cookie y JSON', async () => {
    const rutas: string[] = [];
    let conSesion = false;
    const f = (async (url: string, init: RequestInit) => {
      rutas.push(new URL(url, 'http://x').pathname);
      expect(init.credentials).toBe('include');
      expect(new Headers(init.headers).get('content-type')).toBe('application/json');
      if (url.endsWith('/sesion/demo')) { conSesion = true; return Response.json({}); }
      return conSesion ? Response.json({ pase: 'p.f', vence: new Date(Date.now() + 30 * 60_000).toISOString() }) : new Response('', { status: 401 });
    }) as typeof fetch;
    expect(await pedirPase(f)).toBe('p.f');
    expect(rutas.map((r) => r.replace(/^.*?(\/(ia|sesion))/, '$1'))).toEqual(['/ia/pase', '/sesion/demo', '/ia/pase']);
    // Guardado: no se vuelve a pedir mientras no venza.
    expect(await pedirPase(f)).toBe('p.f');
    expect(rutas.length).toBe(3);
  });
  it('API caída → null (la conversación sigue sin pase)', async () => {
    expect(await pedirPase((async () => { throw new Error('red'); }) as typeof fetch)).toBeNull();
  });
});

it('dólares legibles', () => {
  expect(dolares(0.4231)).toBe('$0.42');
  expect(dolares(20)).toBe('$20');
});

describe('entrarDemo', () => {
  it('abre la sesión del negocio de ejemplo y dice si quedó', async () => {
    const rutas: string[] = [];
    const f = (async (u: string, i?: RequestInit) => { rutas.push(`${i?.method} ${u}`); return new Response('{}', { status: 200 }); }) as typeof fetch;
    expect(await entrarDemo(f)).toBe(true);
    expect(rutas[0]).toMatch(/^POST .*\/sesion\/demo$/);
  });
  it('sin modo demo o sin red: false (la voz sigue con lo que oyó el navegador)', async () => {
    expect(await entrarDemo((async () => new Response('', { status: 404 })) as typeof fetch)).toBe(false);
    expect(await entrarDemo((async () => { throw new Error('red'); }) as typeof fetch)).toBe(false);
  });
});
