import { describe, it, expect } from 'vitest';
import {
  mover, moverHueco, TRANSICIONES, TRANSICIONES_HUECO, ErrorTransicion,
  type EstadoOferta, type EventoOferta, type EstadoHueco, type EventoHueco,
} from '../../src/llenahuecos/estados';

const VALIDAS: [EstadoOferta, EventoOferta, EstadoOferta][] = [
  ['propuesta', 'avisar', 'enviada'],
  ['propuesta', 'otro', 'saltada'],
  ['propuesta', 'dejar_libre', 'descartada'],
  ['propuesta', 'vence', 'vencida'],
  ['enviada', 'acepta', 'aceptada'],
  ['enviada', 'rechaza', 'rechazada'],
  ['enviada', 'vence', 'vencida'],
  ['enviada', 'hora_ocupada', 'perdida'],
];
const ESTADOS: EstadoOferta[] = ['propuesta', 'enviada', 'aceptada', 'rechazada', 'vencida', 'perdida', 'saltada', 'descartada'];
const EVENTOS: EventoOferta[] = ['avisar', 'otro', 'dejar_libre', 'acepta', 'rechaza', 'vence', 'hora_ocupada'];

describe('oferta: transiciones válidas', () => {
  it.each(VALIDAS)('%s + %s -> %s', (de, ev, a) => {
    expect(mover(de, ev)).toBe(a);
  });
});

describe('oferta: transiciones inválidas', () => {
  const invalidas = ESTADOS.flatMap((s) => EVENTOS.map((e) => [s, e] as const))
    .filter(([s, e]) => !VALIDAS.some(([vs, ve]) => vs === s && ve === e));
  it('hay una muestra amplia', () => expect(invalidas.length).toBe(8 * 7 - VALIDAS.length));
  it.each(invalidas)('%s + %s lanza transicion_invalida', (s, e) => {
    expect(() => mover(s, e)).toThrow(ErrorTransicion);
    try { mover(s, e); } catch (err) {
      expect((err as ErrorTransicion).codigo).toBe('transicion_invalida');
      expect((err as Error).message).toMatch(/no se puede/i);
    }
  });
  it('los estados finales no aceptan nada', () => {
    for (const f of ['aceptada', 'rechazada', 'vencida', 'perdida', 'saltada', 'descartada'] as const) {
      expect(TRANSICIONES[f]).toEqual({});
      for (const e of EVENTOS) expect(() => mover(f, e)).toThrow(ErrorTransicion);
    }
  });
  it('estado o evento desconocido también lanza', () => {
    expect(() => mover('xyz' as EstadoOferta, 'avisar')).toThrow(ErrorTransicion);
    expect(() => mover('propuesta', 'xyz' as EventoOferta)).toThrow(ErrorTransicion);
  });
  it('no se puede avisar dos veces (dos clics)', () => {
    expect(() => mover(mover('propuesta', 'avisar'), 'avisar')).toThrow(ErrorTransicion);
  });
});

describe('hueco', () => {
  const VAL: [EstadoHueco, EventoHueco, EstadoHueco][] = [
    ['buscando', 'hay_candidatos', 'con_candidatos'],
    ['buscando', 'sin_candidatos', 'sin_candidatos'],
    ['con_candidatos', 'llenar', 'lleno'],
    ['con_candidatos', 'cerrar', 'cerrado'],
    ['con_candidatos', 'sin_candidatos', 'sin_candidatos'],
  ];
  it.each(VAL)('%s + %s -> %s', (de, ev, a) => expect(moverHueco(de, ev)).toBe(a));
  it('finales no aceptan nada', () => {
    for (const f of ['sin_candidatos', 'lleno', 'cerrado'] as const) {
      expect(TRANSICIONES_HUECO[f]).toEqual({});
      expect(() => moverHueco(f, 'llenar')).toThrow(ErrorTransicion);
    }
  });
  it('muestra de inválidas', () => {
    expect(() => moverHueco('buscando', 'llenar')).toThrow(ErrorTransicion);
    expect(() => moverHueco('buscando', 'cerrar')).toThrow(ErrorTransicion);
    expect(() => moverHueco('con_candidatos', 'hay_candidatos')).toThrow(ErrorTransicion);
  });
});
