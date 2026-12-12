import { describe, expect, it } from 'vitest';
import { crearCliente, FalloInterno, type Transporte } from '../src/datos/cliente';
import { actividadReciente, cifrasClave } from '../src/datos/cifras';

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

  it('actividad reciente mezcla altas y días con movimiento, de lo nuevo a lo viejo', () => {
    const r = actividadReciente([dia('2026-12-10', 2), dia('2026-12-11', 0)], [{
      negocio_id: '10000000-0000-4000-8000-000000000001', slug: 'el-guero-barberia', nombre: 'El Güero Barbería',
      giro: 'barbería', plan: 'gratis', registrado_en: '2026-12-11T15:00:00Z', pendiente_datos: false,
    }]);
    expect(r.map((x) => x.tipo)).toEqual(['negocio', 'dia']);
  });
});
