// POST /avisos: R6 firma mala, R7 marca, R8 repetido, R9 contrato, R10 id de cabecera, R11–R13, R14, R26.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ErrorApiEsquema, type ErrorApi } from '@deskathon/shared';
import { aviso, contar, crearBanco, enviar, ENV, GUERO, OTRO, type Banco } from './ayudas';

let t: Banco;
beforeEach(async () => { t = await crearBanco(); });
afterEach(async () => { await t.b.cerrar(); });

const sinEscribir = async () => {
  expect(await contar(t.b, 'evento')).toBe(0);
  expect(await contar(t.b, 'metrica_dia')).toBe(0);
  expect(await contar(t.b, 'negocio_registrado')).toBe(0);
};
async function error(r: Response, codigo: string) {
  const j = (await r.json()) as ErrorApi;
  expect(ErrorApiEsquema.safeParse(j).success).toBe(true);
  expect(j.error.codigo).toBe(codigo);
  expect(j.error.rastreo).toBe(r.headers.get('x-rastreo'));
}

describe('firma (R6)', () => {
  it('aviso bien firmado: 200 y queda guardado', async () => {
    const a = aviso({ tipo: 'cita_creada' });
    const r = await enviar(t.app, a, { reloj: t.reloj });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, ya_recibido: false });
    expect(await contar(t.b, 'evento')).toBe(1);
  });
  it('firma mala: 401 y no guarda nada', async () => {
    const r = await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, firma: 'a'.repeat(64) });
    expect(r.status).toBe(401);
    await error(r, 'NO_AUTORIZADO');
    await sinEscribir();
  });
  it('firmado con otro secreto o cuerpo alterado después de firmar: 401', async () => {
    const a = aviso({ tipo: 'cita_creada' });
    expect((await enviar(t.app, a, { reloj: t.reloj, secreto: 'otro-secreto-que-no-es-el-compartido-123456' })).status).toBe(401);
    // firma del cuerpo original, pero se manda otro monto
    const { firmar } = await import('@deskathon/shared');
    const marca = String(t.reloj.ahora().getTime());
    const firma = await firmar(ENV.AVISO_SECRETO, marca, JSON.stringify(a));
    const r = await enviar(t.app, { ...a, monto_centavos: 1 }, { reloj: t.reloj, marca, firma });
    expect(r.status).toBe(401);
    await sinEscribir();
  });
  it('faltan cabeceras: 401', async () => {
    const r = await t.app.request('/avisos', { method: 'POST', body: JSON.stringify(aviso({ tipo: 'cita_creada' })) }, ENV);
    expect(r.status).toBe(401);
    await sinEscribir();
  });
  it('sin AVISO_SECRETO configurado: 500 sin filtrar detalles', async () => {
    const r = await t.app.request('/avisos', { method: 'POST', body: '{}' }, { ...ENV, AVISO_SECRETO: '' });
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toMatch(/AVISO_SECRETO/);
  });
});

describe('marca de tiempo (R7)', () => {
  const ms = 60_000;
  it('más de 5 min en el pasado: 401, aunque la firma sea buena', async () => {
    const a = aviso({ tipo: 'cita_creada' });
    const marca = String(t.reloj.ahora().getTime() - 5 * ms - 1);
    expect((await enviar(t.app, a, { reloj: t.reloj, marca })).status).toBe(401);
    await sinEscribir();
  });
  it('más de 5 min en el futuro: 401', async () => {
    const marca = String(t.reloj.ahora().getTime() + 5 * ms + 1);
    expect((await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, marca })).status).toBe(401);
    await sinEscribir();
  });
  it('justo dentro de la ventana vale; y al avanzar el reloj la misma firma ya no', async () => {
    const a = aviso({ tipo: 'cita_creada' });
    const marca = String(t.reloj.ahora().getTime() - 4 * ms);
    expect((await enviar(t.app, a, { reloj: t.reloj, marca })).status).toBe(200);
    t.reloj.avanzar(2 * ms); // ahora la marca tiene 6 min
    expect((await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, marca })).status).toBe(401);
  });
  it('marca que no es número: 401', async () => {
    expect((await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, marca: 'ayer' })).status).toBe(401);
  });
});

