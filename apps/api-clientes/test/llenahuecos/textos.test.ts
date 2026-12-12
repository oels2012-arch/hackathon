import { describe, it, expect } from 'vitest';
import { redactarTextos, horaCorta, type DatosTextos } from '../../src/llenahuecos/textos';

const datos: DatosTextos = {
  nombre: 'Luis', servicio: 'Corte', negocio: 'El Güero Barbería', persona: 'Toño',
  inicio: new Date('2030-03-04T22:00:00Z'), zona: 'America/Mexico_City',
};

describe('horaCorta', () => {
  it('formatos', () => {
    const z = 'America/Mexico_City';
    expect(horaCorta(new Date('2030-03-04T22:00:00Z'), z)).toBe('4 pm');
    expect(horaCorta(new Date('2030-03-04T22:30:00Z'), z)).toBe('4:30 pm');
    expect(horaCorta(new Date('2030-03-04T16:00:00Z'), z)).toBe('10 am');
    expect(horaCorta(new Date('2030-03-04T18:00:00Z'), z)).toBe('12 pm');
    expect(horaCorta(new Date('2030-03-04T06:00:00Z'), z)).toBe('12 am');
  });
});

describe('redactarTextos (plantilla fija, sin IA)', () => {
  it('aviso al dueño y mensaje al cliente', () => {
    const t = redactarTextos(datos);
    expect(t.texto_dueno).toBe('Luis puede a las 4 pm, ¿le aviso?');
    expect(t.texto_cliente).toContain('Luis');
    expect(t.texto_cliente).toContain('4 pm');
    expect(t.texto_cliente).toContain('El Güero Barbería');
    expect(t.texto_cliente).toContain('Corte');
  });
  it('es síncrona y determinista', () => {
    expect(redactarTextos(datos)).toEqual(redactarTextos(datos));
    expect(redactarTextos(datos)).not.toBeInstanceOf(Promise);
  });
  it('respeta la zona horaria del negocio', () => {
    expect(redactarTextos({ ...datos, zona: 'America/Tijuana' }).texto_dueno).toBe('Luis puede a las 2 pm, ¿le aviso?');
  });
});
