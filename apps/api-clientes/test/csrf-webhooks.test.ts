// T-033 · Excepciones del candado CSRF: SOLO POST a /stripe/webhook y /meta/webhook (rutas exactas) pasan sin Origin.
// Todo lo demás sigue protegido. Lo que protege a esas rutas es la firma, que cada ruta verifica por su cuenta.
import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { alFallar, csrf, rastreo, servicioExternoCaido, WEBHOOKS_FIRMADOS, type Entorno } from '../src/base';
import { entorno } from './apoyo';

const ENV = entorno({ ORIGENES: 'https://panel.ejemplo.dev' });
const app = new Hono<Entorno>();
app.use('*', rastreo);
app.use('*', csrf);
app.onError(alFallar);
app.all('*', (c) => c.text('pasó'));

/** Como llama Meta o Stripe: sin Origin, sin cookie. */
const sinOrigen = (ruta: string, method = 'POST', tipo = 'application/json') =>
  app.request(ruta, { method, headers: { 'content-type': tipo }, body: '{}' }, ENV);

describe('candado CSRF con webhooks firmados', () => {
  it('la lista de excepciones es exactamente Stripe y Meta', () => {
    expect([...WEBHOOKS_FIRMADOS].sort()).toEqual(['/meta/webhook', '/stripe/webhook']);
  });

  it.each(['/meta/webhook', '/stripe/webhook'])('POST %s sin Origin pasa el candado (aunque no sea JSON)', async (ruta) => {
    expect((await sinOrigen(ruta)).status).toBe(200);
    expect((await sinOrigen(ruta, 'POST', 'text/plain')).status).toBe(200);
  });

  it.each([
    ['otra ruta', '/conexiones/whatsapp/iniciar', 'POST'],
    ['con diagonal final', '/meta/webhook/', 'POST'],
    ['con sufijo', '/meta/webhook2', 'POST'],
    ['subruta', '/meta/webhook/x', 'POST'],
    ['mayúsculas', '/META/webhook', 'POST'],
    ['otro método', '/meta/webhook', 'PUT'],
    ['otro método (Stripe)', '/stripe/webhook', 'DELETE'],
  ])('%s (%s %s) sin Origin sigue en 403', async (_, ruta, metodo) => {
    expect((await sinOrigen(ruta, metodo)).status).toBe(403);
  });

  it('control: con Origin de la lista y JSON, otra ruta sí pasa', async () => {
    const r = await app.request('/conexiones/whatsapp/iniciar',
      { method: 'POST', headers: { origin: 'https://panel.ejemplo.dev', 'content-type': 'application/json' }, body: '{}' }, ENV);
    expect(r.status).toBe(200);
  });
});

describe('servicioExternoCaido', () => {
  it('da un 503 con mensaje propio', async () => {
    const a = new Hono<Entorno>();
    a.use('*', rastreo);
    a.onError(alFallar);
    a.get('/x', () => { throw servicioExternoCaido('Composio no contesta.'); });
    const r = await a.request('/x', {}, ENV);
    expect(r.status).toBe(503);
    expect(((await r.json()) as { error: { mensaje: string } }).error.mensaje).toBe('Composio no contesta.');
  });
});