describe('repetidos (R8)', () => {
  it('el mismo evento dos veces: 200 "ya recibido" y NO suma a metrica_dia', async () => {
    const a = aviso({ tipo: 'hueco_llenado' });
    const r1 = await enviar(t.app, a, { reloj: t.reloj });
    const r2 = await enviar(t.app, a, { reloj: t.reloj });
    const r3 = await enviar(t.app, a, { reloj: t.reloj });
    expect(r1.status).toBe(200);
    expect(await r2.json()).toEqual({ ok: true, ya_recibido: true });
    expect(r3.status).toBe(200);
    expect(await contar(t.b, 'evento')).toBe(1);
    const [m] = await t.b.bd.consulta<{ huecos_llenados: number; dinero_recuperado_centavos: string }>('SELECT * FROM metrica_dia');
    expect(m!.huecos_llenados).toBe(1);
    expect(Number(m!.dinero_recuperado_centavos)).toBe(15000);
  });
  it('repetido tras un negocio_registrado no vuelve a tocar el negocio', async () => {
    const a = aviso({ tipo: 'negocio_registrado' });
    await enviar(t.app, a, { reloj: t.reloj });
    await t.b.bd.consulta(`UPDATE negocio_registrado SET plan = 'pro'`);
    await enviar(t.app, a, { reloj: t.reloj });
    expect((await t.b.bd.consulta<{ plan: string }>('SELECT plan FROM negocio_registrado'))[0]!.plan).toBe('pro');
  });
});

describe('contrato (R9, R10, R14)', () => {
  it('JSON roto con firma buena: 422 formato único', async () => {
    const r = await enviar(t.app, null, { reloj: t.reloj, crudo: '{no es json', idCabecera: 'x' });
    expect(r.status).toBe(422);
    await error(r, 'AVISO_INVALIDO');
    await sinEscribir();
  });
  it('tipo desconocido o campo faltante: 422', async () => {
    expect((await enviar(t.app, aviso({ tipo: 'cita_movida' as never }), { reloj: t.reloj })).status).toBe(422);
    const { monto_centavos: _m, ...sinMonto } = aviso({ tipo: 'cita_creada' });
    expect((await enviar(t.app, sinMonto, { reloj: t.reloj })).status).toBe(422);
    await sinEscribir();
  });
  it('R14: aviso con nombre, teléfono, correo o notas del cliente final: 422 y nada guardado', async () => {
    for (const extra of [{ cliente_nombre: 'Carlos' }, { telefono: '3312345601' }, { correo: 'c@x.mx' }, { notas: 'le gusta el fade' }]) {
      const r = await enviar(t.app, { ...aviso({ tipo: 'cita_creada' }), ...extra }, { reloj: t.reloj });
      expect(r.status).toBe(422);
      const j = (await r.json()) as ErrorApi;
      expect(j.error.campos?.length).toBeGreaterThan(0);
      expect(JSON.stringify(j)).not.toContain('Carlos'); // el error tampoco repite el dato
    }
    await sinEscribir();
  });
  it('R10: x-evento-id distinto del evento_id del cuerpo: 422 y nada guardado', async () => {
    const r = await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, idCabecera: '99999999-9999-4999-8999-999999999999' });
    expect(r.status).toBe(422);
    await sinEscribir();
  });
});

