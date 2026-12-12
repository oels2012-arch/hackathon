/** T-051 · La ola del orbe sigue la voz: la voz normal ya se ve, el silencio no tiembla, un grito llega al tope. */
import { describe, expect, it } from 'vitest';
import { nivelVoz } from '../src/orbe/OrbeParticulas';

describe('nivel de voz para el orbe', () => {
  it('silencio y ruido de fondo = quieto', () => {
    expect(nivelVoz(0)).toBe(0);
    expect(nivelVoz(0.005)).toBe(0);
    expect(nivelVoz(Number.NaN)).toBe(0);
  });
  it('voz normal (≈0.1 del medidor) ya mueve la ola a media altura', () => {
    expect(nivelVoz(0.1)).toBeGreaterThan(0.45);
    expect(nivelVoz(0.1)).toBeLessThan(0.8);
  });
  it('proporcional: más fuerte = más alto, y nunca pasa de 1', () => {
    expect(nivelVoz(0.05)).toBeLessThan(nivelVoz(0.1));
    expect(nivelVoz(0.1)).toBeLessThan(nivelVoz(0.25));
    expect(nivelVoz(1)).toBe(1);
  });
});
