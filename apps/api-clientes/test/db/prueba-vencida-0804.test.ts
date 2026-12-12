// T-037 (revisión de dinero) · 0804_prueba_vencida.sql sin red (PGlite). Una prueba de Pro cuyo fin ya pasó (sin que
// Stripe haya cobrado ni avisado) cuenta como GRATIS al gastar créditos y en la voz; la API la lee como Gratis
// (almacenNeon → estadoDe). Si llega la factura pagada (stripe_reiniciar_mes) vuelve a Pro 'activa'. Permisos intactos.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { GUERO, LUPITA } from '../apoyo';

type Fila = Record<string, any>;
let b: BaseLocal;
const MIGRACION = new URL('../../../../db/clientes/migraciones/0804_prueba_vencida.sql', import.meta.url);

const como = async (negocio: string, q: string, p: unknown[] = []) =>
  ((await consultarComoNegocio(b.sql, negocio, (sql) => [sql.query(q, p)])).at(-1) ?? []) as Fila[];
const stripe = async (q: string, p: unknown[] = []) => (await b.sqlStripe.query(q, p)) as Fila[];
const error = async (fn: () => Promise<unknown>): Promise<string> => {
  try { await fn(); return ''; } catch (e) { const x = e as { code?: string; message: string }; return `${x.code ?? '?'} ${x.message}`; }
};
const prueba = (negocio = GUERO, sub = 'sub_P1') =>
  stripe(`SELECT stripe_activar_prueba($1, $2, $3::uuid, 'cus_P1', $4, now() + interval '14 days') AS r`, ['evt_' + sub, 'cs_' + sub, negocio, sub]).then((f) => f[0]!.r as string);
/** Simula que pasaron los 14 días (solo el dueño de la base puede escribir la fila). */
const vencer = (negocio = GUERO) => b.pg.query(`UPDATE plan_negocio SET prueba_hasta = now() - interval '1 minute' WHERE negocio_id = $1`, [negocio]);
const gastar = (n: number, negocio = GUERO) => como(negocio, 'SELECT plan_gastar_creditos($1::uuid, $2::int) AS r', [negocio, n]).then((f) => f[0]!.r as boolean);
const voz = (segundos: number, negocio = GUERO) => como(negocio, 'SELECT * FROM voz_reservar($1::uuid, $2::int)', [negocio, segundos]).then((f) => f[0]!);

beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });
beforeEach(async () => {
  await b.pg.exec('DELETE FROM stripe_procesado; DELETE FROM plan_negocio; DELETE FROM voz_consumo; DELETE FROM voz_consumo_global;');
});

