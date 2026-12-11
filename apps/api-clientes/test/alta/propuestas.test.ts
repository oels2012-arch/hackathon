// T-021 · extracción → propuestos: choques (R22), teléfonos (R30), sin duplicar (R31). Puro.
import { describe, it, expect } from 'vitest';
import { ExtraccionIA, type DatoAlta, type TipoDato } from '../../src/alta/tipos';
import { normalizarTelefono, propuestasDeExtraccion, resumenOmitidas } from '../../src/alta/propuestas';

let n = 0;
const dato = (tipo: TipoDato, datos: Record<string, unknown>, estado: DatoAlta['estado'] = 'confirmado'): DatoAlta =>
  ({ id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, tipo, datos, estado, origen: 'formulario', confianza: null, archivo_id: null, reemplaza_id: null });
const ex = (x: unknown) => ExtraccionIA.parse(x);

describe('normalizarTelefono (R30)', () => {
  it.each([
    ['33 1234 5678', '3312345678'], ['+52 33 1234 5678', '3312345678'], ['+52 1 33 1234 5678', '3312345678'],
    ['(33) 1234-5678', '3312345678'], ['1 33 1234 5678', '3312345678'],
  ])('%s → %s', (t, e) => expect(normalizarTelefono(t)).toBe(e));
  it.each(['', '12345', '33 1234 56789 0', 'sin tel', null, undefined])('inválido: %s', (t) => expect(normalizarTelefono(t)).toBeNull());
});

describe('propuestasDeExtraccion', () => {
  it('foto de El Güero: 3 servicios propuestos sin duración, con su confianza', () => {
    const r = propuestasDeExtraccion(ex({ servicios: [
      { nombre: 'Corte', precio_centavos: 15000, confianza: 0.97 },
      { nombre: 'Barba', precio_centavos: 10000, confianza: 0.95 },
      { nombre: 'Corte + barba', precio_centavos: 22000, confianza: 0.82 },
    ] }), []);
    expect(r.nuevos).toEqual([
      { tipo: 'servicio', datos: { nombre: 'Corte', precio_centavos: 15000 }, confianza: 0.97, reemplaza_id: null },
      { tipo: 'servicio', datos: { nombre: 'Barba', precio_centavos: 10000 }, confianza: 0.95, reemplaza_id: null },
      { tipo: 'servicio', datos: { nombre: 'Corte + barba', precio_centavos: 22000 }, confianza: 0.82, reemplaza_id: null },
    ]);
  });
  it('choque con confirmado (mismo servicio, otro precio): se propone como cambio con reemplaza_id (R22)', () => {
    const corte = dato('servicio', { nombre: 'corte', precio_centavos: 12000, duracion_min: 30 });
    const r = propuestasDeExtraccion(ex({ servicios: [{ nombre: 'Corte', precio_centavos: 15000, confianza: 0.9 }] }), [corte]);
    expect(r.nuevos).toEqual([{ tipo: 'servicio', datos: { nombre: 'Corte', precio_centavos: 15000 }, confianza: 0.9, reemplaza_id: corte.id }]);
  });
  it('mismo servicio con los mismos datos: no se repite', () => {
    const corte = dato('servicio', { nombre: 'Corte', precio_centavos: 15000 });
    expect(propuestasDeExtraccion(ex({ servicios: [{ nombre: 'CORTE', precio_centavos: 15000, confianza: 0.9 }] }), [corte]).nuevos).toEqual([]);
  });
  it('duración rara de la IA (7 min) se ignora: la pregunta el Configurador', () => {
    const r = propuestasDeExtraccion(ex({ servicios: [{ nombre: 'Ceja', precio_centavos: 5000, duracion_min: 7, confianza: 0.9 }] }), []);
    expect(r.nuevos[0]!.datos).toEqual({ nombre: 'Ceja', precio_centavos: 5000 });
  });
  it('clientes: normaliza, omite sin nombre / teléfono inválido / repetidos y no duplica lo que ya hay (R30, R31)', () => {
    const ya = dato('cliente', { nombre: 'Ana', telefono: '3312345678' });
    const r = propuestasDeExtraccion(ex({ clientes: [
      { nombre: 'Ana López', telefono: '+52 33 1234 5678', confianza: 0.9 }, // ya existe
      { nombre: 'Beto', telefono: '33-1111-2222', email: 'beto@correo.mx', confianza: 0.9 },
      { nombre: 'Beto otra vez', telefono: '3311112222', confianza: 0.9 }, // repetido en el archivo
      { nombre: '', telefono: '3311113333', confianza: 0.9 },
      { nombre: 'Sin tel', telefono: '', confianza: 0.9 },
      { nombre: 'Corto', telefono: '12345', confianza: 0.9 },
      { nombre: 'Correo malo', telefono: '3311114444', email: 'no-es-correo', confianza: 0.9 },
    ] }), [ya]);
    expect(r.nuevos.map((x) => x.datos)).toEqual([
      { nombre: 'Beto', telefono: '3311112222', email: 'beto@correo.mx' },
      { nombre: 'Correo malo', telefono: '3311114444', email: null },
    ]);
    expect(r.omitidas).toEqual({ sin_nombre: 1, telefono_invalido: 2, repetidas: 2 });
    expect(resumenOmitidas(r.omitidas)).toEqual({ total: 5, motivo: '1 sin nombre, 2 sin teléfono válido, 2 repetidas' });
  });
  it('personas y horarios; no repite personas que ya están', () => {
    const r = propuestasDeExtraccion(ex({
      personas: [{ nombre: 'Toño', confianza: 0.9 }, { nombre: 'Memo', confianza: 0.8 }],
      horarios: [{ persona: null, dias: [2, 1, 1], abre: '10:00', cierra: '20:00', confianza: 0.7 }, { dias: [1], abre: '20:00', cierra: '10:00', confianza: 0.7 }],
    }), [dato('persona', { nombre: 'tono' })]);
    expect(r.nuevos).toEqual([
      { tipo: 'persona', datos: { nombre: 'Memo' }, confianza: 0.8, reemplaza_id: null },
      { tipo: 'horario', datos: { persona: null, dias: [1, 2], abre: '10:00', cierra: '20:00' }, confianza: 0.7, reemplaza_id: null },
    ]);
  });
  it('negocio: propone cambio de giro sobre lo confirmado', () => {
    const neg = dato('negocio', { nombre: 'El Güero', giro: '', zona_horaria: 'America/Mexico_City' });
    const r = propuestasDeExtraccion(ex({ negocio: { giro: 'barbería', confianza: 0.9 } }), [neg]);
    expect(r.nuevos).toEqual([{ tipo: 'negocio', datos: { nombre: 'El Güero', giro: 'barbería', zona_horaria: 'America/Mexico_City' }, confianza: 0.9, reemplaza_id: neg.id }]);
  });
});
