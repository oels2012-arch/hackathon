// T-033 · El paywall con la BASE (almacenNeon + 0801 en PGlite), por la app completa (crearApp).
// DINERO: el webhook activa por el rol app_stripe; sin esa cadena → 500 (Stripe reintenta); negocio inexistente → 500;
// datos inválidos permanentes → 200 sin activar; repetido no duplica; el dueño lee su plan con su sesión.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../src/index';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { firmarComoStripe } from '../../src/plan/firma';
import { totalEsperado } from '../../src/plan/precios';
import { cookieDe, entorno, GUERO } from '../apoyo';

const WHSEC = 'whsec_prueba_' + 'n'.repeat(24);
const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN, STRIPE_WEBHOOK_SECRET: WHSEC });

let b: BaseLocal;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  b = await crearBaseLocal();
});
afterAll(async () => { await b.cerrar(); vi.restoreAllMocks(); });
beforeEach(async () => { await b.pg.exec('DELETE FROM stripe_procesado; DELETE FROM plan_negocio;'); });

const sesion = (extra: Record<string, unknown> = {}) => ({
  id: 'cs_test_neon1', object: 'checkout.session', status: 'complete', payment_status: 'paid', amount_total: totalEsperado('pro'),
  currency: 'mxn', livemode: false, mode: 'subscription', metadata: { negocio_id: GUERO, compra: 'pro' }, client_reference_id: GUERO,
  customer: 'cus_neon1', subscription: 'sub_neon1', ...extra,
});
const evento = (id: string, objeto: unknown, type = 'checkout.session.completed') => JSON.stringify({ id, type, livemode: false, data: { object: objeto } });

async function avisar(cuerpo: string, conStripe = true) {
  const app = crearApp(conStripe ? { sql: b.sql, sqlStripe: b.sqlStripe } : { sql: b.sql });
  return app.request('/stripe/webhook', {
    method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': await firmarComoStripe(cuerpo, WHSEC) }, body: cuerpo,
  }, ENV);
}
const plan = async () => (await b.pg.query<{ plan: string }>('SELECT plan FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows[0]?.plan ?? 'sin fila';
const procesados = async () => Number((await b.pg.query<{ c: string }>('SELECT count(*) c FROM stripe_procesado')).rows[0]!.c);

describe('webhook de Stripe con la base', () => {
  it('firma válida: activa Pro por el rol app_stripe; el mismo aviso otra vez no duplica', async () => {
    expect((await avisar(evento('evt_n1', sesion()))).status).toBe(200);
    expect((await avisar(evento('evt_n1', sesion()))).status).toBe(200);
    expect(await plan()).toBe('pro');
    expect(await procesados()).toBe(2); // sesion: + evento:
  });

  it('metadata dice Recepcionista pero el cobro es de Pro → queda Pro', async () => {
    await avisar(evento('evt_n2', sesion({ metadata: { negocio_id: GUERO, compra: 'pro_recepcionista' } })));
    expect(await plan()).toBe('pro');
  });

  it('sin DATABASE_URL_STRIPE → 500 (Stripe reintenta) y no activa', async () => {
    expect((await avisar(evento('evt_n3', sesion()), false)).status).toBe(500);
    expect(await plan()).toBe('sin fila');
  });

  it('negocio que no existe → error (Stripe reintenta), no 200', async () => {
    const otro = '10000000-0000-4000-8000-0000000000ee';
    const r = await avisar(evento('evt_n4', sesion({ client_reference_id: otro, metadata: { negocio_id: otro } })));
    expect(r.status).toBe(500);
    expect(await procesados()).toBe(0);
  });

  it('datos inválidos permanentes (PL422) → 200 sin activar (que Stripe no reintente sin fin)', async () => {
    expect((await avisar(evento('evt_n5', sesion({ customer: 'no-es-un-cliente' })))).status).toBe(200);
    expect(await plan()).toBe('sin fila');
  });

  it('el dueño ve su plan (GET /plan) con su sesión; la baja de la suscripción lo regresa a Gratis', async () => {
    await avisar(evento('evt_n6', sesion()));
    const app = crearApp({ sql: b.sql, sqlStripe: b.sqlStripe });
    const cookie = cookieDe(await app.request('/sesion/demo', { method: 'POST', headers: { origin: ORIGEN, 'content-type': 'application/json' }, body: '{}' }, ENV));
    const leer = async () => (await (await app.request('/plan', { headers: { cookie } }, ENV)).json()) as { plan: string };
    expect((await leer()).plan).toBe('pro');
    await avisar(evento('evt_n7', { id: 'sub_neon1' }, 'customer.subscription.deleted'));
    expect((await leer()).plan).toBe('gratis');
  });
});
