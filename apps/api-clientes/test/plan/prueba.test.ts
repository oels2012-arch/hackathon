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
/** Reloj del almacén (para la prueba vencida) y suscripciones canceladas en el Stripe falso. */
let reloj: Date;
let canceladas: string[];
let facturas: unknown[];
/** Stripe falso: factura pagada por suscripción (las de prueba no tienen), devoluciones hechas y Checkouts abiertos. */
let cobros: Map<string, string>;
let reembolsos: string[];
let abiertas: Map<string, string>;
let expiradas: string[];

beforeEach(() => {
  reloj = new Date(AHORA * 1000);
  almacen = almacenMemoria(() => reloj);
  subs = new Map([['sub_p1', suscripcion()]]);
  sesiones = new Map();
  creadas = [];
  canceladas = [];
  facturas = [];
  cobros = new Map([['sub_a', 'in_a'], ['sub_b', 'in_b'], ['sub_pagada', 'in_pagada']]);
  reembolsos = [];
  abiertas = new Map();
  expiradas = [];
  const pasarela: Pasarela = {
    async crearSesion(p) { creadas.push(p); const id = `cs_test_nueva${creadas.length}`; abiertas.set(id, p.negocioId); return { id, client_secret: 'secreto' }; },
    async leerSesion(id) { const s = sesiones.get(id); if (!s) throw new Error('no'); return s; },
    async leerSuscripcion(id) { const s = subs.get(id); if (!s) throw new Error('no existe'); return s; },
    async sumarASiguienteFactura(p) { facturas.push(p); return { id: 'ii_1' }; },
    async cancelarSuscripcion(id) {
      // Como Stripe: idempotente. Una ya cancelada no truena.
      const s = subs.get(id);
      if (!s) throw new Error('no existe');
      if (s.status === 'canceled') return 'ya_estaba';
      subs.set(id, { ...s, status: 'canceled' });
      canceladas.push(id);
      return 'cancelada';
    },
    async reembolsarUltimoCobro(sub) {
      const f = cobros.get(sub);
      if (!f) return { resultado: 'sin_cobro' };
      if (!reembolsos.includes(f)) reembolsos.push(f);   // idempotente por factura, como la llave de Stripe
      return { resultado: 'reembolsado', factura: f };
    },
    async expirarSesionesAbiertas(negocioId) {
      const mias = [...abiertas].filter(([, n]) => n === negocioId).map(([id]) => id);
      for (const id of mias) { abiertas.delete(id); expiradas.push(id); }
      return mias;
    },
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

// --- Revisión de dinero T-037 -----------------------------------------------------------------------------------------
describe('prueba vencida sin cobro (tarjeta que se guarda pero rechaza el cargo, p. ej. 4000000000000341)', () => {
  const vencer = () => { reloj = new Date((AHORA + 14 * DIA + 1) * 1000); };

  it('al pasar prueba_hasta sin factura pagada cuenta como Gratis: al leer, al gastar créditos y en la voz', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    expect(await almacen.gastarCreditos(GUERO, 10)).toBe(true);
    vencer();
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'gratis', estado: null, pruebaHasta: null, creditos: null, pruebaDisponible: false });
    expect(await almacen.gastarCreditos(GUERO, 1)).toBe(false);
    // Voz: la regla en memoria usa el mismo leer() del plan → tope de Gratis (180 s).
    const { almacenVozMemoria } = await import('../../src/voz');
    const voz = almacenVozMemoria(async (n) => (await almacen.leer(n)).plan !== 'gratis', () => reloj);
    expect(await voz.reservar(GUERO, 120)).toMatchObject({ permitido: true, tope_hoy: 180 });
    expect(await voz.reservar(GUERO, 61)).toMatchObject({ permitido: false, motivo: 'tope_negocio' });
  });

  it('justo antes del fin sigue en prueba; si llega la factura pagada del ciclo vuelve a Pro "activa"', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    reloj = new Date((AHORA + 14 * DIA - 1) * 1000);
    expect((await almacen.leer(GUERO)).estado).toBe('prueba');
    vencer();
    await avisar(evento('evt_i1', { billing_reason: 'subscription_cycle', amount_paid: 34_900, subscription: 'sub_p1' }, 'invoice.paid'));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'pro', estado: 'activa' });
    expect(await almacen.gastarCreditos(GUERO, 1)).toBe(true);
  });

  it('con la prueba vencida no se suman créditos extra a la factura (403, sin cargo en Stripe)', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    vencer();
    const r = await app.request('/plan/creditos-extra', {
      method: 'POST', headers: { Cookie: await entrar(GUERO), 'Content-Type': 'application/json' }, body: JSON.stringify({ clave: '7d0c2b4e-1f3a-4c5d-8e9f-0a1b2c3d4e5f' }),
    }, env());
    expect(r.status).toBe(403);
    expect(facturas).toHaveLength(0);
  });

  it.each(['past_due', 'unpaid', 'paused', 'incomplete_expired', 'canceled'])(
    'customer.subscription.updated → %s (leído de Stripe): baja a Gratis y la suscripción queda cancelada', async (estado) => {
      await avisar(evento('evt_p1', sesionPrueba()));
      subs.set('sub_p1', suscripcion({ status: estado }));
      expect((await avisar(evento('evt_u1', { id: 'sub_p1', status: estado }, 'customer.subscription.updated'))).status).toBe(200);
      expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'gratis', estado: null });
      expect(subs.get('sub_p1')!.status === 'canceled' || estado === 'incomplete_expired').toBe(true);
      // Un reintento de cobro / factura pagada posterior de esa suscripción ya no revive el plan sin pasar por Checkout.
      expect(await almacen.activar({ negocioId: GUERO, plan: 'pro', sesionPago: 'cs_tarde', eventoId: null, cliente: 'cus_p1', suscripcion: 'sub_p1' })).toBe('cancelada');
    });

  it('past_due: cancela en Stripe una sola vez; el mismo aviso repetido no truena y no cancela de nuevo', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    subs.set('sub_p1', suscripcion({ status: 'past_due' }));
    for (let i = 0; i < 3; i++) expect((await avisar(evento('evt_u1', { id: 'sub_p1', status: 'past_due' }, 'customer.subscription.updated'))).status).toBe(200);
    expect(canceladas).toEqual(['sub_p1']);
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
  });

  it('el estado sale de Stripe, no del aviso: un aviso "past_due" viejo con la suscripción ya activa no baja nada', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    subs.set('sub_p1', suscripcion({ status: 'active' }));
    await avisar(evento('evt_u_viejo', { id: 'sub_p1', status: 'past_due' }, 'customer.subscription.updated'));
    expect((await almacen.leer(GUERO)).plan).toBe('pro');
    expect(canceladas).toEqual([]);
  });

  it.each(['trialing', 'active', 'incomplete'])('customer.subscription.updated → %s: no baja ni cancela', async (estado) => {
    await avisar(evento('evt_p1', sesionPrueba()));
    subs.set('sub_p1', suscripcion({ status: estado }));
    await avisar(evento('evt_u2', { id: 'sub_p1', status: estado }, 'customer.subscription.updated'));
    expect((await almacen.leer(GUERO)).plan).toBe('pro');
    expect(canceladas).toEqual([]);
  });
});

