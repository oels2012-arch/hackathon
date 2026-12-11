// R16–R17: rastreo en cada respuesta y errores con forma única, sin detalles internos.
import { describe, expect, it, vi, beforeAll } from 'vitest';
import { Hono } from 'hono';
import { ErrorApiEsquema, IdEsquema, NegocioPublicoEsquema } from '@deskathon/shared';
import { alFallar, noEncontrado, rastreo, validar, validarCuerpo, validarSalida, FalloApi, cors, type Entorno } from '../src/base';
import { app, entorno } from './apoyo';

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

function appPrueba() {
  const a = new Hono<Entorno>();
  a.use('*', rastreo);
  a.use('*', cors);
  a.onError(alFallar);
  a.notFound(noEncontrado);
  a.get('/revienta', () => {
    throw new Error('select * from secreto; password=abc');
  });
  a.get('/prohibido', () => {
    throw new FalloApi('PROHIBIDO');
  });
  a.get('/id/:id', (c) => c.json({ id: validar(IdEsquema, c.req.param('id')) }));
  a.get('/salida-mala', (c) =>
    c.json(
      validarSalida(NegocioPublicoEsquema, {
        negocio: { id: '10000000-0000-4000-8000-000000000001', slug: 'x-y', nombre: 'X', giro: 'g', zona_horaria: 'America/Mexico_City', vocabulario: {} },
        personas: [], lugares: [], servicios: [], persona_servicio: [], horarios: [],
      }),
    ),
  );
  a.get('/parse-crudo', (c) => c.json(IdEsquema.parse('no-es-id')));
  a.post('/eco', async (c) => c.json(await validarCuerpo(c, IdEsquema)));
  return a;
}

