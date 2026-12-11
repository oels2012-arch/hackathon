// T-060 tarea 1: contrato del aviso (R1, R2, R14) y vistas internas (R18).
import { describe, it, expect } from 'vitest';
import { AvisoEvento, TIPOS_AVISO, VistaResumen, VistaPorDia, VistaPorNegocio, VistaNegocio, RangoMetricas } from '../src';

const base = {
  evento_id: '40000000-0000-4000-8000-000000000001',
  ocurrio_en: '2026-12-11T18:00:00.000Z',
  dia: '2026-12-11',
  negocio_id: '10010000-0000-4000-8000-000000000001',
};
const buenos = {
  negocio_registrado: { ...base, tipo: 'negocio_registrado', negocio: { slug: 'el-guero', nombre: 'El Güero Barbería', giro: 'barbería' } },
  cita_creada: { ...base, tipo: 'cita_creada', cita_id: '50000000-0000-4000-8000-000000000001', servicio_id: '60000000-0000-4000-8000-000000000001', monto_centavos: 15000, moneda: 'MXN' },
  cita_cancelada: { ...base, tipo: 'cita_cancelada', cita_id: '50000000-0000-4000-8000-000000000001' },
  hueco_llenado: { ...base, tipo: 'hueco_llenado', hueco_id: '70000000-0000-4000-8000-000000000001', cita_id: '50000000-0000-4000-8000-000000000002', servicio_id: '60000000-0000-4000-8000-000000000001', monto_centavos: 15000, moneda: 'MXN' },
} as const;

describe('AvisoEvento', () => {
  it('acepta los 4 tipos y solo esos (R1)', () => {
    expect([...TIPOS_AVISO].sort()).toEqual(['cita_cancelada', 'cita_creada', 'hueco_llenado', 'negocio_registrado']);
    for (const a of Object.values(buenos)) expect(AvisoEvento.safeParse(a).success).toBe(true);
    expect(AvisoEvento.safeParse({ ...base, tipo: 'cita_movida' }).success).toBe(false);
  });
  it('campos obligatorios según el tipo', () => {
    expect(AvisoEvento.safeParse({ ...buenos.cita_creada, monto_centavos: undefined }).success).toBe(false);
    expect(AvisoEvento.safeParse({ ...buenos.hueco_llenado, hueco_id: undefined }).success).toBe(false);
    expect(AvisoEvento.safeParse({ ...buenos.negocio_registrado, negocio: undefined }).success).toBe(false);
  });
  it('dinero entero no negativo y moneda de 3 letras mayúsculas', () => {
    expect(AvisoEvento.safeParse({ ...buenos.cita_creada, monto_centavos: 10.5 }).success).toBe(false);
    expect(AvisoEvento.safeParse({ ...buenos.cita_creada, monto_centavos: -1 }).success).toBe(false);
    expect(AvisoEvento.safeParse({ ...buenos.cita_creada, moneda: 'peso' }).success).toBe(false);
  });
  it('R14: cualquier campo personal o desconocido se rechaza (.strict)', () => {
    for (const a of Object.values(buenos)) {
      for (const extra of [{ cliente_nombre: 'Carlos' }, { telefono: '3312345601' }, { correo: 'a@b.mx' }, { notas: 'alérgico' }]) {
        expect(AvisoEvento.safeParse({ ...a, ...extra }).success).toBe(false);
      }
    }
    // también dentro del objeto negocio
    expect(AvisoEvento.safeParse({ ...buenos.negocio_registrado, negocio: { ...buenos.negocio_registrado.negocio, telefono: '1' } }).success).toBe(false);
  });
  it('un tipo no puede traer campos de otro', () => {
    expect(AvisoEvento.safeParse({ ...buenos.cita_cancelada, monto_centavos: 1, moneda: 'MXN' }).success).toBe(false);
  });
  it('dia con forma AAAA-MM-DD', () => {
    expect(AvisoEvento.safeParse({ ...buenos.cita_cancelada, dia: '11/12/2026' }).success).toBe(false);
  });
});

describe('vistas internas', () => {
  it('rango: fechas ISO', () => {
    expect(RangoMetricas.safeParse({ desde: '2026-12-01', hasta: '2026-12-07' }).success).toBe(true);
    expect(RangoMetricas.safeParse({ desde: 'ayer' }).success).toBe(false);
  });
  it('formas de resumen, por día, por negocio y negocio', () => {
    const cuentas = { citas_creadas: 1, citas_canceladas: 0, huecos_llenados: 1, dinero_recuperado_centavos: 15000 };
    expect(VistaResumen.safeParse({ desde: '2026-12-01', hasta: '2026-12-07', negocios_total: 2, negocios_nuevos: 1, ...cuentas }).success).toBe(true);
    expect(VistaPorDia.safeParse({ dia: '2026-12-01', negocios_nuevos: 0, ...cuentas }).success).toBe(true);
    expect(VistaPorNegocio.safeParse({ negocio_id: base.negocio_id, slug: 'el-guero', nombre: 'El Güero', ...cuentas }).success).toBe(true);
    expect(VistaNegocio.safeParse({ negocio_id: base.negocio_id, slug: 'el-guero', nombre: 'El Güero', giro: 'barbería', plan: 'gratis', registrado_en: '2026-12-01T10:00:00.000Z', pendiente_datos: false }).success).toBe(true);
  });
});