describe('dos pruebas abiertas en dos pestañas', () => {
  const sesionB = () => sesionPrueba({ id: 'cs_test_prueba_b', subscription: 'sub_p2' });
  beforeEach(() => { subs.set('sub_p2', suscripcion({ id: 'sub_p2' })); });

  it('por webhook: activa una, y la suscripción sobrante se cancela en Stripe (no cobra $349 al día 15)', async () => {
    await avisar(evento('evt_a', sesionPrueba()));
    await avisar(evento('evt_b', sesionB()));
    expect(almacen.activaciones).toBe(1);
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'pro', estado: 'prueba' });
    expect(canceladas).toEqual(['sub_p2']);
    expect(subs.get('sub_p1')!.status).toBe('trialing');   // la buena sigue viva
    // Stripe reintenta el aviso de la pestaña B: no truena y no hay doble cancelación.
    expect((await avisar(evento('evt_b', sesionB()))).status).toBe(200);
    expect(canceladas).toEqual(['sub_p2']);
  });

  it('a la vez (las dos llegan juntas): solo una queda viva en Stripe', async () => {
    await Promise.all([avisar(evento('evt_a', sesionPrueba())), avisar(evento('evt_b', sesionB()))]);
    expect(almacen.activaciones).toBe(1);
    const vivas = ['sub_p1', 'sub_p2'].filter((id) => subs.get(id)!.status === 'trialing');
    expect(vivas).toHaveLength(1);
    expect(almacen.filas.get(GUERO)!.suscripcion).toBe(vivas[0]);
  });

  it('por la confirmación en pantalla (GET /plan/pago/:sesion) también cancela la sobrante', async () => {
    sesiones.set('cs_test_prueba1', sesionPrueba());
    sesiones.set('cs_test_prueba_b', sesionB());
    const cookie = await entrar(GUERO);
    expect(await (await app.request('/plan/pago/cs_test_prueba1', { headers: { Cookie: cookie } }, env())).json()).toMatchObject({ confirmado: true });
    expect(await (await app.request('/plan/pago/cs_test_prueba_b', { headers: { Cookie: cookie } }, env())).json()).toMatchObject({ confirmado: false, plan: 'pro' });
    expect(canceladas).toEqual(['sub_p2']);
  });

  it('una prueba sobre un plan de paga ("ya paga") también se cancela; la pagada no se toca', async () => {
    subs.set('sub_pagada', suscripcion({ id: 'sub_pagada', status: 'active' }));
    await almacen.activar({ negocioId: GUERO, plan: 'pro', sesionPago: 'cs_pagada', eventoId: null, cliente: 'cus_p1', suscripcion: 'sub_pagada' });
    await avisar(evento('evt_p1', sesionPrueba()));
    expect(canceladas).toEqual(['sub_p1']);
    expect(subs.get('sub_pagada')!.status).toBe('active');
  });

  it('si la sobrante ya estaba cancelada, no truena (200)', async () => {
    await avisar(evento('evt_a', sesionPrueba()));
    subs.set('sub_p2', suscripcion({ id: 'sub_p2', status: 'canceled' }));
    // La sesión B se leyó antes de cancelarse (trialing al leer); al cancelar ya estaba cancelada.
    const leer = subs.get('sub_p2')!;
    subs.set('sub_p2', { ...leer, status: 'trialing' });
    const original = subs.get.bind(subs);
    let primera = true;
    subs.get = ((id: string) => { if (id === 'sub_p2' && !primera) return { ...leer, status: 'canceled' }; if (id === 'sub_p2') primera = false; return original(id); }) as typeof subs.get;
    expect((await avisar(evento('evt_b', sesionB()))).status).toBe(200);
    expect(canceladas).toEqual([]);
    expect(almacen.activaciones).toBe(1);
  });
});