describe('rastreo (R16)', () => {
  it('genera un UUID si no llega y lo pone en la respuesta', async () => {
    const res = await appPrueba().request('/id/10000000-0000-4000-8000-000000000001', {}, entorno());
    expect(res.status).toBe(200);
    expect(res.headers.get('x-rastreo')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('respeta el x-rastreo que llega', async () => {
    const res = await appPrueba().request('/nada', { headers: { 'x-rastreo': 'pantalla-123456' } }, entorno());
    expect(res.headers.get('x-rastreo')).toBe('pantalla-123456');
    const cuerpo = ErrorApiEsquema.parse(await res.json());
    expect(cuerpo.error.rastreo).toBe('pantalla-123456');
  });

  it('ignora un x-rastreo con forma peligrosa', async () => {
    const res = await appPrueba().request('/nada', { headers: { 'x-rastreo': 'a b<script>' } }, entorno());
    expect(res.headers.get('x-rastreo')).not.toBe('a b<script>');
  });

  it('escribe logs JSON con el rastreo', async () => {
    const log = vi.mocked(console.log);
    log.mockClear();
    const res = await appPrueba().request('/id/10000000-0000-4000-8000-000000000001', { headers: { 'x-rastreo': 'log-abcdef12' } }, entorno());
    expect(res.status).toBe(200);
    const linea = JSON.parse(String(log.mock.calls.at(-1)?.[0]));
    expect(linea).toMatchObject({ evento: 'peticion', rastreo: 'log-abcdef12', estado: 200 });
  });
});

describe('errores con forma única (R17)', () => {
  it('error inesperado → 500 INTERNO sin stack ni SQL', async () => {
    const res = await appPrueba().request('/revienta', {}, entorno());
    expect(res.status).toBe(500);
    const texto = await res.text();
    expect(texto).not.toMatch(/select|password|stack|at /i);
    const cuerpo = ErrorApiEsquema.parse(JSON.parse(texto));
    expect(cuerpo.error.codigo).toBe('INTERNO');
    expect(cuerpo.error.rastreo).toBe(res.headers.get('x-rastreo'));
  });

  it('ruta que no existe → 404 NO_ENCONTRADO', async () => {
    const res = await app.request('/no-existe', {}, entorno());
    expect(res.status).toBe(404);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('NO_ENCONTRADO');
  });

  it('salida que no cuadra con el contrato (vocabulario {}) → 500 INTERNO sin campos', async () => {
    const res = await appPrueba().request('/salida-mala', {}, entorno());
    expect(res.status).toBe(500);
    const cuerpo = ErrorApiEsquema.parse(await res.json());
    expect(cuerpo.error.codigo).toBe('INTERNO');
    expect(cuerpo.error.campos).toBeUndefined();
  });

  it('un .parse() sin envolver también es INTERNO, no culpa del cliente', async () => {
    const res = await appPrueba().request('/parse-crudo', {}, entorno());
    expect(res.status).toBe(500);
    expect(ErrorApiEsquema.parse(await res.json()).error.campos).toBeUndefined();
  });

  it('FalloApi usa el estado del catálogo', async () => {
    const res = await appPrueba().request('/prohibido', {}, entorno());
    expect(res.status).toBe(403);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('PROHIBIDO');
  });

  it('entrada inválida → 400 DATOS_INVALIDOS con campos', async () => {
    const res = await appPrueba().request('/id/no-es-id', {}, entorno());
    expect(res.status).toBe(400);
    const cuerpo = ErrorApiEsquema.parse(await res.json());
    expect(cuerpo.error.codigo).toBe('DATOS_INVALIDOS');
    expect(cuerpo.error.campos?.length).toBeGreaterThan(0);
  });

  it('JSON roto → 400 DATOS_INVALIDOS', async () => {
    const res = await appPrueba().request('/eco', { method: 'POST', body: '{roto', headers: { 'content-type': 'application/json' } }, entorno());
    expect(res.status).toBe(400);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('DATOS_INVALIDOS');
  });

  it('slug inválido en /negocios/:slug → 400 sin tocar la base', async () => {
    const res = await app.request('/negocios/Mal%20Slug', {}, entorno());
    expect(res.status).toBe(400);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('DATOS_INVALIDOS');
  });

  it('POST /sesion/demo con DEMO apagado → 404', async () => {
    const res = await app.request('/sesion/demo', { method: 'POST', headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' } }, entorno({ DEMO: '0' }));
    expect(res.status).toBe(404);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('CORS (R23)', () => {
  const pedir = (origen: string, env: Env) =>
    app.request('https://api.ejemplo.dev/no-existe', { method: 'OPTIONS', headers: { Origin: origen, 'Access-Control-Request-Method': 'GET' } }, env);

  it('permite un origen de ORIGENES', async () => {
    const res = await pedir('https://panel.ejemplo.dev', entorno({ ORIGENES: 'https://web.ejemplo.dev, https://panel.ejemplo.dev' }));
    expect(res.headers.get('access-control-allow-origin')).toBe('https://panel.ejemplo.dev');
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
  });

  it('rechaza un origen ajeno', async () => {
    const res = await pedir('https://malo.com', entorno({ ORIGENES: 'https://web.ejemplo.dev' }));
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('localhost solo con DEMO=1 (o API en local)', async () => {
    const no = await pedir('http://localhost:5173', entorno({ DEMO: '0' }));
    expect(no.headers.get('access-control-allow-origin')).toBeNull();
    const si = await pedir('http://localhost:5173', entorno({ DEMO: '1' }));
    expect(si.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });
});

describe('candado CSRF (cookie SameSite=None)', () => {
  const API = 'https://api.ejemplo.dev/sesion/demo';
  const env = () => entorno({ ORIGENES: 'https://panel.ejemplo.dev', DEMO: '0' });
  const post = (headers: Record<string, string>) => app.request(API, { method: 'POST', headers, body: '{}' }, env());

  it('Origin permitido + JSON pasa el candado (llega a la ruta)', async () => {
    const res = await post({ Origin: 'https://panel.ejemplo.dev', 'Content-Type': 'application/json; charset=utf-8' });
    expect(res.status).toBe(404); // DEMO apagado: la ruta responde, el candado no la frenó
  });

  it('Content-Type text/plain → 403 PROHIBIDO', async () => {
    const res = await post({ Origin: 'https://panel.ejemplo.dev', 'Content-Type': 'text/plain' });
    expect(res.status).toBe(403);
    expect(ErrorApiEsquema.parse(await res.json()).error.codigo).toBe('PROHIBIDO');
  });

  it('Origin ajeno → 403', async () => {
    const res = await post({ Origin: 'https://malo.com', 'Content-Type': 'application/json' });
    expect(res.status).toBe(403);
  });

  it('sin Origin → 403', async () => {
    const res = await post({ 'Content-Type': 'application/json' });
    expect(res.status).toBe(403);
  });

  it('GET no se revisa', async () => {
    const res = await app.request('https://api.ejemplo.dev/negocios/Mal_Slug', {}, env());
    expect(res.status).toBe(400);
  });
});
