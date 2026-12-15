/**
 * 14 dic · El orbe presenta: grande, junto a lo que explica, sin tapar la columna de contenido.
 */
import { describe, expect, it } from 'vitest';
import { puntoPresentador, tamPresentador, unir, xEnTarima } from '../src/orbe/presentador';
import { fichas } from '../src/orbe/presentaEscena';

const pantalla = { w: 1440, h: 900, techo: 80, piso: 700 };

describe('tamPresentador', () => {
  it('es grande: ~150 px en celular y ~245 px en escritorio', () => {
    expect(tamPresentador(390)).toBeGreaterThanOrEqual(140);
    expect(tamPresentador(390)).toBeLessThanOrEqual(180);
    expect(tamPresentador(1440)).toBeGreaterThanOrEqual(220);
    expect(tamPresentador(1440)).toBeLessThanOrEqual(280);
  });
});

describe('puntoPresentador', () => {
  it('en escritorio se para a la izquierda de la columna, a la altura de lo que explica, sin taparla', () => {
    const columna = { left: 400, top: 150, width: 640, height: 450 };
    const objetivo = { left: 400, top: 300, width: 640, height: 40 };
    const p = puntoPresentador(objetivo, columna, 245, pantalla);
    expect(p.modo).toBe('lado');
    if (p.modo !== 'lado') return;
    expect(p.x + p.lado / 2).toBeLessThanOrEqual(columna.left);
    expect(p.y).toBe(320);
  });
  it('con columna ancha se achica para caber; nunca encima', () => {
    const columna = { left: 304, top: 150, width: 832, height: 450 };
    const p = puntoPresentador({ left: 304, top: 200, width: 832, height: 40 }, columna, 245, pantalla);
    expect(p.modo).toBe('lado');
    if (p.modo !== 'lado') return;
    expect(p.x + p.lado / 2).toBeLessThanOrEqual(columna.left);
    expect(p.lado).toBeGreaterThanOrEqual(176);
  });
  it('no se sale por abajo del piso (pie)', () => {
    const p = puntoPresentador({ left: 500, top: 690, width: 200, height: 30 }, { left: 500, top: 100, width: 400, height: 620 }, 245, pantalla);
    if (p.modo !== 'lado') throw new Error('debía ir a un lado');
    expect(p.y + p.lado / 2).toBeLessThanOrEqual(pantalla.piso);
  });
  it('en celular usa la tarima del pie', () => {
    const p = puntoPresentador({ left: 16, top: 300, width: 358, height: 40 }, { left: 16, top: 100, width: 358, height: 600 }, 156, { w: 390, h: 844, techo: 60, piso: 600 });
    expect(p.modo).toBe('tarima');
  });
});

describe('tarima', () => {
  it('se inclina poquito hacia lo que explica y no se sale', () => {
    const izq = xEnTarima(20, 390, 156);
    const der = xEnTarima(370, 390, 156);
    expect(der).toBeGreaterThan(izq);
    expect(izq - 156 / 2).toBeGreaterThanOrEqual(0);
  });
});

describe('ayudas', () => {
  it('unir junta cajas visibles', () => {
    expect(unir([{ left: 10, top: 10, width: 10, height: 10 }, { left: 50, top: 0, width: 5, height: 40 }, { left: 0, top: 0, width: 0, height: 0 }]))
      .toEqual({ left: 10, top: 0, width: 45, height: 40 });
  });
  it('fichas: cifras sin comas y nombres', () => {
    expect(fichas('Quien más vendió fue Beto con 14,860 pesos.')).toEqual(['vendio', 'beto', '14860']);
    expect(fichas('$14,860')).toEqual(['14860']);
  });
});
