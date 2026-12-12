// Tope de voz del día (429 de /oir): aviso corto y amable en vez de "no te escuché".
import { describe, expect, it } from 'vitest';
import { avisoTopeVoz } from '../src/voz/useVozGratis';

describe('avisoTopeVoz', () => {
  it('429 con el error del Worker → aviso amable', () => {
    expect(avisoTopeVoz(429, { error: 'Llegaste al límite de voz de hoy', motivo: 'tope_negocio' }))
      .toBe('Llegaste al límite de voz de hoy. Escríbeme y sigo contigo.');
  });
  it('429 sin cuerpo legible → el mismo aviso', () => {
    expect(avisoTopeVoz(429, null)).toBe('Llegaste al límite de voz de hoy. Escríbeme y sigo contigo.');
  });
  it('otros códigos no son tope', () => {
    expect(avisoTopeVoz(401, { error: 'x' })).toBeNull();
    expect(avisoTopeVoz(503, null)).toBeNull();
  });
});