describe('pasarelaStripe.cancelarSuscripcion (idempotente)', () => {
  const stripeFalso = (estados: string[], borrarFalla = false) => {
    const llamadas: { metodo: string; url: string; llave: string | null }[] = [];
    const f = (async (u: string, init: RequestInit = {}) => {
      const metodo = init.method ?? 'GET';
      llamadas.push({ metodo, url: u, llave: new Headers(init.headers).get('Idempotency-Key') });
      if (metodo === 'DELETE') {
        return borrarFalla
          ? new Response(JSON.stringify({ error: { message: 'already canceled' } }), { status: 400 })
          : new Response(JSON.stringify({ id: 'sub_x', status: 'canceled' }));
      }
      return new Response(JSON.stringify({ id: 'sub_x', status: estados.shift() ?? 'canceled' }));
    }) as unknown as typeof fetch;
    return { p: pasarelaStripe('sk_test_x', f), llamadas };
  };

  it('viva → DELETE /subscriptions/:id con llave de idempotencia', async () => {
    const { p, llamadas } = stripeFalso(['trialing']);
    expect(await p.cancelarSuscripcion('sub_x')).toBe('cancelada');
    expect(llamadas.map((l) => l.metodo)).toEqual(['GET', 'DELETE']);
    // invoice_now: los extras pendientes se facturan al cancelar; prorate=false: sin crédito por tiempo no usado.
    expect(llamadas[1]).toMatchObject({ url: 'https://api.stripe.com/v1/subscriptions/sub_x?invoice_now=true&prorate=false', llave: 'cancelar:sub_x' });
  });

  it.each(['canceled', 'incomplete_expired'])('ya %s → no llama DELETE', async (estado) => {
    const { p, llamadas } = stripeFalso([estado]);
    expect(await p.cancelarSuscripcion('sub_x')).toBe('ya_estaba');
    expect(llamadas.map((l) => l.metodo)).toEqual(['GET']);
  });

  it('carrera: el DELETE falla porque otro la canceló → "ya_estaba", no truena', async () => {
    const { p } = stripeFalso(['past_due', 'canceled'], true);
    expect(await p.cancelarSuscripcion('sub_x')).toBe('ya_estaba');
  });

  it('el DELETE falla y sigue viva → error (Stripe reintenta el aviso)', async () => {
    const { p } = stripeFalso(['past_due', 'past_due'], true);
    await expect(p.cancelarSuscripcion('sub_x')).rejects.toThrow();
  });
});

