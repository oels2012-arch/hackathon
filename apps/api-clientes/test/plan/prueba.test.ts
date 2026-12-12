// T-037 — ESTO ES DINERO. Planes finales (Pro $349, Negocio $899, sin "Recepcionista") y la prueba de Pro de 14 días:
// se reconoce por la suscripción en `trialing` con el precio de Pro (leída de Stripe), una por negocio, nunca Pro gratis
// fuera de una prueba legítima; cancelar en la prueba → Gratis; pagar el primer mes → 'activa'.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { abrirSesion, alFallar, rastreo, type Entorno } from '../../src/base';
import { crearPlan } from '../../src/plan';
import { pruebaLegitima } from '../../src/plan/activar';
import { almacenMemoria } from '../../src/plan/almacen';
import { firmarComoStripe } from '../../src/plan/firma';
import { pasarelaStripe, type Pasarela, type SesionStripe, type SuscripcionStripe } from '../../src/plan/pasarela';
import { CompraEsquema, CREDITOS_POR_PLAN, creditosEnPrueba, MENSAJES_POR_PLAN, PLANES, planPorCobro, totalEsperado } from '../../src/plan/precios';
import { cookieDe, entorno, GUERO, LUPITA } from '../apoyo';

const WHSEC = 'whsec_prueba_' + 't'.repeat(24);
const AHORA = Math.floor(Date.now() / 1000);
const DIA = 86_400;

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('precios finales (lista cerrada)', () => {
  it('Pro $349, Negocio $899; "recepcionista" ya no existe', () => {
    expect(totalEsperado('pro')).toBe(34_900);
    expect(totalEsperado('negocio')).toBe(89_900);
    expect([...PLANES]).toEqual(['gratis', 'pro', 'negocio']);
    expect(CompraEsquema.options).toEqual(['prueba_pro', 'pro', 'negocio']);
    expect(CompraEsquema.safeParse('pro_recepcionista').success).toBe(false);
    expect(CompraEsquema.safeParse('recepcionista').success).toBe(false);
    expect(CREDITOS_POR_PLAN).toEqual({ pro: 180, negocio: 350 });
    expect(MENSAJES_POR_PLAN).toEqual({ pro: null, negocio: 1500 });
  });

  it('el plan sale del cobro: solo 34900 → pro y 89900 → negocio, en MXN; 0 nunca da plan', () => {
    expect(planPorCobro('mxn', 34_900)).toBe('pro');
    expect(planPorCobro('mxn', 89_900)).toBe('negocio');
    for (const t of [0, 29_900, 69_800, 39_900, 100, -34_900, 34_901]) expect(planPorCobro('mxn', t)).toBeNull();
    expect(planPorCobro('usd', 34_900)).toBeNull();
    expect(planPorCobro(null, 34_900)).toBeNull();
    expect(planPorCobro('mxn', null)).toBeNull();
  });

  it('tope de la prueba: min($40 / $0.10 = 400, créditos del plan) = 180', () => {
    expect(creditosEnPrueba('pro')).toBe(180);
  });
});

// --- Stripe falso ---------------------------------------------------------------------------------------------------
function sesionPrueba(extra: Partial<SesionStripe> = {}): SesionStripe {
  return {
    id: 'cs_test_prueba1', status: 'complete', payment_status: 'paid', amount_total: 0, currency: 'mxn', livemode: false,
    mode: 'subscription', metadata: { negocio_id: GUERO, compra: 'prueba_pro' }, client_reference_id: GUERO,
    customer: 'cus_p1', subscription: 'sub_p1', ...extra,
  };
}
function suscripcion(extra: Partial<SuscripcionStripe> = {}, precio: Partial<SuscripcionStripe['items']['data'][number]['price']> = {}): SuscripcionStripe {
  return {
    id: 'sub_p1', status: 'trialing', livemode: false, customer: 'cus_p1', metadata: { negocio_id: GUERO, compra: 'prueba_pro' },
    trial_start: AHORA, trial_end: AHORA + 14 * DIA,
    items: { data: [{ quantity: 1, price: { unit_amount: 34_900, currency: 'mxn', recurring: { interval: 'month', interval_count: 1 }, ...precio } }] },
    ...extra,
  };
}
const evento = (id: string, objeto: unknown, type = 'checkout.session.completed') => JSON.stringify({ id, type, livemode: false, data: { object: objeto } });

let almacen: ReturnType<typeof almacenMemoria>;
let subs: Map<string, SuscripcionStripe>;
let sesiones: Map<string, SesionStripe>;
let creadas: { negocioId: string; compra: string }[];
let app: Hono<Entorno>;

