// R22: tiempo límite, 2 reintentos con backoff + jitter y corte automático.
import { describe, expect, it } from 'vitest';
import { FalloApi } from '../src/base';
import { esperaBackoff, Interruptor, llamarIA, TiempoAgotado } from '../src/base/ia';

const sinEspera = { dormir: async () => {}, azar: () => 0.5 };

describe('llamarIA (R22)', () => {
  it('devuelve el resultado cuando la IA responde', async () => {
    const r = await llamarIA(async () => 'hola', { timeoutMs: 100, corte: new Interruptor(), ...sinEspera });
    expect(r).toBe('hola');
  });

  it('corta por tiempo límite y avisa al proveedor (AbortSignal)', async () => {
    let abortada = false;
    const lenta = (signal: AbortSignal) =>
      new Promise<string>((res) => {
        signal.addEventListener('abort', () => (abortada = true));
        setTimeout(() => res('tarde'), 500);
      });
    const error = await llamarIA(lenta, { timeoutMs: 20, reintentos: 0, corte: new Interruptor(), ...sinEspera }).catch((e) => e);
    expect(error).toBeInstanceOf(FalloApi);
    expect((error as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect((error as FalloApi).cause).toBeInstanceOf(TiempoAgotado);
    expect(abortada).toBe(true);
  });

  it('reintenta hasta 2 veces (3 intentos) y luego IA_NO_DISPONIBLE', async () => {
    let intentos = 0;
    const esperas: number[] = [];
    const error = await llamarIA(
      async () => {
        intentos++;
        throw new Error('500 del proveedor');
      },
      { timeoutMs: 50, corte: new Interruptor({ umbral: 10 }), dormir: async (ms) => void esperas.push(ms), azar: () => 1 },
    ).catch((e) => e);
    expect(intentos).toBe(3);
    expect((error as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(esperas).toEqual([200, 400]); // exponencial (azar=1 → tope de cada ventana)
  });

  it('se recupera si un reintento sale bien', async () => {
    let intentos = 0;
    const r = await llamarIA(
      async () => {
        if (++intentos < 3) throw new Error('falla pasajera');
        return 'ok';
      },
      { timeoutMs: 50, corte: new Interruptor(), ...sinEspera },
    );
    expect(r).toBe('ok');
    expect(intentos).toBe(3);
  });

  it('los errores no reintentables NO abren el corte', async () => {
    const corte = new Interruptor({ umbral: 1 });
    for (let i = 0; i < 3; i++) {
      await llamarIA(async () => { throw new Error('400'); }, { timeoutMs: 50, corte, reintentable: () => false, ...sinEspera }).catch(() => {});
    }
    expect(corte.estado).toBe('cerrado');
  });

  it('no reintenta errores marcados como no reintentables', async () => {
    let intentos = 0;
    await llamarIA(
      async () => {
        intentos++;
        throw new Error('400');
      },
      { timeoutMs: 50, corte: new Interruptor(), reintentable: () => false, ...sinEspera },
    ).catch(() => {});
    expect(intentos).toBe(1);
  });

  it('backoff con azar: siempre entre 0 y la ventana, con tope', () => {
    expect(esperaBackoff(0, 200, 2000, () => 0)).toBe(0);
    expect(esperaBackoff(2, 200, 2000, () => 0.999)).toBeLessThan(800);
    expect(esperaBackoff(10, 200, 2000, () => 0.999)).toBeLessThan(2000);
  });
});

describe('corte automático (circuit breaker)', () => {
  it('se abre tras N fallos seguidos y ya no llama a la IA', async () => {
    let ahora = 0;
    const corte = new Interruptor({ umbral: 3, esperaMs: 1000, ahora: () => ahora });
    let llamadas = 0;
    const falla = async () => {
      llamadas++;
      throw new Error('caída');
    };
    await llamarIA(falla, { timeoutMs: 50, corte, ...sinEspera }).catch(() => {});
    expect(llamadas).toBe(3);
    expect(corte.estado).toBe('abierto');

    const error = await llamarIA(async () => 'no debería', { timeoutMs: 50, corte, ...sinEspera }).catch((e) => e);
    expect((error as FalloApi).codigo).toBe('IA_NO_DISPONIBLE');
    expect(llamadas).toBe(3);
  });

  it('pasa a medio abierto tras la espera y se cierra si la prueba sale bien', async () => {
    let ahora = 0;
    const corte = new Interruptor({ umbral: 1, esperaMs: 1000, ahora: () => ahora });
    corte.permitir();
    corte.fallo();
    expect(corte.estado).toBe('abierto');
    ahora = 999;
    expect(corte.estado).toBe('abierto');
    ahora = 1000;
    expect(corte.estado).toBe('medio_abierto');
    const r = await llamarIA(async () => 'volvió', { timeoutMs: 50, corte, ...sinEspera });
    expect(r).toBe('volvió');
    expect(corte.estado).toBe('cerrado');
  });

  it('en medio abierto solo deja pasar UNA prueba; si falla vuelve a abrir', async () => {
    let ahora = 0;
    const corte = new Interruptor({ umbral: 1, esperaMs: 1000, ahora: () => ahora });
    corte.permitir();
    corte.fallo();
    ahora = 1500;
    expect(corte.permitir()).toBe(true);
    expect(corte.permitir()).toBe(false);
    corte.fallo();
    expect(corte.estado).toBe('abierto');
    ahora = 2400;
    expect(corte.estado).toBe('abierto');
    ahora = 2500;
    expect(corte.estado).toBe('medio_abierto');
  });
});
