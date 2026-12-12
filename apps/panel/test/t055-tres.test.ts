/** T-055 · Capa 3D: la coreografía sale del tipo de dato, rota sin repetir y cae a una que cabe si falta su ancla. */
import { beforeEach, describe, expect, it } from 'vitest';
import { COREOS, candidatas, coreoEfectivo, elegir, planPara, reiniciarRotacion, type FormaDato } from '../src/tres/elegir';
import { ICONOS_DE, TRAZOS_3D } from '../src/tres/iconos';

beforeEach(() => reiniciarRotacion());

describe('repertorio', () => {
  it('tiene al menos 8 coreografías distintas', () => {
    expect(new Set(COREOS).size).toBeGreaterThanOrEqual(8);
  });

  it('cada forma de dato tiene su propia coreografía primero', () => {
    expect(candidatas({ forma: 'cifra', dinero: true })[0]).toBe('digitos');
    expect(candidatas({ forma: 'cifra-par' })[0]).toBe('monedas');
    expect(candidatas({ forma: 'columnas' })[0]).toBe('columnas');
    expect(candidatas({ forma: 'barras' })[0]).toBe('barras');
    expect(candidatas({ forma: 'area' })[0]).toBe('cinta');
    expect(candidatas({ forma: 'tabla' })[0]).toBe('vidrio');
  });

  it('todos los íconos de los temas existen como trazo', () => {
    for (const lista of Object.values(ICONOS_DE)) for (const i of lista) expect(TRAZOS_3D[i]).toBeTruthy();
  });
});

describe('rotación', () => {
  it('nunca repite la misma dos veces seguidas, aunque el dato sea el mismo', () => {
    const formas: FormaDato[] = ['cifra', 'columnas', 'columnas', 'columnas', 'barras', 'tabla', 'tabla', 'cifra', 'cifra', 'area', 'seccion', 'seccion'];
    let anterior = '';
    const usadas = new Set<string>();
    for (const f of [...formas, ...formas]) {
      const p = elegir({ forma: f, tema: 'ventas', dinero: true, conHueco: true });
      expect(p.coreo).not.toBe(anterior);
      anterior = p.coreo;
      usadas.add(p.coreo);
    }
    expect(usadas.size).toBeGreaterThanOrEqual(8);
  });

  it('la misma pantalla recibe el mismo plan (React puede pintar dos veces)', () => {
    const r = {};
    const a = planPara(r, { forma: 'columnas' });
    const b = planPara(r, { forma: 'columnas' });
    expect(b).toBe(a);
    expect(planPara({}, { forma: 'columnas' }).coreo).not.toBe(a.coreo);
  });

  it('solo pide el hueco del emblema cuando la pantalla lo tiene', () => {
    for (let i = 0; i < 10; i++) {
      const sin = elegir({ forma: 'seccion', tema: 'citas' });
      expect(sin.emblema).toBe(false);
    }
  });

  it('el remate de destellos va solo sobre algo resaltado', () => {
    for (let i = 0; i < 12; i++) {
      const p = elegir({ forma: 'columnas', protagonista: false });
      expect(p.remate).toBe(false);
    }
  });
});

describe('respaldo si falta el ancla', () => {
  const nada = { dato: false, verticales: false, horizontales: false };
  it('sin cifra en pantalla, los dígitos se vuelven partículas', () => {
    expect(coreoEfectivo('digitos', nada)).toBe('particulas');
    expect(coreoEfectivo('monedas', nada)).toBe('particulas');
  });
  it('columnas y barras se cambian entre sí o a una de acompañamiento', () => {
    expect(coreoEfectivo('columnas', { ...nada, horizontales: true })).toBe('barras');
    expect(coreoEfectivo('barras', { ...nada, verticales: true })).toBe('columnas');
    expect(coreoEfectivo('barras', nada)).toBe('vidrio');
  });
});
