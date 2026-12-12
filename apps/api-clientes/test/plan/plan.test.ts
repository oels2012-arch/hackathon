// T-032 — ESTO ES DINERO. Webhook de Stripe: firma, repetidos y "solo con pago confirmado". Y el precio lo pone el servidor.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { abrirSesion, alFallar, rastreo, type Entorno } from '../../src/base';
import { crearPlan } from '../../src/plan';
import { almacenMemoria } from '../../src/plan/almacen';
import { firmaValida, firmarComoStripe } from '../../src/plan/firma';
import { pasarelaStripe, type Pasarela, type SesionStripe } from '../../src/plan/pasarela';
import { totalEsperado } from '../../src/plan/precios';
import { cookieDe, entorno, GUERO, LUPITA } from '../apoyo';

const WHSEC = 'whsec_prueba_' + 'z'.repeat(24);
const AHORA = 1_765_000_000;

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

function sesionPagada(extra: Partial<SesionStripe> = {}): SesionStripe {
  return {
    id: 'cs_test_abc123', status: 'complete', payment_status: 'paid', amount_total: totalEsperado('pro'), currency: 'mxn',
    livemode: false, mode: 'subscription', metadata: { negocio_id: GUERO, compra: 'pro' }, client_reference_id: GUERO, customer: 'cus_1', subscription: 'sub_1',
    ...extra,
  };
}

function evento(id: string, objeto: unknown, type = 'checkout.session.completed', livemode = false) {
  return JSON.stringify({ id, type, livemode, data: { object: objeto } });
}

let almacen: ReturnType<typeof almacenMemoria>;
let sesionesStripe: Map<string, SesionStripe>;
let creadas: { negocioId: string; compra: string }[];
let facturas: { cliente: string; suscripcion: string; centavos: number; clave: string }[];
let app: Hono<Entorno>;

