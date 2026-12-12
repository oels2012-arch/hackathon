/** T-043 · El orbe se mueve lento y suave, y sabe cómo está mi micrófono. */
import { describe, expect, it } from 'vitest';
import { acercar, envolvente, SUBE_S, BAJA_S } from '../src/orbe/OrbeParticulas';
import { conDetalle, leerMicro, ponerMicro } from '../src/voz/micro';

const correr = (fps: number, segundos: number, crudo: number, desde = 0) => {
  let v = desde;
  for (let i = 0; i < fps * segundos; i++) v = envolvente(v, crudo, 1 / fps);
  return v;
};

describe('envolvente del volumen', () => {
  it('sube despacio: un grito de golpe no llega al tope en el primer cuadro', () => {
    expect(envolvente(0, 1, 1 / 60)).toBeLessThan(0.06);
    expect(correr(60, SUBE_S, 1)).toBeGreaterThan(0.6);
  });
  it('baja más despacio de lo que sube', () => {
    expect(BAJA_S).toBeGreaterThan(SUBE_S);
    expect(correr(60, 0.3, 0, 1)).toBeGreaterThan(0.6);
  });
  it('se ve igual a 30, 60 o 120 cuadros por segundo', () => {
    const a = correr(30, 1, 1), b = correr(60, 1, 1), c = correr(120, 1, 1);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
    expect(Math.abs(b - c)).toBeLessThan(0.01);
  });
  it('acercar nunca se pasa de la meta', () => {
    expect(acercar(0, 1, 10, 0.1)).toBeLessThanOrEqual(1);
  });
});

describe('micrófono del dueño', () => {
  it('guarda abierto / silenciado / apagado', () => {
    ponerMicro('abierto'); expect(leerMicro()).toBe('abierto');
    ponerMicro('silenciado'); expect(leerMicro()).toBe('silenciado');
    ponerMicro('apagado'); expect(leerMicro()).toBe('apagado');
  });
  it('el volumen con detalle separa mi voz de la del asistente', () => {
    const v = conDetalle(() => 0.5, () => 0.2, () => 0.5);
    expect(v()).toBe(0.5);
    expect(v.entrada?.()).toBe(0.2);
    expect(v.salida?.()).toBe(0.5);
  });
});