beforeEach(() => {
  almacen = almacenMemoria();
  subs = new Map([['sub_p1', suscripcion()]]);
  sesiones = new Map();
  creadas = [];
  const pasarela: Pasarela = {
    async crearSesion(p) { creadas.push(p); return { id: 'cs_test_nueva', client_secret: 'secreto' }; },
    async leerSesion(id) { const s = sesiones.get(id); if (!s) throw new Error('no'); return s; },
    async leerSuscripcion(id) { const s = subs.get(id); if (!s) throw new Error('no existe'); return s; },
    async sumarASiguienteFactura() { return { id: 'ii_1' }; },
  };
  const r = crearPlan({ almacen: () => almacen, pasarela: () => pasarela, ahoraS: () => AHORA });
  app = new Hono<Entorno>();
  app.use('*', rastreo);
  app.onError(alFallar);
  app.post('/entrar/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.body(null, 204); });
  app.route('/', r.stripeWebhook);
  app.route('/', r.plan);
});

const env = () => entorno({ STRIPE_WEBHOOK_SECRET: WHSEC, STRIPE_SECRET_KEY: 'sk_test_x' });
async function avisar(cuerpo: string) {
  return app.request('/stripe/webhook', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': await firmarComoStripe(cuerpo, WHSEC, AHORA) }, body: cuerpo,
  }, env());
}
const entrar = async (id: string) => cookieDe(await app.request(`/entrar/${id}`, { method: 'POST' }, env()));

