// Plantillas por giro (adr/0006): palabras, servicios de ejemplo y textos. Puras, sin IA.
import { describe, it, expect } from 'vitest';
import { GIROS, VocabularioEsquema, ServicioEsquema } from '@deskathon/shared';
import { PLANTILLAS, aplicarPlantilla } from '../../src/alta/plantillas';
import { DatoServicio } from '../../src/alta/tipos';

describe('PLANTILLAS', () => {
  it('hay exactamente una plantilla por giro de herramientas.ts', () => {
    expect(Object.keys(PLANTILLAS).sort()).toEqual([...GIROS].sort());
  });
  describe.each(GIROS)('%s', (giro) => {
    const p = PLANTILLAS[giro];
    it('vocabulario válido contra el contrato', () => {
      expect(VocabularioEsquema.safeParse(p.vocabulario).success).toBe(true);
    });
    it('3 a 5 servicios, válidos para el alta y para el contrato de shared', () => {
      expect(p.servicios.length).toBeGreaterThanOrEqual(3);
      expect(p.servicios.length).toBeLessThanOrEqual(5);
      for (const s of p.servicios) {
        expect(DatoServicio.safeParse(s).success, s.nombre).toBe(true);
        const completo = {
          id: '00000000-0000-4000-8000-000000000001', negocio_id: '00000000-0000-4000-8000-000000000002',
          nombre: s.nombre, duracion_min: s.duracion_min, precio_centavos: s.precio_centavos, moneda: 'MXN', activo: true,
        };
        expect(ServicioEsquema.safeParse(completo).success, s.nombre).toBe(true);
      }
    });
    it('nombres sin repetir, duración y precio razonables en MXN', () => {
      const nombres = p.servicios.map((s) => s.nombre.toLowerCase());
      expect(new Set(nombres).size).toBe(nombres.length);
      for (const s of p.servicios) {
        expect(s.duracion_min).toBeGreaterThanOrEqual(15);
        expect(s.duracion_min).toBeLessThanOrEqual(240);
        expect(s.precio_centavos).toBeGreaterThanOrEqual(10_000); // desde $100
        expect(s.precio_centavos).toBeLessThanOrEqual(500_000); // hasta $5,000
        expect(s.precio_centavos % 5000).toBe(0); // múltiplos de $50: precios "redondos"
      }
    });
    it('textos de ejemplo no vacíos y marcados como ejemplo', () => {
      for (const t of Object.values(p.textos)) expect(t.startsWith('Ej. ')).toBe(true);
    });
  });
  it('la palabra de cada giro se ve en su vocabulario', () => {
    expect(PLANTILLAS.barberia.vocabulario.persona).toBe('barbero');
    expect(PLANTILLAS.dentista.vocabulario.cliente).toBe('paciente');
    expect(PLANTILLAS.spa.vocabulario.lugares).toBe('cabinas');
    expect(PLANTILLAS.unas.vocabulario.cliente).toBe('clienta');
  });
});

describe('aplicarPlantilla', () => {
  it('devuelve vocabulario y servicios como PROPUESTOS (nada confirmado), origen sistema', () => {
    const r = aplicarPlantilla('barberia');
    expect(r.giro).toBe('barberia');
    const tipos = r.propuestas.map((x) => x.tipo);
    expect(tipos.filter((t) => t === 'vocabulario')).toHaveLength(1);
    expect(tipos.filter((t) => t === 'servicio')).toHaveLength(PLANTILLAS.barberia.servicios.length);
    expect(tipos.filter((t) => (t as string) === 'negocio')).toHaveLength(0); // el nombre lo dice el dueño
    for (const x of r.propuestas) {
      expect(x.estado).toBe('propuesto');
      expect(x.origen).toBe('sistema');
      expect(x.reemplaza_id).toBeNull();
    }
    expect(r.textos).toEqual(PLANTILLAS.barberia.textos);
  });
  it('el vocabulario propuesto es el de la plantilla', () => {
    const v = aplicarPlantilla('consultorio').propuestas.find((x) => x.tipo === 'vocabulario')!;
    expect(v.datos).toEqual(PLANTILLAS.consultorio.vocabulario);
  });
  it('otro: palabras generales, sin giro propuesto', () => {
    const r = aplicarPlantilla('otro');
    expect(r.propuestas.find((x) => x.tipo === 'vocabulario')!.datos.cliente).toBe('cliente');
    expect(r.propuestas.some((x) => (x.tipo as string) === 'negocio')).toBe(false);
  });
  it('no comparte referencias: cambiar el resultado no daña la plantilla', () => {
    const r = aplicarPlantilla('spa');
    (r.propuestas[0]!.datos as Record<string, unknown>).cliente = 'ZZZ';
    expect(aplicarPlantilla('spa').propuestas.find((x) => x.tipo === 'vocabulario')!.datos.cliente).not.toBe('ZZZ');
  });
  it('giro desconocido: error claro en español', () => {
    expect(() => aplicarPlantilla('panaderia' as never)).toThrow(/giro/i);
  });
});
