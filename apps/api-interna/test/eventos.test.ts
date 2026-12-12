// GET /eventos?limite= : sesión interna, máximo 50, solo campos de la base interna y nada personal.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { z } from 'zod';
import { ErrorApiEsquema, EVENTOS_MAX, VistaEvento } from '@deskathon/shared';
import { aviso, crearBanco, enviar, ENV, type Banco } from './ayudas';

let t: Banco;
let cookie = '';
beforeAll(async () => {
  t = await crearBanco(true);
  await enviar(t.app, aviso({ tipo: 'negocio_registrado' }), { reloj: t.reloj });
  // 60 avisos nuevos para pasar el máximo; el último es el más reciente.
  for (let i = 0; i < 60; i++) {
    const min = String(i % 60).padStart(2, '0');
    await enviar(t.app, aviso({ tipo: 'cita_creada', ocurrio_en: `2026-12-11T17:${min}:00.000Z` }), { reloj: t.reloj });
  }
  const s = await t.app.request('/sesion/demo', { method: 'POST' }, ENV);
  cookie = (s.headers.get('set-cookie') ?? '').split(';')[0]!;
});
afterAll(async () => { await t.b.cerrar(); });

const pedir = (ruta: string, conSesion = true) => t.app.request(ruta, { headers: conSesion ? { cookie } : {} }, ENV);
const lista = async (r: Response) => z.array(VistaEvento).parse(await r.json());

describe('GET /eventos', () => {
  it('sin sesión: 401 en formato único', async () => {
    const r = await pedir('/eventos', false);
    expect(r.status).toBe(401);
    expect(ErrorApiEsquema.safeParse(await r.json()).success).toBe(true);
  });
  it('sin limite: 20, de lo más nuevo a lo más viejo', async () => {
    const r = await pedir('/eventos');
    expect(r.status).toBe(200);
    const l = await lista(r);
    expect(l).toHaveLength(20);
    const fechas = l.map((e) => e.ocurrio_en);
    expect([...fechas].sort().reverse()).toEqual(fechas);
    expect(l[0]!.ocurrio_en).toBe('2026-12-11T17:59:00.000Z');
    expect(l[0]).toMatchObject({ tipo: 'cita_creada', negocio_nombre: 'El Güero Barbería', monto_centavos: 15000, moneda: 'MXN' });
  });
  it('respeta el límite pedido y el máximo de 50', async () => {
    expect(await lista(await pedir('/eventos?limite=5'))).toHaveLength(5);
    expect(await lista(await pedir(`/eventos?limite=${EVENTOS_MAX}`))).toHaveLength(EVENTOS_MAX);
    for (const q of ['51', '0', '-1', '2.5', 'muchos', '']) {
      const r = await pedir(`/eventos?limite=${q}`);
      expect(r.status, q).toBe(400);
      expect(ErrorApiEsquema.safeParse(await r.json()).success).toBe(true);
    }
  });
  it('no trae datos personales ni ids de cita, hueco o servicio (solo las llaves del contrato)', async () => {
    const crudo = (await (await pedir('/eventos?limite=50')).json()) as Record<string, unknown>[];
    const permitidas = Object.keys(VistaEvento.shape).sort();
    for (const e of crudo) expect(Object.keys(e).sort()).toEqual(permitidas);
    const texto = JSON.stringify(crudo);
    expect(texto).not.toMatch(/telefono|correo|email|cliente|cita_id|hueco_id|servicio_id|rastreo|recibido_en/i);
  });
  it('los de la semilla también salen (montos nulos donde no hay dinero)', async () => {
    const l = await lista(await pedir('/eventos?limite=50'));
    expect(l.every((e) => (e.monto_centavos === null) === (e.moneda === null))).toBe(true);
  });
});