describe('prueba vencida = Gratis en la base', () => {
  it('créditos: en la prueba vigente gasta; vencida ya no (aunque le queden)', async () => {
    expect(await prueba()).toBe('activado');
    expect(await gastar(10)).toBe(true);
    await vencer();
    expect(await gastar(1)).toBe(false);
    expect((await b.pg.query<Fila>('SELECT creditos_usados FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows[0]!.creditos_usados).toBe(10);
  });

  it('voz: vigente sin tope por negocio; vencida con el tope de Gratis (180 s)', async () => {
    await prueba();
    expect(await voz(120)).toMatchObject({ permitido: true, tope_hoy: null });
    await vencer();
    expect(await voz(60)).toMatchObject({ permitido: true, segundos_hoy: 180, tope_hoy: 180 });
    expect(await voz(1)).toMatchObject({ permitido: false, motivo: 'tope_negocio' });
  });

  it('solo afecta a ese negocio: la prueba vigente de Lupita sigue gastando', async () => {
    await prueba(GUERO, 'sub_P1');
    await prueba(LUPITA, 'sub_L1');
    await vencer(GUERO);
    expect(await gastar(1, GUERO)).toBe(false);
    expect(await gastar(1, LUPITA)).toBe(true);
  });

  it('si llega la factura pagada del ciclo (reiniciar_mes) vuelve a Pro "activa" y gasta', async () => {
    await prueba();
    await vencer();
    expect((await stripe(`SELECT stripe_reiniciar_mes('evt_m1', 'sub_P1') AS r`))[0]!.r).toBe('reiniciado');
    expect(await gastar(1)).toBe(true);
    expect((await voz(120)).tope_hoy).toBeNull();
  });

  it('Stripe avisa past_due → stripe_bajar_plan la pasa a Gratis y la suscripción ya no revive', async () => {
    await prueba();
    await vencer();
    expect((await stripe(`SELECT stripe_bajar_plan('evt_u1', 'sub_P1') AS r`))[0]!.r).toBe('bajado');
    expect((await stripe(`SELECT stripe_activar_plan('evt_x', 'cs_x', $1::uuid, 'pro', 'cus_P1', 'sub_P1') AS r`, [GUERO]))[0]!.r).toBe('cancelada');
  });

  it('pagado normal (estado activa) no cambia: sigue gastando y sin tope de voz por negocio', async () => {
    await stripe(`SELECT stripe_activar_plan('evt_a', 'cs_a', $1::uuid, 'pro', 'cus_A', 'sub_A')`, [GUERO]);
    expect(await gastar(180)).toBe(true);
    expect((await voz(120)).tope_hoy).toBeNull();
  });

  it('permisos y forma: SECURITY DEFINER, search_path fijo, sin PUBLIC; app_stripe no gasta ni pide voz', async () => {
    const f = (await b.pg.query<Fila>(`SELECT p.proname, p.prosecdef, p.proconfig, p.proacl::text AS acl FROM pg_proc p
      WHERE p.proname IN ('plan_gastar_creditos', 'voz_reservar') ORDER BY p.proname`)).rows;
    expect(f).toHaveLength(2);
    for (const x of f) {
      expect(x.prosecdef).toBe(true);
      expect(x.proconfig).toEqual(['search_path=pg_catalog, public']);
      expect(x.acl).not.toMatch(/(^|[{,])=X/);      // PUBLIC sin EXECUTE
      expect(x.acl).not.toMatch(/app_stripe=X/);
      expect(x.acl).toMatch(/app_clientes=X/);
    }
    expect(await error(() => stripe('SELECT plan_gastar_creditos($1::uuid, 1)', [GUERO]))).toMatch(/permission denied/i);
  });

  it('la migración es idempotente (se puede correr dos veces)', async () => {
    await b.pg.exec(readFileSync(MIGRACION, 'utf8'));
    await b.pg.exec(readFileSync(MIGRACION, 'utf8'));
    await prueba();
    await vencer();
    expect(await gastar(1)).toBe(false);
  });
});

describe('stripe_activar_plan: dos suscripciones de paga → una sola queda (0804)', () => {
  const pagar = (plan: string, sub: string) =>
    stripe(`SELECT stripe_activar_plan($1, $2, $3::uuid, $4, 'cus_A', $5) AS r`, ['evt_' + sub, 'cs_' + sub, GUERO, plan, sub]).then((f) => f[0]!.r as string);
  const subDe = async () => (await b.pg.query<Fila>('SELECT plan, estado, stripe_suscripcion FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows[0];

  it('Pro + Pro: queda la primera, la nueva sobra y no revive', async () => {
    expect(await pagar('pro', 'sub_A')).toBe('activado');
    expect(await pagar('pro', 'sub_B')).toBe('sobrante');
    expect(await subDe()).toMatchObject({ plan: 'pro', stripe_suscripcion: 'sub_A' });
    expect(await pagar('pro', 'sub_B')).toBe('cancelada');
  });

  it('Negocio + Negocio: queda la primera', async () => {
    await pagar('negocio', 'sub_A');
    expect(await pagar('negocio', 'sub_B')).toBe('sobrante');
    expect(await subDe()).toMatchObject({ plan: 'negocio', stripe_suscripcion: 'sub_A' });
  });

  it('Pro → Negocio: queda Negocio y se avisa cuál cancelar (la de Pro); repetido lo vuelve a decir', async () => {
    await pagar('pro', 'sub_A');
    expect(await pagar('negocio', 'sub_B')).toBe('reemplazado:sub_A');
    expect(await subDe()).toMatchObject({ plan: 'negocio', stripe_suscripcion: 'sub_B' });
    expect(await pagar('negocio', 'sub_B')).toBe('reemplazado:sub_A');
    expect(await pagar('pro', 'sub_A')).toBe('repetido');           // la sesión vieja ya se procesó
    expect(await subDe()).toMatchObject({ plan: 'negocio', stripe_suscripcion: 'sub_B' });
    // Cuando Stripe avise que sub_A se canceló, no toca el plan nuevo.
    expect((await stripe(`SELECT stripe_bajar_plan('evt_del_A', 'sub_A') AS r`))[0]!.r).toBe('sin_cambio');
  });

  it('Negocio → Pro: queda Negocio, sobra la nueva de Pro', async () => {
    await pagar('negocio', 'sub_A');
    expect(await pagar('pro', 'sub_B')).toBe('sobrante');
    expect(await subDe()).toMatchObject({ plan: 'negocio', stripe_suscripcion: 'sub_A' });
  });

  it('pago sobre una prueba: lo pagado gana y avisa cancelar la de la prueba', async () => {
    await prueba(GUERO, 'sub_P1');
    expect(await pagar('pro', 'sub_B')).toBe('reemplazado:sub_P1');
    expect(await subDe()).toMatchObject({ plan: 'pro', estado: 'activa', stripe_suscripcion: 'sub_B' });
  });

  it('a la vez (dos conexiones): una activa y la otra sobra', async () => {
    const r = await Promise.all([pagar('pro', 'sub_A'), pagar('pro', 'sub_B')]);
    expect(r.sort()).toEqual(['activado', 'sobrante']);
  });

  it('permisos de stripe_activar_plan intactos: solo app_stripe', async () => {
    const acl = (await b.pg.query<Fila>(`SELECT proacl::text AS acl, prosecdef, proconfig FROM pg_proc WHERE proname = 'stripe_activar_plan'`)).rows[0]!;
    expect(acl.prosecdef).toBe(true);
    expect(acl.proconfig).toEqual(['search_path=pg_catalog, public']);
    expect(acl.acl).toMatch(/app_stripe=X/);
    expect(acl.acl).not.toMatch(/app_clientes=X|(^|[{,])=X/);
    expect(await error(() => como(GUERO, `SELECT stripe_activar_plan('evt_z', 'cs_z', $1::uuid, 'pro', 'cus_z', 'sub_z')`, [GUERO]))).toMatch(/permission denied/i);
  });
});

describe('stripe_activar_plan: créditos del ciclo al entrar un pago (0804)', () => {
  const pagar = (plan: string, sub: string) =>
    stripe(`SELECT stripe_activar_plan($1, $2, $3::uuid, $4, 'cus_A', $5) AS r`, ['evt_' + sub, 'cs_' + sub, GUERO, plan, sub]).then((f) => f[0]!.r as string);
  const fila = async () => (await b.pg.query<Fila>('SELECT plan, creditos_usados, creditos_extra, mensajes_usados FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows[0]!;

  it('prueba gastada → cancela → paga Pro: ciclo en cero', async () => {
    await prueba(GUERO, 'sub_P1');
    expect(await gastar(180)).toBe(true);
    await stripe(`SELECT stripe_bajar_plan('evt_d', 'sub_P1')`);
    expect(await pagar('pro', 'sub_A')).toBe('activado');
    expect(await fila()).toMatchObject({ plan: 'pro', creditos_usados: 0, creditos_extra: 0, mensajes_usados: 0 });
    expect(await gastar(180)).toBe(true);
  });

  it('prueba gastada + pago en otra pestaña: ciclo en cero', async () => {
    await prueba(GUERO, 'sub_P1');
    await gastar(180);
    expect(await pagar('pro', 'sub_A')).toBe('reemplazado:sub_P1');
    expect(await fila()).toMatchObject({ creditos_usados: 0 });
  });

  it('paga, gasta, cancela y recompra el mismo mes: ciclo en cero (extras y mensajes también)', async () => {
    await pagar('negocio', 'sub_A');
    await gastar(300);
    await b.pg.query(`UPDATE plan_negocio SET creditos_extra = 100, mensajes_usados = 40`);
    await stripe(`SELECT stripe_bajar_plan('evt_d', 'sub_A')`);
    await pagar('negocio', 'sub_B');
    expect(await fila()).toMatchObject({ plan: 'negocio', creditos_usados: 0, creditos_extra: 0, mensajes_usados: 0 });
  });

  it('de Pro a Negocio conserva lo usado (tope sube a 350)', async () => {
    await pagar('pro', 'sub_A');
    await gastar(150);
    await pagar('negocio', 'sub_B');
    expect(await fila()).toMatchObject({ plan: 'negocio', creditos_usados: 150 });
    expect(await gastar(201)).toBe(false);
    expect(await gastar(200)).toBe(true);
  });

  it('el reemplazo repetido se busca por comparación exacta: otra sesión con el mismo prefijo no lo hereda', async () => {
    await pagar('pro', 'sub_A');
    expect(await pagar('negocio', 'sub_B')).toBe('reemplazado:sub_A');
    // cs_sub_B ya procesada; 'cs_sub_B2' empieza igual pero es otra sesión y otra suscripción (sobra frente a Negocio).
    expect((await stripe(`SELECT stripe_activar_plan('evt_z', 'cs_sub_B2', $1::uuid, 'pro', 'cus_A', 'sub_C') AS r`, [GUERO]))[0]!.r).toBe('sobrante');
  });
});