describe('dos pagos normales en dos pestañas (Pro / Negocio): nunca dos suscripciones cobrando', () => {
  // Regla: lo pagado gana a la prueba; entre dos de paga queda el plan más alto (Negocio > Pro); mismo plan, la primera.
  const sesionPaga = (n: string, total: number) => sesionPrueba({ id: `cs_test_${n}`, subscription: `sub_${n}`, amount_total: total, metadata: { negocio_id: GUERO } });
  const viva = (id: string) => subs.get(id)?.status === 'active';
  beforeEach(() => {
    for (const n of ['a', 'b']) subs.set(`sub_${n}`, suscripcion({ id: `sub_${n}`, status: 'active' }));
  });

  it.each([
    ['Pro + Pro', 34_900, 34_900, 'pro', 'sub_a', 'sub_b'],
    ['Negocio + Negocio', 89_900, 89_900, 'negocio', 'sub_a', 'sub_b'],
    ['Pro → Negocio (queda Negocio, sobra la de Pro)', 34_900, 89_900, 'negocio', 'sub_b', 'sub_a'],
    ['Negocio → Pro (queda Negocio, sobra la nueva de Pro)', 89_900, 34_900, 'negocio', 'sub_a', 'sub_b'],
  ])('%s', async (_n, totalA, totalB, plan, queda, sobra) => {
    await avisar(evento('evt_a', sesionPaga('a', totalA)));
    await avisar(evento('evt_b', sesionPaga('b', totalB)));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan, estado: 'activa' });
    expect(almacen.filas.get(GUERO)!.suscripcion).toBe(queda);
    expect(canceladas).toEqual([sobra]);
    expect(viva(queda)).toBe(true);
    // Stripe reintenta los dos avisos: no truena, no cambia de dueño ni cancela de más.
    expect((await avisar(evento('evt_a', sesionPaga('a', totalA)))).status).toBe(200);
    expect((await avisar(evento('evt_b', sesionPaga('b', totalB)))).status).toBe(200);
    expect(almacen.filas.get(GUERO)!.suscripcion).toBe(queda);
    expect(canceladas).toEqual([sobra]);
    // La que sobró no revive aunque llegue tarde otro aviso suyo.
    expect(await almacen.activar({ negocioId: GUERO, plan: 'negocio', sesionPago: 'cs_tarde', eventoId: null, cliente: 'cus_p1', suscripcion: sobra })).toBe('cancelada');
  });

  it('las dos llegan a la vez: queda una sola viva y es la que guarda la base', async () => {
    await Promise.all([avisar(evento('evt_a', sesionPaga('a', 34_900))), avisar(evento('evt_b', sesionPaga('b', 34_900)))]);
    const vivas = ['sub_a', 'sub_b'].filter(viva);
    expect(vivas).toHaveLength(1);
    expect(almacen.filas.get(GUERO)!.suscripcion).toBe(vivas[0]);
  });

  it('por la confirmación en pantalla también se cancela la que sobra', async () => {
    sesiones.set('cs_test_a', sesionPaga('a', 34_900));
    sesiones.set('cs_test_b', sesionPaga('b', 34_900));
    const cookie = await entrar(GUERO);
    expect(await (await app.request('/plan/pago/cs_test_a', { headers: { Cookie: cookie } }, env())).json()).toMatchObject({ confirmado: true });
    expect(await (await app.request('/plan/pago/cs_test_b', { headers: { Cookie: cookie } }, env())).json()).toMatchObject({ confirmado: false, plan: 'pro' });
    expect(canceladas).toEqual(['sub_b']);
  });

  it('pago sobre una prueba: lo pagado gana y se cancela la suscripción de la prueba (no cobra otra vez al día 15)', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    await avisar(evento('evt_b', sesionPaga('b', 34_900)));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'pro', estado: 'activa' });
    expect(almacen.filas.get(GUERO)!.suscripcion).toBe('sub_b');
    expect(canceladas).toEqual(['sub_p1']);
  });

  it('si cancelar la vieja falla, Stripe reintenta el aviso y el reintento la cancela', async () => {
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    const real = subs.get('sub_a')!;
    subs.delete('sub_a');                                    // el Stripe falso truena al cancelar
    expect((await avisar(evento('evt_b', sesionPaga('b', 89_900)))).status).toBe(500);
    subs.set('sub_a', real);
    expect((await avisar(evento('evt_b', sesionPaga('b', 89_900)))).status).toBe(200);
    expect(canceladas).toEqual(['sub_a']);
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'negocio' });
  });
});