describe('prueba de Pro de 14 días', () => {
  it('Checkout de la prueba: trial de 14 días, tarjeta obligatoria y precio de Pro', async () => {
    let cuerpo = '';
    const f = (async (_u: string, init: RequestInit) => { cuerpo = String(init.body); return new Response(JSON.stringify({ id: 'cs_test_1', client_secret: 's' })); }) as unknown as typeof fetch;
    await pasarelaStripe('sk_test_x', f).crearSesion({ negocioId: GUERO, compra: 'prueba_pro' });
    const p = new URLSearchParams(cuerpo);
    expect(p.get('mode')).toBe('subscription');
    expect(p.get('subscription_data[trial_period_days]')).toBe('14');
    expect(p.get('payment_method_collection')).toBe('always');
    expect(p.get('subscription_data[trial_settings][end_behavior][missing_payment_method]')).toBe('cancel');
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('34900');
    expect(p.get('line_items[1][price_data][unit_amount]')).toBeNull();
    expect(p.get('client_reference_id')).toBe(GUERO);
  });

  it('prueba legítima → Pro en estado "prueba", con fecha de fin y tope de 180 créditos (sin extra)', async () => {
    expect((await avisar(evento('evt_p1', sesionPrueba()))).status).toBe(200);
    const e = await almacen.leer(GUERO);
    expect(e).toMatchObject({ plan: 'pro', estado: 'prueba', pruebaDisponible: false, pruebaHasta: new Date((AHORA + 14 * DIA) * 1000).toISOString() });
    expect(e.creditos).toMatchObject({ incluidos: 180, extra: 0, restantes: 180 });
    expect(await almacen.gastarCreditos(GUERO, 180)).toBe(true);
    expect(await almacen.gastarCreditos(GUERO, 1)).toBe(false);
  });

  it('también con payment_status no_payment_required', async () => {
    await avisar(evento('evt_p1', sesionPrueba({ payment_status: 'no_payment_required' })));
    expect((await almacen.leer(GUERO)).estado).toBe('prueba');
  });

  it.each([
    ['suscripción activa (no trialing)', suscripcion({ status: 'active' })],
    ['otro precio (Pro viejo $299)', suscripcion({}, { unit_amount: 29_900 })],
    ['precio de Negocio en prueba', suscripcion({}, { unit_amount: 89_900 })],
    ['otra moneda', suscripcion({}, { currency: 'usd' })],
    ['cobro anual', suscripcion({}, { recurring: { interval: 'year' } })],
    ['prueba de 30 días', suscripcion({ trial_end: AHORA + 30 * DIA })],
    ['sin fechas de prueba', suscripcion({ trial_start: null, trial_end: null })],
    ['otro negocio en la suscripción', suscripcion({ metadata: { negocio_id: LUPITA } })],
    ['otro cliente', suscripcion({ customer: 'cus_otro' })],
    ['dos líneas', suscripcion({ items: { data: [suscripcion().items.data[0]!, suscripcion().items.data[0]!] } })],
    ['cantidad 2', suscripcion({ items: { data: [{ ...suscripcion().items.data[0]!, quantity: 2 }] } })],
    ['suscripción real (livemode)', suscripcion({ livemode: true })],
  ])('NO activa Pro gratis: %s', async (_n, sub) => {
    subs.set('sub_p1', sub);
    expect((await avisar(evento('evt_x', sesionPrueba()))).status).toBe(200);
    expect(almacen.activaciones).toBe(0);
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
  });

  it.each([
    ['sesión de $0 sin suscripción', { subscription: null }],
    ['sesión de $0 sin pagar', { payment_status: 'unpaid' as const }],
    ['sesión abierta', { status: 'open' as const }],
    ['sesión de $0 en otra moneda', { currency: 'usd' }],
    ['la sesión apunta a otra suscripción', { subscription: 'sub_desconocida' }],
  ])('NO activa: %s', async (_n, extra) => {
    await avisar(evento('evt_y', sesionPrueba(extra)));
    expect(almacen.activaciones).toBe(0);
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
  });

  it('pruebaLegitima compara la suscripción con la sesión (id)', () => {
    expect(pruebaLegitima(suscripcion({ id: 'sub_otra' }), sesionPrueba(), GUERO)).toEqual({ motivo: 'suscripción no cuadra' });
  });

  it('una sola prueba por negocio: una segunda prueba (otra sesión y suscripción) no activa', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    await avisar(evento('evt_baja', { id: 'sub_p1' }, 'customer.subscription.deleted'));
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
    subs.set('sub_p2', suscripcion({ id: 'sub_p2', customer: 'cus_p1' }));
    await avisar(evento('evt_p2', sesionPrueba({ id: 'cs_test_prueba2', subscription: 'sub_p2' })));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'gratis', pruebaDisponible: false });
    expect(almacen.activaciones).toBe(1);
  });

  it('el mismo aviso de la prueba 3 veces activa una sola vez', async () => {
    for (let i = 0; i < 3; i++) await avisar(evento('evt_p1', sesionPrueba()));
    expect(almacen.activaciones).toBe(1);
  });

  it('una prueba no pisa un plan de paga', async () => {
    await almacen.activar({ negocioId: GUERO, plan: 'negocio', sesionPago: 'cs_pagada', eventoId: null, cliente: 'cus_p1', suscripcion: 'sub_pagada' });
    await avisar(evento('evt_p1', sesionPrueba()));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'negocio', estado: 'activa' });
  });

  it('cancelar dentro de la prueba → Gratis', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    await avisar(evento('evt_baja', { id: 'sub_p1' }, 'customer.subscription.deleted'));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'gratis', estado: null, pruebaHasta: null, creditos: null });
  });

  it('al pagar el primer mes (factura del ciclo > $0) pasa a "activa"; la factura de $0 de la prueba no', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    await almacen.gastarCreditos(GUERO, 40);
    await avisar(evento('evt_i0', { billing_reason: 'subscription_create', amount_paid: 0, subscription: 'sub_p1' }, 'invoice.paid'));
    await avisar(evento('evt_i0b', { billing_reason: 'subscription_cycle', amount_paid: 0, subscription: 'sub_p1' }, 'invoice.paid'));
    expect((await almacen.leer(GUERO)).estado).toBe('prueba');
    await avisar(evento('evt_i1', { billing_reason: 'subscription_cycle', amount_paid: 34_900, subscription: 'sub_p1' }, 'invoice.paid'));
    const e = await almacen.leer(GUERO);
    expect(e).toMatchObject({ plan: 'pro', estado: 'activa', pruebaHasta: null });
    expect(e.creditos).toMatchObject({ incluidos: 180, usados: 0 });
  });

  it('rutas: pedir la prueba crea el Checkout; si ya la usó → 409 y no abre Checkout', async () => {
    const cookie = await entrar(GUERO);
    const pedir = () => app.request('/plan/pago', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{"compra":"prueba_pro"}' }, env());
    expect((await pedir()).status).toBe(201);
    expect(creadas).toEqual([{ negocioId: GUERO, compra: 'prueba_pro' }]);
    await avisar(evento('evt_p1', sesionPrueba()));
    await avisar(evento('evt_baja', { id: 'sub_p1' }, 'customer.subscription.deleted'));
    expect((await pedir()).status).toBe(409);
    expect(creadas).toHaveLength(1);
  });

  it('en la prueba no se compran créditos extra (403)', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    const r = await app.request('/plan/creditos-extra', {
      method: 'POST', headers: { Cookie: await entrar(GUERO), 'Content-Type': 'application/json' }, body: JSON.stringify({ clave: '7d0c2b4e-1f3a-4c5d-8e9f-0a1b2c3d4e5f' }),
    }, env());
    expect(r.status).toBe(403);
    expect((await almacen.leer(GUERO)).creditos?.extra).toBe(0);
  });

  it('confirmación en pantalla de la prueba (por si el webhook tarda) y solo para su negocio', async () => {
    sesiones.set('cs_test_prueba1', sesionPrueba());
    const ajena = await app.request('/plan/pago/cs_test_prueba1', { headers: { Cookie: await entrar(LUPITA) } }, env());
    expect(ajena.status).toBe(404);
    const r = await app.request('/plan/pago/cs_test_prueba1', { headers: { Cookie: await entrar(GUERO) } }, env());
    expect(await r.json()).toMatchObject({ confirmado: true, plan: 'pro', estado: 'prueba' });
  });
});
