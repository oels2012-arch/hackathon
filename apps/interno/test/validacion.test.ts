import { describe, expect, it } from 'vitest';
import { crearCliente, FalloInterno, type Transporte } from '../src/datos/cliente';
import { actividadReciente, cifrasClave, momentoCorto } from '../src/datos/cifras';

const resumenBueno = {
  desde: '2026-11-12', hasta: '2026-12-11', negocios_total: 4, negocios_nuevos: 2,
  citas_creadas: 10, citas_canceladas: 1, huecos_llenados: 3, dinero_recuperado_centavos: 45000,
};
const dia = (d: string, n: number) => ({
  dia: d, negocios_nuevos: 0, citas_creadas: n, citas_canceladas: 0, huecos_llenados: 0, dinero_recuperado_centavos: 0,
});

const con = (estado: number, json: unknown) => crearCliente(async () => (async () => ({ estado, json })) as Transporte);

describe('validación de respuestas de api-interna', () => {
  it('acepta un resumen con la forma de vistas-internas', async () => {
    await expect(con(200, resumenBueno).resumen()).resolves.toEqual(resumenBueno);
  });

  it('rechaza un resumen con forma rara (dinero negativo o campo faltante)', async () => {
    await expect(con(200, { ...resumenBueno, dinero_recuperado_centavos: -5 }).resumen()).rejects.toMatchObject({ codigo: 'RESPUESTA_RARA' });
    const { negocios_total: _, ...sinTotal } = resumenBueno;
    await expect(con(200, sinTotal).resumen()).rejects.toBeInstanceOf(FalloInterno);
  });

  it('rechaza un día con fecha que no es AAAA-MM-DD', async () => {
    await expect(con(200, [dia('11/12/2026', 1)]).porDia()).rejects.toMatchObject({ codigo: 'RESPUESTA_RARA' });
  });

  it('un 401 con el formato único de error se lee como "sin sesión"', async () => {
    const e = await con(401, { error: { codigo: 'NO_AUTORIZADO', mensaje: 'Necesitas iniciar sesión para ver esto.', rastreo: 'r1' } })
      .yo().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(FalloInterno);
    expect((e as FalloInterno).sinSesion).toBe(true);
  });

  it('sin red se marca como estado 0', async () => {
    const c = crearCliente(async () => async () => { throw new TypeError('Failed to fetch'); });
    const e = await c.negocios().catch((x: unknown) => x);
    expect((e as FalloInterno).sinRed).toBe(true);
  });
});

describe('cifras clave', () => {
  const serie = Array.from({ length: 14 }, (_, i) => dia(new Date(Date.UTC(2026, 10, 28 + i)).toISOString().slice(0, 10), i + 1));

  it('hoy = último día de la serie si coincide con "hasta"; semana = últimos 7', () => {
    const c = cifrasClave(resumenBueno, serie);
    expect(serie.at(-1)!.dia).toBe('2026-12-11');
    expect(c.hoy).toBe(14);
    expect(c.semana).toBe(8 + 9 + 10 + 11 + 12 + 13 + 14);
    expect(c.semanaAnterior).toBe(1 + 2 + 3 + 4 + 5 + 6 + 7);
    expect(c.negocios).toBe(4);
  });

  it('lo más reciente sale de los eventos sueltos, en su orden, y marca negocios pendientes', () => {
    const ev = (n: number, tipo: 'cita_creada' | 'negocio_registrado', monto: number | null) => ({
      evento_id: `e0000000-0000-4000-8000-00000000000${n}`, tipo, negocio_id: '10000000-0000-4000-8000-000000000001',
      negocio_slug: 'el-guero-barberia', negocio_nombre: 'El Güero Barbería', ocurrio_en: `2026-12-11T1${n}:00:00.000Z`,
      dia: '2026-12-11', monto_centavos: monto, moneda: monto === null ? null : 'MXN',
    });
    const r = actividadReciente([ev(2, 'cita_creada', 15000), ev(1, 'negocio_registrado', null)], [{
      negocio_id: '10000000-0000-4000-8000-000000000001', slug: 'el-guero-barberia', nombre: 'El Güero Barbería',
      giro: 'barbería', plan: 'gratis', registrado_en: '2026-12-11T15:00:00Z', pendiente_datos: true,
    }]);
    expect(r.map((x) => x.tipo)).toEqual(['cita_creada', 'negocio_registrado']);
    expect(r[0]).toMatchObject({ negocio: 'El Güero Barbería', montoCentavos: 15000, pendiente: true });
  });

  it('eventos: valida la forma de /eventos y rechaza un campo de más (p. ej. teléfono)', async () => {
    const bueno = {
      evento_id: 'e0000000-0000-4000-8000-000000000001', tipo: 'cita_creada', negocio_id: '10000000-0000-4000-8000-000000000001',
      negocio_slug: 'el-guero-barberia', negocio_nombre: 'El Güero Barbería', ocurrio_en: '2026-12-11T17:00:00.000Z',
      dia: '2026-12-11', monto_centavos: 15000, moneda: 'MXN',
    };
    await expect(con(200, [bueno]).eventos()).resolves.toHaveLength(1);
    await expect(con(200, [{ ...bueno, telefono: '3312345678' }]).eventos()).rejects.toMatchObject({ codigo: 'RESPUESTA_RARA' });
  });

  it('momentoCorto pinta la hora de la Ciudad de México', () => {
    expect(momentoCorto('2026-12-12T05:30:00Z')).toMatch(/11.*23:30/);
  });
});