// --- Revisión 3: créditos al pagar, devolución de la sobrante y Checkouts abiertos ----------------------------------
describe('créditos del ciclo al entrar un pago nuevo', () => {
  const sesionPaga = (n: string, total: number) => sesionPrueba({ id: `cs_test_${n}`, subscription: `sub_${n}`, amount_total: total, metadata: { negocio_id: GUERO } });
  beforeEach(() => { for (const n of ['a', 'b']) subs.set(`sub_${n}`, suscripcion({ id: `sub_${n}`, status: 'active' })); });

  it('prueba → gasta sus 180 → cancela → paga Pro: entra con 180 créditos (no con 0)', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    expect(await almacen.gastarCreditos(GUERO, 180)).toBe(true);
    await avisar(evento('evt_baja', { id: 'sub_p1' }, 'customer.subscription.deleted'));
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    expect((await almacen.leer(GUERO)).creditos).toMatchObject({ incluidos: 180, usados: 0, restantes: 180 });
  });

  it('prueba (gastada) + pago en otra pestaña: el pago entra con el ciclo en cero', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    await almacen.gastarCreditos(GUERO, 180);
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'pro', estado: 'activa', creditos: { usados: 0, restantes: 180 } });
  });

  it('paga Pro → gasta → cancela → recompra el mismo mes: ciclo en cero', async () => {
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    await almacen.gastarCreditos(GUERO, 150);
    await avisar(evento('evt_baja', { id: 'sub_a' }, 'customer.subscription.deleted'));
    await avisar(evento('evt_b', sesionPaga('b', 34_900)));
    expect((await almacen.leer(GUERO)).creditos).toMatchObject({ usados: 0, restantes: 180 });
  });

  it('de Pro a Negocio conserva lo usado: el tope sube a 350, no regala un mes', async () => {
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    await almacen.gastarCreditos(GUERO, 150);
    await avisar(evento('evt_b', sesionPaga('b', 89_900)));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'negocio', creditos: { incluidos: 350, usados: 150, restantes: 200 } });
  });
});

