// Pago de demostración (DINERO): sin llave de Stripe no se cobra nada ni se llama al servidor; con llave, Stripe como siempre.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearPago, type EstadoPlan } from '../src/plan/api';
import { comprarCreditosSegun, ESPERA_DEMO_MS, modoPago, pagarDemo, RESUMEN_DEMO, sumarPaquete } from '../src/plan/pagoDemo';

const tope: EstadoPlan = {
  plan: 'pro', desde: null, mensajes: null,
  creditos: { incluidos: 180, extra: 0, usados: 180, restantes: 0, pausado: true },
};
const sinPausa = () => Promise.resolve();
const rutas = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn(async () => new Response(JSON.stringify({ sesion_id: 'cs_test_1', client_secret: 'secreto', ...tope }), { status: 200 }));
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('modoPago', () => {
  it('sin llave (o vacía) → demostración', () => {
    expect(modoPago(undefined)).toBe('demo');
    expect(modoPago('')).toBe('demo');
  });
  it('con llave → Stripe', () => {
    expect(modoPago('pk_test_123')).toBe('stripe');
  });
});

describe('pago de demostración', () => {
  it('regresa el plan comprado y no llama a /plan/pago (ni a ningún lado)', async () => {
    expect(await pagarDemo('pro', sinPausa)).toBe('pro');
    expect(await pagarDemo('pro_recepcionista', sinPausa)).toBe('pro_recepcionista');
    expect(fetchFalso).not.toHaveBeenCalled();
  });
  it('tarda ~1.2 s ("Procesando…") antes de confirmar', async () => {
    vi.useFakeTimers();
    let listo = false;
    const p = pagarDemo('pro').then(() => { listo = true; });
    await vi.advanceTimersByTimeAsync(ESPERA_DEMO_MS - 1);
    expect(listo).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(listo).toBe(true);
  });
  it('resumen con los precios de los planes finales', () => {
    expect(RESUMEN_DEMO.pro).toEqual({ plan: 'Pro', precio: '$349 al mes', prueba: '14 días de prueba' });
    expect(RESUMEN_DEMO.pro_recepcionista).toMatchObject({ plan: 'Negocio', precio: '$899 al mes' });
  });
});

describe('camino de Stripe (con llave) sigue igual', () => {
  it('crearPago pide la sesión a /plan/pago', async () => {
    const r = await crearPago('pro');
    expect(r.client_secret).toBe('secreto');
    expect(rutas(fetchFalso).some((u) => u.endsWith('/plan/pago'))).toBe(true);
  });
});

describe('créditos extra', () => {
  it('sin llave: se suman 100 de demostración, sin red, y lo de IA sale de pausa', async () => {
    const e = await comprarCreditosSegun(undefined, 'clave-1', tope, sinPausa);
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(e.creditos).toEqual({ incluidos: 180, extra: 100, usados: 180, restantes: 100, pausado: false });
  });
  it('con llave: va al servidor (/plan/creditos-extra)', async () => {
    await comprarCreditosSegun('pk_test_123', 'clave-1', tope, sinPausa);
    expect(rutas(fetchFalso).some((u) => u.endsWith('/plan/creditos-extra'))).toBe(true);
  });
  it('sumarPaquete sin medidor (Gratis) no cambia nada', () => {
    const gratis: EstadoPlan = { plan: 'gratis', desde: null, creditos: null, mensajes: null };
    expect(sumarPaquete(gratis)).toBe(gratis);
  });
});