beforeEach(() => {
  almacen = almacenMemoria();
  sesionesStripe = new Map();
  creadas = [];
  facturas = [];
  const pasarela: Pasarela = {
    async crearSesion(p) { creadas.push(p); return { id: 'cs_test_nueva', client_secret: 'cs_test_nueva_secret_x' }; },
    async leerSesion(id) { const s = sesionesStripe.get(id); if (!s) throw new Error('no'); return s; },
    async leerSuscripcion() { throw new Error('sin prueba en estas pruebas'); },
    async sumarASiguienteFactura(p) { facturas.push(p); return { id: 'ii_1' }; },
    async cancelarSuscripcion() { return 'cancelada'; },
    async reembolsarUltimoCobro() { return { resultado: 'sin_cobro' as const }; },
    async expirarSesionesAbiertas() { return []; },
  };
  const { plan, stripeWebhook } = crearPlan({ almacen: () => almacen, pasarela: () => pasarela, ahoraS: () => AHORA });
  app = new Hono<Entorno>();
  app.use('*', rastreo);
  app.onError(alFallar);
  app.post('/entrar/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.body(null, 204); });
  app.route('/', stripeWebhook);
  app.route('/', plan);
});

const env = () => entorno({ STRIPE_WEBHOOK_SECRET: WHSEC, STRIPE_SECRET_KEY: 'sk_test_x' });

async function avisar(cuerpo: string, firma?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const f = firma ?? (await firmarComoStripe(cuerpo, WHSEC, AHORA));
  if (f) headers['Stripe-Signature'] = f;
  return app.request('/stripe/webhook', { method: 'POST', headers, body: cuerpo }, env());
}

async function entrar(id: string) {
  return cookieDe(await app.request(`/entrar/${id}`, { method: 'POST' }, env()));
}

describe('firma del webhook (R8)', () => {
  it('firma válida pasa; firma mala, sin firma, otro secreto o vieja → 400 y no activa', async () => {
    const cuerpo = evento('evt_1', sesionPagada());
    expect((await avisar(cuerpo, 't=1,v1=deadbeef')).status).toBe(400);
    expect((await avisar(cuerpo, '')).status).toBe(400);
    expect((await avisar(cuerpo, await firmarComoStripe(cuerpo, 'whsec_otro', AHORA))).status).toBe(400);
    expect((await avisar(cuerpo, await firmarComoStripe(cuerpo, WHSEC, AHORA - 600))).status).toBe(400);
    expect(almacen.activaciones).toBe(0);
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
  });

  it('si alguien cambia el cuerpo después de firmar → 400', async () => {
    const original = evento('evt_1', sesionPagada());
    const firma = await firmarComoStripe(original, WHSEC, AHORA);
    const alterado = original.replace('"pro"', '"negocio"');
    expect((await avisar(alterado, firma)).status).toBe(400);
    expect(almacen.activaciones).toBe(0);
  });

  it('firmaValida acepta cuando hay varias v1 y una coincide', async () => {
    const buena = await firmarComoStripe('hola', WHSEC, AHORA);
    expect(await firmaValida('hola', `${buena},v1=00ff`, WHSEC, AHORA)).toBe(true);
    expect(await firmaValida('hola', buena, '', AHORA)).toBe(false);
  });
});

describe('activar solo con pago confirmado (R10)', () => {
  it('pago confirmado → el negocio queda Pro', async () => {
    const r = await avisar(evento('evt_1', sesionPagada()));
    expect(r.status).toBe(200);
    expect((await almacen.leer(GUERO)).plan).toBe('pro');
  });

  it.each([
    ['sin pagar', { payment_status: 'unpaid' as const }],
    ['sesión abierta', { status: 'open' as const }],
    ['monto distinto al del servidor', { amount_total: 100 }],
    ['otra moneda', { currency: 'usd' }],
    ['pago real (livemode)', { livemode: true }],
    ['no es suscripción', { mode: 'payment' }],
    ['sin negocio (client_reference_id)', { client_reference_id: null }],
    ['negocio de metadata distinto al de client_reference_id', { metadata: { negocio_id: LUPITA, compra: 'pro' } }],
  ])('%s → no activa', async (_n, extra) => {
    const r = await avisar(evento('evt_x', sesionPagada(extra)));
    expect(r.status).toBe(200); // a Stripe se le contesta OK para que no reintente; simplemente no se activa
    expect(almacen.activaciones).toBe(0);
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
  });

  it.each([
    ['metadata dice Negocio pero se cobró Pro → queda Pro', { compra: 'negocio' }],
    ['compra inventada en metadata → manda el cobro (Pro)', { compra: 'gratis_para_siempre' }],
  ])('%s (T-033: el plan sale del precio, no de metadata)', async (_n, meta) => {
    await avisar(evento('evt_m', sesionPagada({ metadata: { negocio_id: GUERO, ...meta } })));
    expect((await almacen.leer(GUERO)).plan).toBe('pro');
  });

  it('una baja que llega antes que la activación no deja revivir la suscripción', async () => {
    await avisar(evento('evt_baja0', { id: 'sub_1' }, 'customer.subscription.deleted'));
    await avisar(evento('evt_tarde', sesionPagada()));
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
  });

  it('evento real (livemode) a nivel aviso se ignora', async () => {
    await avisar(evento('evt_real', sesionPagada(), 'checkout.session.completed', true));
    expect(almacen.activaciones).toBe(0);
  });

  it('pago asíncrono que se confirma después también activa', async () => {
    await avisar(evento('evt_a', sesionPagada({ payment_status: 'unpaid' })));
    expect(almacen.activaciones).toBe(0);
    await avisar(evento('evt_b', sesionPagada(), 'checkout.session.async_payment_succeeded'));
    expect((await almacen.leer(GUERO)).plan).toBe('pro');
  });

  it('Negocio activa con 89900 (y queda activa, no en prueba)', async () => {
    await avisar(evento('evt_r', sesionPagada({ amount_total: 89_900, metadata: { negocio_id: GUERO, compra: 'negocio' } })));
    expect(await almacen.leer(GUERO)).toMatchObject({ plan: 'negocio', estado: 'activa', pruebaHasta: null });
  });

  it.each([29_900, 69_800, 39_900, 34_899])('precios viejos o inventados (%i) no activan nada', async (total) => {
    await avisar(evento('evt_v', sesionPagada({ amount_total: total })));
    expect(almacen.activaciones).toBe(0);
  });
});

describe('auditoría: GET /plan/pago/:sesion valida el id antes de ir a Stripe', () => {
  it('id con forma rara → 404 y nunca se pide a Stripe; id bueno sí pasa', async () => {
    const pedidos: string[] = [];
    const real = pasarelaStripe('sk_test_x');
    const pasarela = { ...real, leerSesion: async (id: string) => { pedidos.push(id); return sesionPagada({ id }); } } as Pasarela;
    const local = new Hono<Entorno>();
    local.use('*', rastreo);
    local.onError(alFallar);
    local.route('/', crearPlan({ almacen: () => almacen, pasarela: () => pasarela }).plan);
    const cookie = await entrar(GUERO);
    for (const id of ['abc', 'cs_', 'cs_test_', 'cs_test_a_b', 'cs_x..', 'cs_a%2F..%2Fcustomers', 'cs_test_a;b', 'pi_123']) {
      const r = await local.request(`/plan/pago/${id}`, { headers: { Cookie: cookie } }, env());
      expect(r.status, id).toBe(404);
    }
    expect(pedidos).toEqual([]);
    for (const id of ['cs_test_abc123', 'cs_live_A1b2', 'cs_Q9z']) {
      expect((await local.request(`/plan/pago/${id}`, { headers: { Cookie: cookie } }, env())).status, id).toBe(200);
    }
    expect(pedidos).toEqual(['cs_test_abc123', 'cs_live_A1b2', 'cs_Q9z']);
  });

  it('la pasarela real también lo rechaza (defensa doble, sin red)', async () => {
    await expect(pasarelaStripe('sk_test_x').leerSesion('cs_test_a_b')).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });
});

describe('evento repetido no duplica (R9)', () => {
  it('el mismo aviso 3 veces activa una sola vez', async () => {
    const cuerpo = evento('evt_1', sesionPagada());
    for (let i = 0; i < 3; i++) expect((await avisar(cuerpo)).status).toBe(200);
    expect(almacen.activaciones).toBe(1);
  });

  it('webhook + confirmación en pantalla de la misma sesión = una activación', async () => {
    sesionesStripe.set('cs_test_abc123', sesionPagada());
    await avisar(evento('evt_1', sesionPagada()));
    const cookie = await entrar(GUERO);
    const r = await app.request('/plan/pago/cs_test_abc123', { headers: { Cookie: cookie } }, env());
    expect(await r.json()).toMatchObject({ confirmado: true, plan: 'pro' });
    expect(almacen.activaciones).toBe(1);
  });

  it('cancelación de la suscripción regresa a Gratis una vez', async () => {
    await avisar(evento('evt_1', sesionPagada()));
    const baja = evento('evt_baja', { id: 'sub_1' }, 'customer.subscription.deleted');
    await avisar(baja);
    expect((await almacen.leer(GUERO)).plan).toBe('gratis');
    expect(await almacen.bajarAGratis({ eventoId: 'evt_baja', suscripcion: 'sub_1' })).toBe('repetido');
  });
});

describe('rutas con sesión (R6, R12)', () => {
  it('sin sesión → 401', async () => {
    expect((await app.request('/plan', {}, env())).status).toBe(401);
    expect((await app.request('/plan/pago', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"compra":"pro"}' }, env())).status).toBe(401);
  });

  it('¿qué plan tengo? empieza en gratis', async () => {
    const r = await app.request('/plan', { headers: { Cookie: await entrar(GUERO) } }, env());
    expect(await r.json()).toEqual({ plan: 'gratis', estado: null, desde: null, pruebaHasta: null, pruebaDisponible: true, creditos: null, mensajes: null });
  });

  it('crear pago: el navegador solo dice qué compra; mandar precio o plan raro → 400', async () => {
    const cookie = await entrar(GUERO);
    const pedir = (body: unknown) => app.request('/plan/pago', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, env());
    const ok = await pedir({ compra: 'pro' });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toEqual({ sesion_id: 'cs_test_nueva', client_secret: 'cs_test_nueva_secret_x' });
    expect(creadas).toEqual([{ negocioId: GUERO, compra: 'pro' }]);
    expect((await pedir({ compra: 'pro', precio: 1 })).status).toBe(400);
    expect((await pedir({ compra: 'gratis' })).status).toBe(400);
    expect((await pedir({ compra: 'pro_recepcionista' })).status).toBe(400); // ya no existe
    expect((await pedir({ compra: 'recepcionista' })).status).toBe(400);
  });

  it('si ya paga, no crea otra suscripción (no cobra Pro dos veces) → 409', async () => {
    await avisar(evento('evt_1', sesionPagada()));
    const r = await app.request('/plan/pago', { method: 'POST', headers: { Cookie: await entrar(GUERO), 'Content-Type': 'application/json' }, body: '{"compra":"negocio"}' }, env());
    expect(r.status).toBe(409);
    expect(creadas).toHaveLength(0);
  });

  it('otro negocio no puede confirmar un pago ajeno', async () => {
    sesionesStripe.set('cs_test_abc123', sesionPagada());
    const r = await app.request('/plan/pago/cs_test_abc123', { headers: { Cookie: await entrar(LUPITA) } }, env());
    expect(r.status).toBe(404);
    expect(almacen.activaciones).toBe(0);
  });
});

describe('pasarela Stripe (R6, R7)', () => {
  it('manda a Stripe el precio del servidor, en MXN, mensual, embebido y con el negocio en metadata', async () => {
    let cuerpo = '';
    const f = (async (_u: string, init: RequestInit) => { cuerpo = String(init.body); return new Response(JSON.stringify({ id: 'cs_test_1', client_secret: 's' })); }) as unknown as typeof fetch;
    await pasarelaStripe('sk_test_x', f).crearSesion({ negocioId: GUERO, compra: 'negocio' });
    const p = new URLSearchParams(cuerpo);
    expect(p.get('ui_mode')).toBe('embedded_page');
    expect(p.get('mode')).toBe('subscription');
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('89900');
    expect(p.get('line_items[1][price_data][unit_amount]')).toBeNull(); // Negocio es UNA línea (sin "Recepcionista" aparte)
    expect(p.get('subscription_data[trial_period_days]')).toBeNull(); // sin prueba
    expect(p.get('line_items[0][price_data][currency]')).toBe('mxn');
    expect(p.get('line_items[0][price_data][recurring][interval]')).toBe('month');
    expect(p.get('metadata[negocio_id]')).toBe(GUERO);
    expect(p.get('client_reference_id')).toBe(GUERO);
    expect(p.get('line_items[0][price_data][tax_behavior]')).toBe('inclusive'); // IVA incluido
  });

  it('con una llave real (sk_live_) no cobra', async () => {
    const f = vi.fn() as unknown as typeof fetch;
    await expect(pasarelaStripe('sk_live_x', f).crearSesion({ negocioId: GUERO, compra: 'pro' })).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
    expect(f).not.toHaveBeenCalled();
  });
});

describe('registro en la API completa', () => {
  it('el webhook no pasa por el candado CSRF (Stripe no manda Origin): sin firma → 400, no 403', async () => {
    const { crearApp } = await import('../../src/index');
    const r = await crearApp().request('/stripe/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, entorno({ STRIPE_WEBHOOK_SECRET: WHSEC }));
    expect(r.status).toBe(400);
  });

  it('POST /plan/pago SÍ pasa por el candado CSRF: sin Origin → 403', async () => {
    const { crearApp } = await import('../../src/index');
    const r = await crearApp().request('/plan/pago', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"compra":"pro"}' }, entorno());
    expect(r.status).toBe(403);
  });
});

describe('créditos de IA con tope de gasto', () => {
  const CLAVE = '7d0c2b4e-1f3a-4c5d-8e9f-0a1b2c3d4e5f';
  const extra = async (cookie: string, clave = CLAVE) =>
    app.request('/plan/creditos-extra', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ clave }) }, env());

  it('Negocio trae 350 créditos y 1,500 mensajes del chatbot', async () => {
    await avisar(evento('evt_r', sesionPagada({ amount_total: 89_900 })));
    const e = await almacen.leer(GUERO);
    expect(e.creditos).toMatchObject({ incluidos: 350, restantes: 350 });
    expect(e.mensajes).toEqual({ incluidos: 1500, usados: 0 });
    expect(await almacen.gastarCreditos(GUERO, 350)).toBe(true);
    expect(await almacen.gastarCreditos(GUERO, 1)).toBe(false);
  });

  it('Pro trae 180 créditos; al llegar al tope lo de IA se pausa', async () => {
    await avisar(evento('evt_1', sesionPagada()));
    expect((await almacen.leer(GUERO)).creditos).toEqual({ incluidos: 180, extra: 0, usados: 0, restantes: 180, pausado: false });
    expect(await almacen.gastarCreditos(GUERO, 180)).toBe(true);
    expect(await almacen.gastarCreditos(GUERO, 1)).toBe(false);
    expect((await almacen.leer(GUERO)).creditos).toMatchObject({ restantes: 0, pausado: true });
  });

  it('Gratis no gasta créditos de IA', async () => {
    expect(await almacen.gastarCreditos(GUERO, 1)).toBe(false);
  });

  it('paquete extra: +100 créditos y $119 a la SIGUIENTE factura; dos clics = una compra', async () => {
    await avisar(evento('evt_1', sesionPagada()));
    await almacen.gastarCreditos(GUERO, 180);
    const cookie = await entrar(GUERO);
    const r1 = await extra(cookie);
    expect(r1.status).toBe(201);
    expect(((await r1.json()) as { creditos: unknown }).creditos).toMatchObject({ extra: 100, restantes: 100, pausado: false });
    const r2 = await extra(cookie);
    expect(r2.status).toBe(200);
    expect((await almacen.leer(GUERO)).creditos?.extra).toBe(100);
    expect(facturas[0]).toMatchObject({ cliente: 'cus_1', suscripcion: 'sub_1', centavos: 11_900, clave: `extra:${GUERO}:${CLAVE}` });
    expect(facturas.every((f) => f.clave === facturas[0]!.clave)).toBe(true); // Stripe recibe la misma llave: no cobra doble
  });

  it('paquete extra sin ser Pro → 403 y no toca Stripe', async () => {
    const r = await extra(await entrar(GUERO));
    expect(r.status).toBe(403);
    expect(facturas).toHaveLength(0);
  });

  it('mes nuevo (factura del ciclo pagada) reinicia créditos una vez; la primera factura no', async () => {
    await avisar(evento('evt_1', sesionPagada()));
    await almacen.gastarCreditos(GUERO, 50);
    await avisar(evento('evt_inv0', { billing_reason: 'subscription_create', subscription: 'sub_1' }, 'invoice.paid'));
    expect((await almacen.leer(GUERO)).creditos?.usados).toBe(50);
    await avisar(evento('evt_inv1', { billing_reason: 'subscription_cycle', amount_paid: 34_900, parent: { subscription_details: { subscription: 'sub_1' } } }, 'invoice.paid'));
    expect((await almacen.leer(GUERO)).creditos?.usados).toBe(0);
  });

  it('Pro no trae mensajes del chatbot (es de Negocio)', async () => {
    await avisar(evento('evt_p', sesionPagada()));
    expect((await almacen.leer(GUERO)).mensajes).toBeNull();
  });
});