describe('suscripción sobrante: se devuelve su cobro', () => {
  const sesionPaga = (n: string, total: number) => sesionPrueba({ id: `cs_test_${n}`, subscription: `sub_${n}`, amount_total: total, metadata: { negocio_id: GUERO } });
  beforeEach(() => { for (const n of ['a', 'b']) subs.set(`sub_${n}`, suscripcion({ id: `sub_${n}`, status: 'active' })); });

  it('Pro + Pro en dos pestañas: la nueva se cancela y su $349 se devuelve una sola vez (aunque Stripe reintente)', async () => {
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    await avisar(evento('evt_b', sesionPaga('b', 34_900)));
    await avisar(evento('evt_b', sesionPaga('b', 34_900)));
    expect(canceladas).toEqual(['sub_b']);
    expect(reembolsos).toEqual(['in_b']);
  });

  it('Pro → Negocio: se devuelve el cobro de la de Pro (la que sobra), no el de Negocio', async () => {
    await avisar(evento('evt_a', sesionPaga('a', 34_900)));
    await avisar(evento('evt_b', sesionPaga('b', 89_900)));
    expect(reembolsos).toEqual(['in_a']);
  });

  it('pago sobre una prueba: la prueba no tiene factura pagada → nada que devolver, solo se cancela', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    await avisar(evento('evt_b', sesionPaga('b', 34_900)));
    expect(canceladas).toEqual(['sub_p1']);
    expect(reembolsos).toEqual([]);
  });
});

describe('POST /plan/pago expira el Checkout abierto del mismo negocio', () => {
  const pedir = async (cookie: string, compra = 'pro') =>
    app.request('/plan/pago', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ compra }) }, env());

  it('dos pestañas: al abrir la segunda, la primera queda expirada; la de otro negocio no se toca', async () => {
    abiertas.set('cs_test_lupita', LUPITA);
    const cookie = await entrar(GUERO);
    expect((await pedir(cookie)).status).toBe(201);
    expect((await pedir(cookie, 'negocio')).status).toBe(201);
    expect(expiradas).toEqual(['cs_test_nueva1']);
    expect([...abiertas.keys()].sort()).toEqual(['cs_test_lupita', 'cs_test_nueva2']);
  });

  it('una prueba vencida sin cobro cuenta como Gratis al comprar: puede pagar Pro (no "ya tienes plan")', async () => {
    await avisar(evento('evt_p1', sesionPrueba()));
    const cookie = await entrar(GUERO);
    expect((await pedir(cookie)).status).toBe(409);                  // prueba vigente: ya tiene plan
    reloj = new Date((AHORA + 14 * DIA + 1) * 1000);
    expect((await pedir(cookie)).status).toBe(201);
  });
});