describe('qué guarda (R11–R13)', () => {
  it('negocio_registrado crea el negocio y guarda el evento; sin métrica de cita', async () => {
    const r = await enviar(t.app, aviso({ tipo: 'negocio_registrado' }), { reloj: t.reloj });
    expect(r.status).toBe(200);
    const [n] = await t.b.bd.consulta<Record<string, unknown>>('SELECT * FROM negocio_registrado');
    expect(n).toMatchObject({ negocio_id: GUERO, slug: 'el-guero', nombre: 'El Güero Barbería', giro: 'barbería', plan: 'gratis', pendiente_datos: false });
    expect(await contar(t.b, 'evento')).toBe(1);
    expect(await contar(t.b, 'metrica_dia')).toBe(0);
  });
  it('cita de un negocio desconocido lo crea "pendiente de datos"; luego el alta lo completa', async () => {
    await enviar(t.app, aviso({ tipo: 'cita_creada', negocio_id: OTRO }), { reloj: t.reloj });
    let [n] = await t.b.bd.consulta<{ pendiente_datos: boolean; nombre: string }>('SELECT * FROM negocio_registrado');
    expect(n!.pendiente_datos).toBe(true);
    await enviar(t.app, aviso({ tipo: 'negocio_registrado', negocio_id: OTRO, negocio: { slug: 'otro', nombre: 'Otro Spa', giro: 'spa' } }), { reloj: t.reloj });
    [n] = await t.b.bd.consulta('SELECT * FROM negocio_registrado');
    expect(n).toMatchObject({ pendiente_datos: false, nombre: 'Otro Spa' });
    expect(await contar(t.b, 'negocio_registrado')).toBe(1);
  });
  it('slug que ya es de otro negocio: 409 y nada a medias', async () => {
    await enviar(t.app, aviso({ tipo: 'negocio_registrado' }), { reloj: t.reloj });
    const r = await enviar(t.app, aviso({ tipo: 'negocio_registrado', negocio_id: OTRO }), { reloj: t.reloj });
    expect(r.status).toBe(409);
    expect(await contar(t.b, 'negocio_registrado')).toBe(1);
    expect(await contar(t.b, 'evento')).toBe(1);
  });
  it('suma por día y negocio; dinero recuperado = solo hueco_llenado, en centavos', async () => {
    const e = (a: Record<string, unknown>) => enviar(t.app, a, { reloj: t.reloj });
    await e(aviso({ tipo: 'cita_creada', monto_centavos: 20000 }));
    await e(aviso({ tipo: 'cita_creada', monto_centavos: 15000 }));
    await e(aviso({ tipo: 'cita_cancelada' }));
    await e(aviso({ tipo: 'hueco_llenado', monto_centavos: 15000 }));
    await e(aviso({ tipo: 'hueco_llenado', monto_centavos: 5050 }));
    await e(aviso({ tipo: 'cita_creada', dia: '2026-12-10' }));
    const filas = await t.b.bd.consulta<Record<string, unknown>>('SELECT dia::text, citas_creadas, citas_canceladas, huecos_llenados, dinero_recuperado_centavos::int AS d FROM metrica_dia ORDER BY dia');
    expect(filas).toEqual([
      { dia: '2026-12-10', citas_creadas: 1, citas_canceladas: 0, huecos_llenados: 0, d: 0 },
      { dia: '2026-12-11', citas_creadas: 2, citas_canceladas: 1, huecos_llenados: 2, d: 20050 },
    ]);
  });
});

describe('rastreo (R26)', () => {
  it('respeta x-rastreo de api-clientes en la respuesta y lo guarda en el evento', async () => {
    const r = await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, rastreo: 'rastreo-desde-clientes-1' });
    expect(r.headers.get('x-rastreo')).toBe('rastreo-desde-clientes-1');
    expect((await t.b.bd.consulta<{ rastreo: string }>('SELECT rastreo FROM evento'))[0]!.rastreo).toBe('rastreo-desde-clientes-1');
  });
  it('rechazos también llevan rastreo', async () => {
    const r = await enviar(t.app, aviso({ tipo: 'cita_creada' }), { reloj: t.reloj, firma: 'b'.repeat(64), rastreo: 'rastreo-desde-clientes-2' });
    expect(r.headers.get('x-rastreo')).toBe('rastreo-desde-clientes-2');
  });
});
