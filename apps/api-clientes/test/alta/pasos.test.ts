// T-021 · máquina de estados del alta (R4, R7, R8). Pura.
import { describe, it, expect } from 'vitest';
import { PASOS_ALTA, type PasoAlta } from '../../src/alta/tipos';
import { mover, ErrorTransicionAlta, type EventoAlta } from '../../src/alta/pasos';

describe('avanzar (R4)', () => {
  it('sigue el orden negocio → equipo → servicios → horarios → clientes → revisión', () => {
    const ruta: PasoAlta[] = ['negocio'];
    while (ruta.at(-1) !== 'revision') ruta.push(mover(ruta.at(-1)!, { tipo: 'avanzar' }));
    expect(ruta).toEqual(['negocio', 'equipo', 'servicios', 'horarios', 'clientes', 'revision']);
  });
  it('de revisión no se avanza: se publica', () => {
    expect(() => mover('revision', { tipo: 'avanzar' })).toThrow(ErrorTransicionAlta);
    expect(mover('revision', { tipo: 'publicar' })).toBe('publicado');
  });
});

describe('saltar (R7)', () => {
  it('solo el paso de clientes se puede saltar, y va a revisión', () => {
    expect(mover('clientes', { tipo: 'saltar' })).toBe('revision');
    for (const p of PASOS_ALTA.filter((x) => x !== 'clientes')) {
      expect(() => mover(p, { tipo: 'saltar' }), p).toThrow(ErrorTransicionAlta);
    }
  });
});

describe('volver (R7)', () => {
  it('a cualquier paso anterior desde cualquier paso que no sea publicado', () => {
    expect(mover('revision', { tipo: 'volver', paso: 'negocio' })).toBe('negocio');
    expect(mover('horarios', { tipo: 'volver', paso: 'servicios' })).toBe('servicios');
    expect(mover('equipo', { tipo: 'volver', paso: 'negocio' })).toBe('negocio');
  });
  it('nunca hacia adelante ni al mismo paso', () => {
    expect(() => mover('equipo', { tipo: 'volver', paso: 'horarios' })).toThrow(ErrorTransicionAlta);
    expect(() => mover('equipo', { tipo: 'volver', paso: 'equipo' })).toThrow(ErrorTransicionAlta);
    expect(() => mover('revision', { tipo: 'volver', paso: 'publicado' })).toThrow(ErrorTransicionAlta);
  });
});

describe('transiciones inválidas (R8)', () => {
  it('publicado es final: nada lo mueve', () => {
    const eventos: EventoAlta[] = [{ tipo: 'avanzar' }, { tipo: 'saltar' }, { tipo: 'publicar' }, { tipo: 'volver', paso: 'revision' }];
    for (const e of eventos) expect(() => mover('publicado', e)).toThrow(ErrorTransicionAlta);
  });
  it('publicar solo desde revisión', () => {
    for (const p of PASOS_ALTA.filter((x) => x !== 'revision')) {
      expect(() => mover(p, { tipo: 'publicar' }), p).toThrow(ErrorTransicionAlta);
    }
  });
  it('el error dice en palabras claras qué no se puede', () => {
    try {
      mover('negocio', { tipo: 'publicar' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ErrorTransicionAlta);
      expect((e as Error).message).toMatch(/negocio/);
    }
  });
  it('la tabla completa: exactamente estas transiciones son válidas', () => {
    const validas: string[] = [];
    const eventos: EventoAlta[] = [{ tipo: 'avanzar' }, { tipo: 'saltar' }, { tipo: 'publicar' }, ...PASOS_ALTA.map((paso) => ({ tipo: 'volver' as const, paso }))];
    for (const p of PASOS_ALTA) for (const e of eventos) {
      try { validas.push(`${p}:${e.tipo}${e.tipo === 'volver' ? '>' + e.paso : ''}→${mover(p, e)}`); } catch { /* inválida */ }
    }
    expect(validas.filter((v) => !v.includes(':volver'))).toEqual([
      'negocio:avanzar→equipo', 'equipo:avanzar→servicios', 'servicios:avanzar→horarios', 'horarios:avanzar→clientes',
      'clientes:avanzar→revision', 'clientes:saltar→revision', 'revision:publicar→publicado',
    ]);
    // volver: 1+2+3+4+5 = 15 combinaciones hacia atrás desde los 6 pasos no publicados
    expect(validas.filter((v) => v.includes(':volver'))).toHaveLength(15);
  });
});
