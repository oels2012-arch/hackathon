// T-111 · ¿El plan trae la lista de espera automática? (PRODUCT.md "Cómo gana dinero": Pro, Negocio y Prueba Pro sí; Gratis no.)
import { describe, expect, it } from 'vitest';
import { tieneListaAutomatica } from '../../src/llenahuecos/plan';

describe('tieneListaAutomatica', () => {
  it.each(['pro', 'pro_recepcionista', 'negocio', 'prueba', 'prueba_pro'])('%s → sí', (plan) => {
    expect(tieneListaAutomatica(plan)).toBe(true);
  });

  it.each([['gratis'], [''], [null], [undefined], [42]])('%j → no (Gratis o ilegible)', (plan) => {
    expect(tieneListaAutomatica(plan)).toBe(false);
  });
});
