// T-060 tarea 2: firma HMAC-SHA256 sobre marca.cuerpo (R5–R7).
import { describe, it, expect } from 'vitest';
import { firmar, verificar, marcaVigente } from '../src/firma';
import { VENTANA_MS } from '../src/avisos';

const SECRETO = 'secreto-de-prueba-aviso-solo-tests-0123456789';
const MARCA = '1796000000000';
const CUERPO = '{"evento_id":"x"}';

describe('firma', () => {
  it('es HMAC-SHA256 en hex de marca.cuerpo (vector conocido)', async () => {
    const { createHmac } = await import('node:crypto');
    const esperado = createHmac('sha256', SECRETO).update(`${MARCA}.${CUERPO}`).digest('hex');
    expect(await firmar(SECRETO, MARCA, CUERPO)).toBe(esperado);
  });
  it('firma buena verifica', async () => {
    expect(await verificar(SECRETO, MARCA, CUERPO, await firmar(SECRETO, MARCA, CUERPO))).toBe(true);
  });
  it('firma mala, cuerpo alterado, marca alterada o secreto distinto no verifican', async () => {
    const f = await firmar(SECRETO, MARCA, CUERPO);
    expect(await verificar(SECRETO, MARCA, CUERPO, f.replace(/.$/, f.endsWith('0') ? '1' : '0'))).toBe(false);
    expect(await verificar(SECRETO, MARCA, CUERPO + ' ', f)).toBe(false);
    expect(await verificar(SECRETO, '1796000000001', CUERPO, f)).toBe(false);
    expect(await verificar(SECRETO + 'x', MARCA, CUERPO, f)).toBe(false);
  });
  it('basura (vacío, no-hex, largo distinto) devuelve false sin lanzar', async () => {
    for (const malo of ['', 'zz', 'abc', 'g'.repeat(64), 'a'.repeat(63), 'a'.repeat(65)]) {
      expect(await verificar(SECRETO, MARCA, CUERPO, malo)).toBe(false);
    }
  });
});

describe('ventana de la marca (R7)', () => {
  const ahora = new Date('2026-12-11T18:00:00Z');
  const marca = (ms: number) => String(ahora.getTime() + ms);
  it('dentro de ±5 min vale; fuera no (viejo y futuro)', () => {
    expect(VENTANA_MS).toBe(5 * 60 * 1000);
    expect(marcaVigente(marca(0), ahora)).toBe(true);
    expect(marcaVigente(marca(-VENTANA_MS), ahora)).toBe(true);
    expect(marcaVigente(marca(VENTANA_MS), ahora)).toBe(true);
    expect(marcaVigente(marca(-VENTANA_MS - 1), ahora)).toBe(false);
    expect(marcaVigente(marca(VENTANA_MS + 1), ahora)).toBe(false);
  });
  it('marca que no es número entero de milisegundos no vale', () => {
    for (const m of ['', 'abc', '1.5', '-1', '1e12', ' 1796000000000']) expect(marcaVigente(m, ahora)).toBe(false);
  });
});
