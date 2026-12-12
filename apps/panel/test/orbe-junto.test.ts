/**
 * 12 dic · Orbe v2: dónde se para el orbe junto al dato, el ritmo del karaoke y la envolvente rápida de la voz.
 */
import { describe, expect, it } from 'vitest';
import { puntoJunto } from '../src/orbe/vuelo';
import { frasesDe, msDePalabra } from '../src/vistas/Karaoke';
import { golpeVoz } from '../src/orbe/OrbeParticulas';

const pantalla = { w: 1440, h: 900 };

describe('puntoJunto', () => {
  it('se pone a la izquierda del dato si cabe, centrado en su alto, sin taparlo', () => {
    const r = { left: 500, top: 300, width: 400, height: 100 };
    const p = puntoJunto(r, 58, pantalla);
    expect(p.x + 29).toBeLessThanOrEqual(r.left);
    expect(p.y).toBe(350);
  });
  it('si no cabe a la izquierda, va a la derecha', () => {
    const r = { left: 10, top: 300, width: 300, height: 40 };
    const p = puntoJunto(r, 58, pantalla);
    expect(p.x - 29).toBeGreaterThanOrEqual(r.left + r.width);
  });
  it('columnas (arriba): queda encima de la cifra, centrado', () => {
    const r = { left: 600, top: 400, width: 100, height: 30 };
    const p = puntoJunto(r, 58, pantalla, 10, true);
    expect(p.x).toBe(650);
    expect(p.y + 29).toBeLessThanOrEqual(r.top);
  });
  it('en celular, con el dato a todo lo ancho, se achica y entra en el margen izquierdo', () => {
    const p = puntoJunto({ left: 30, top: 400, width: 340, height: 40 }, 44, { w: 390, h: 844 });
    expect(p.lado).toBe(26);
    expect(p.x + 13).toBeLessThanOrEqual(30);
    expect(p.y).toBe(420);
  });
  it('nunca se sale de la pantalla', () => {
    const p = puntoJunto({ left: 0, top: 0, width: 390, height: 20 }, 44, { w: 390, h: 844 });
    expect(p.x).toBeGreaterThanOrEqual(22);
    expect(p.y).toBeGreaterThanOrEqual(22);
  });
});

describe('karaoke', () => {
  it('parte en frases cortas por puntuación o cada 7 palabras', () => {
    const f = frasesDe('El viernes es tu mejor día. Uno dos tres cuatro cinco seis siete ocho nueve');
    expect(f[0]).toEqual(['El', 'viernes', 'es', 'tu', 'mejor', 'día.']);
    expect(f[1]).toHaveLength(7);
    expect(f[2]).toEqual(['ocho', 'nueve']);
  });
  it('una palabra larga o con punto tarda más', () => {
    expect(msDePalabra('ochocientos')).toBeGreaterThan(msDePalabra('el'));
    expect(msDePalabra('día.')).toBeGreaterThan(msDePalabra('día'));
  });
});

describe('golpe de voz', () => {
  it('sigue cada sílaba: sube casi completo en 0.1 s y baja en ~0.5 s', () => {
    let g = 0;
    for (let i = 0; i < 6; i++) g = golpeVoz(g, 1, 1 / 60);
    expect(g).toBeGreaterThan(0.9);
    for (let i = 0; i < 30; i++) g = golpeVoz(g, 0, 1 / 60);
    expect(g).toBeLessThan(0.1);
  });
});
