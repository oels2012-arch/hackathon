// T-020 P1 · "Siguiente día con lugar".
import { describe, expect, it } from 'vitest';
import { siguienteDiaConLugar } from '../src/datos/siguienteDia';

const DIAS = ['2099-01-05', '2099-01-06', '2099-01-07', '2099-01-08', '2099-01-09'];

describe('siguiente día con lugar', () => {
  it('salta los días cerrados y los llenos; para en el primero con horas', async () => {
    const pedidos: string[] = [];
    const f = await siguienteDiaConLugar(DIAS, '2099-01-05', (d) => d !== '2099-01-06',
      async (d) => { pedidos.push(d); return d === '2099-01-08'; });
    expect(f).toBe('2099-01-08');
    expect(pedidos).toEqual(['2099-01-07', '2099-01-08']);
  });
  it('null si no hay ninguno; un día que falla se salta', async () => {
    expect(await siguienteDiaConLugar(DIAS, '2099-01-05', () => true, async () => false)).toBeNull();
    expect(await siguienteDiaConLugar(DIAS, '2099-01-05', () => true,
      async (d) => { if (d === '2099-01-06') throw new Error('sin red'); return d === '2099-01-07'; })).toBe('2099-01-07');
  });
});
