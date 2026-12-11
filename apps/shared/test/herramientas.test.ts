import { describe, it, expect } from 'vitest';
import { HERRAMIENTAS_PANEL, HERRAMIENTAS_ALTA, jsonSchemaDe } from '../src/herramientas';

describe('herramientas del asistente', () => {
  it('cada modo exporta JSON Schema neutral al proveedor', () => {
    for (const modo of ['panel', 'alta'] as const) {
      const lista = jsonSchemaDe(modo);
      expect(lista.length).toBeGreaterThan(0);
      for (const h of lista) {
        expect(h.nombre).toMatch(/^[a-z_]+$/);
        expect((h.parametros as { type?: string }).type).toBe('object');
      }
    }
  });

  it('mostrar_vista acepta una vista válida y rechaza una inventada', () => {
    const p = HERRAMIENTAS_PANEL.mostrar_vista.parametros;
    expect(p.safeParse({ vista: 'agenda', periodo: 'hoy' }).success).toBe(true);
    expect(p.safeParse({ vista: 'chismes' }).success).toBe(false);
  });

  it('aplicar_plantilla sirve para cualquier giro con plantilla, no solo barbería', () => {
    const p = HERRAMIENTAS_ALTA.aplicar_plantilla.parametros;
    for (const giro of ['spa', 'unas', 'consultorio', 'otro']) expect(p.safeParse({ giro }).success).toBe(true);
  });
});
