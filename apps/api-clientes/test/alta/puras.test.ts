// T-021 · slug (R2), vocabulario por giro (R28) y qué falta en cada paso (R6, R10). Puras.
import { describe, it, expect } from 'vitest';
import type { DatoAlta, TipoDato } from '../../src/alta/tipos';
import { slugDe } from '../../src/alta/slug';
import { vocabularioPorGiro, VOCABULARIO_GENERICO } from '../../src/alta/vocabulario';
import { faltantes, faltantesParaPublicar } from '../../src/alta/faltantes';

describe('slugDe (R2)', () => {
  it.each([
    ['El Güero', 'el-guero'],
    ['  Peluquería   Ñoño  ', 'peluqueria-nono'],
    ['Café & Té: "La Esquina"!', 'cafe-te-la-esquina'],
    ['Barbería 💈 Don José', 'barberia-don-jose'],
    ['ÁÉÍÓÚ ü', 'aeiou-u'],
    ['--hola--', 'hola'],
  ])('%s → %s', (nombre, slug) => expect(slugDe(nombre)).toBe(slug));
  it('nombre largo: máximo 40 sin guion al final', () => {
    const s = slugDe('Clínica Dental Integral de Especialidades Odontológicas del Centro');
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it('solo emojis o signos: "negocio"', () => {
    expect(slugDe('💈💈')).toBe('negocio');
    expect(slugDe('!!!')).toBe('negocio');
  });
});

describe('vocabularioPorGiro (R28)', () => {
  it('barbería: barberos y sillas', () => {
    const v = vocabularioPorGiro('Barbería');
    expect(v.personas).toBe('barberos');
    expect(v.lugar).toBe('silla');
    expect(v.clientes).toBe('clientes');
  });
  it('consultorio: pacientes y doctores', () => {
    const v = vocabularioPorGiro('consultorio dental');
    expect(v.clientes).toBe('pacientes');
    expect(v.personas).toBe('doctores');
    expect(v.lugar).toBe('consultorio');
  });
  it('sin giro o desconocido: palabras generales', () => {
    expect(vocabularioPorGiro('')).toEqual(VOCABULARIO_GENERICO);
    expect(vocabularioPorGiro('venta de llantas')).toEqual(VOCABULARIO_GENERICO);
    expect(vocabularioPorGiro(undefined)).toEqual(VOCABULARIO_GENERICO);
  });
});

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const dato = (tipo: TipoDato, datos: Record<string, unknown>, estado: DatoAlta['estado'] = 'confirmado', confianza: number | null = null): DatoAlta =>
  ({ id: id(), tipo, datos, estado, origen: estado === 'propuesto' ? 'lector' : 'formulario', confianza, archivo_id: null, reemplaza_id: null });

describe('faltantes por paso (R6, R10)', () => {
  it('negocio: vacío pide nombre; sin giro pide giro; completo no pide nada', () => {
    expect(faltantes('negocio', []).map((f) => f.campo)).toEqual(['nombre']);
    expect(faltantes('negocio', [dato('negocio', { nombre: 'X', giro: '' })]).map((f) => f.campo)).toEqual(['giro']);
    expect(faltantes('negocio', [dato('negocio', { nombre: 'X', giro: 'barbería' })])).toEqual([]);
  });
  it('equipo: al menos una persona confirmada', () => {
    expect(faltantes('equipo', [])).toEqual([{ paso: 'equipo', campo: 'personas', tipo: 'vacio' }]);
    expect(faltantes('equipo', [dato('persona', { nombre: 'Toño' }, 'propuesto', 0.9)]).map((f) => f.tipo)).toEqual(['confirmar', 'vacio']);
    expect(faltantes('equipo', [dato('persona', { nombre: 'Toño' })])).toEqual([]);
  });
  it('servicios: pide duración y quién lo hace (si hay más de una persona) de cada uno', () => {
    const toño = dato('persona', { nombre: 'Toño' });
    const memo = dato('persona', { nombre: 'Memo' });
    const corte = dato('servicio', { nombre: 'Corte', precio_centavos: 15000 });
    const barba = dato('servicio', { nombre: 'Barba', precio_centavos: 10000, duracion_min: 20, personas: [] });
    expect(faltantes('servicios', [toño])).toEqual([{ paso: 'servicios', campo: 'servicios', tipo: 'vacio' }]);
    expect(faltantes('servicios', [toño, memo, corte, barba])).toEqual([
      { paso: 'servicios', campo: 'duracion_min', tipo: 'vacio', ref: corte.id },
      { paso: 'servicios', campo: 'personas', tipo: 'vacio', ref: corte.id },
    ]);
    // con una sola persona no se pregunta quién lo hace
    expect(faltantes('servicios', [toño, corte]).map((f) => f.campo)).toEqual(['duracion_min']);
    // sin precio también se pregunta
    expect(faltantes('servicios', [toño, dato('servicio', { nombre: 'Tinte', duracion_min: 60 })]).map((f) => f.campo)).toEqual(['precio_centavos']);
  });
  it('horarios: cada persona con al menos un bloque; "todos igual" cubre a todos', () => {
    const toño = dato('persona', { nombre: 'Toño' });
    const memo = dato('persona', { nombre: 'Memo' });
    const deToño = dato('horario', { persona: 'toño', dias: [1, 2], abre: '10:00', cierra: '20:00' });
    expect(faltantes('horarios', [toño, memo, deToño])).toEqual([{ paso: 'horarios', campo: 'horario', tipo: 'vacio', ref: memo.id }]);
    expect(faltantes('horarios', [toño, memo, dato('horario', { persona: null, dias: [1], abre: '10:00', cierra: '20:00' })])).toEqual([]);
  });
  it('clientes: opcional, solo pide confirmar los propuestos', () => {
    expect(faltantes('clientes', [])).toEqual([]);
    expect(faltantes('clientes', [dato('cliente', { nombre: 'Ana', telefono: '3312345678' }, 'propuesto', 0.9)]).map((f) => f.tipo)).toEqual(['confirmar']);
  });
  it('orden: primero propuestos de menor confianza, luego vacíos', () => {
    const a = dato('servicio', { nombre: 'Corte', precio_centavos: 15000 }, 'propuesto', 0.97);
    const b = dato('servicio', { nombre: 'Corte + barba', precio_centavos: 22000 }, 'propuesto', 0.82);
    const c = dato('servicio', { nombre: 'Barba', precio_centavos: 10000 }, 'propuesto', 0.95);
    expect(faltantes('servicios', [a, b, c]).map((f) => f.ref ?? f.campo)).toEqual([b.id, c.id, a.id, 'servicios']);
  });
  it('los descartados no cuentan', () => {
    expect(faltantes('equipo', [dato('persona', { nombre: 'X' }, 'descartado')])).toEqual([{ paso: 'equipo', campo: 'personas', tipo: 'vacio' }]);
  });
  it('revisión: cualquier propuesto pendiente de cualquier tipo (también el vocabulario)', () => {
    const v = dato('vocabulario', VOCABULARIO_GENERICO, 'propuesto');
    expect(faltantes('revision', [v])).toEqual([{ paso: 'revision', campo: 'vocabulario', tipo: 'confirmar', ref: v.id }]);
  });
  it('para publicar: junta lo vacío de todos los pasos y los propuestos', () => {
    const completo = [
      dato('negocio', { nombre: 'X', giro: 'spa' }), dato('persona', { nombre: 'Ana' }),
      dato('servicio', { nombre: 'Masaje', precio_centavos: 50000, duracion_min: 60 }),
      dato('horario', { persona: null, dias: [1], abre: '10:00', cierra: '18:00' }),
    ];
    expect(faltantesParaPublicar(completo)).toEqual([]);
    expect(faltantesParaPublicar(completo.slice(0, 3)).map((f) => `${f.paso}.${f.campo}`)).toEqual(['horarios.horario']);
    expect(faltantesParaPublicar([...completo, dato('cliente', { nombre: 'B', telefono: '3312345678' }, 'propuesto', 0.9)])).toHaveLength(1);
  });
});