describe('pasarelaStripe: devolver el cobro de la sobrante y expirar Checkouts (fetch falso)', () => {
  type Llamada = { metodo: string; url: string; cuerpo: string; llave: string | null };
  const falso = (rutas: (l: Llamada) => Response | undefined) => {
    const llamadas: Llamada[] = [];
    const f = (async (u: string, init: RequestInit = {}) => {
      const l = { metodo: init.method ?? 'GET', url: u, cuerpo: String(init.body ?? ''), llave: new Headers(init.headers).get('Idempotency-Key') };
      llamadas.push(l);
      return rutas(l) ?? new Response(JSON.stringify({ error: { message: 'ruta no simulada' } }), { status: 404 });
    }) as unknown as typeof fetch;
    return { p: pasarelaStripe('sk_test_x', f), llamadas };
  };
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });

  it('devuelve el último cobro del plan (alta o ciclo) con llave por factura; ignora la factura final de $0', async () => {
    const { p, llamadas } = falso((l) => {
      if (l.url.includes('/invoices?')) return json({ data: [
        { id: 'in_final', created: 30, amount_paid: 0, billing_reason: 'subscription_cycle' },
        { id: 'in_ciclo', created: 20, amount_paid: 34_900, billing_reason: 'subscription_cycle', payments: { data: [{ status: 'paid', payment: { payment_intent: 'pi_ciclo' } }] } },
        { id: 'in_alta', created: 10, amount_paid: 34_900, billing_reason: 'subscription_create', payment_intent: 'pi_alta' },
        { id: 'in_manual', created: 40, amount_paid: 11_900, billing_reason: 'manual', payment_intent: 'pi_manual' },
      ] });
      if (l.url.endsWith('/refunds')) return json({ id: 're_1' });
      return undefined;
    });
    expect(await p.reembolsarUltimoCobro('sub_x')).toEqual({ resultado: 'reembolsado', factura: 'in_ciclo' });
    const q = new URL(llamadas[0]!.url).searchParams;
    expect(q.get('subscription')).toBe('sub_x');
    expect(q.get('status')).toBe('paid');
    const r = llamadas[1]!;
    expect(r).toMatchObject({ metodo: 'POST', url: 'https://api.stripe.com/v1/refunds', llave: 'reembolso:in_ciclo' });
    expect(new URLSearchParams(r.cuerpo).get('payment_intent')).toBe('pi_ciclo');
  });

  it('API vieja (invoice.payment_intent) también sirve', async () => {
    const { p, llamadas } = falso((l) => {
      if (l.url.includes('/invoices?')) return json({ data: [{ id: 'in_alta', created: 10, amount_paid: 34_900, billing_reason: 'subscription_create', payment_intent: 'pi_alta' }] });
      if (l.url.endsWith('/refunds')) return json({ id: 're_1' });
      return undefined;
    });
    expect((await p.reembolsarUltimoCobro('sub_x')).resultado).toBe('reembolsado');
    expect(new URLSearchParams(llamadas[1]!.cuerpo).get('payment_intent')).toBe('pi_alta');
  });

  it('sin factura pagada (era prueba) → "sin_cobro" y no llama a /refunds', async () => {
    const { p, llamadas } = falso((l) => (l.url.includes('/invoices?') ? json({ data: [{ id: 'in_0', created: 1, amount_paid: 0, billing_reason: 'subscription_create' }] }) : undefined));
    expect(await p.reembolsarUltimoCobro('sub_x')).toEqual({ resultado: 'sin_cobro' });
    expect(llamadas.some((l) => l.url.endsWith('/refunds'))).toBe(false);
  });

  it('ya devuelto antes (Stripe dice "already been refunded") → no truena', async () => {
    const { p } = falso((l) => {
      if (l.url.includes('/invoices?')) return json({ data: [{ id: 'in_alta', created: 10, amount_paid: 34_900, billing_reason: 'subscription_create', payment_intent: 'pi_alta' }] });
      if (l.url.endsWith('/refunds')) return json({ error: { message: 'Charge ch_1 has already been refunded.' } }, 400);
      return undefined;
    });
    expect((await p.reembolsarUltimoCobro('sub_x')).resultado).toBe('reembolsado');
  });

  it('otro error al devolver → error (Stripe reintenta el aviso)', async () => {
    const { p } = falso((l) => {
      if (l.url.includes('/invoices?')) return json({ data: [{ id: 'in_alta', created: 10, amount_paid: 34_900, billing_reason: 'subscription_create', payment_intent: 'pi_alta' }] });
      if (l.url.endsWith('/refunds')) return json({ error: { message: 'boom' } }, 500);
      return undefined;
    });
    await expect(p.reembolsarUltimoCobro('sub_x')).rejects.toThrow();
  });

  it('expira solo los Checkouts abiertos de ESE negocio; si uno ya no se puede expirar, sigue', async () => {
    const { p, llamadas } = falso((l) => {
      if (l.url.includes('/checkout/sessions?')) return json({ data: [
        { id: 'cs_mio1', client_reference_id: GUERO }, { id: 'cs_ajeno', client_reference_id: LUPITA }, { id: 'cs_mio2', client_reference_id: GUERO },
      ] });
      if (l.url.endsWith('/cs_mio1/expire')) return json({ id: 'cs_mio1', status: 'expired' });
      if (l.url.endsWith('/cs_mio2/expire')) return json({ error: { message: 'not in an expireable state' } }, 400);
      return undefined;
    });
    expect(await p.expirarSesionesAbiertas(GUERO)).toEqual(['cs_mio1']);
    expect(new URL(llamadas[0]!.url).searchParams.get('status')).toBe('open');
    expect(llamadas.filter((l) => l.url.endsWith('/expire')).map((l) => l.url)).toEqual([
      'https://api.stripe.com/v1/checkout/sessions/cs_mio1/expire', 'https://api.stripe.com/v1/checkout/sessions/cs_mio2/expire',
    ]);
  });
});
