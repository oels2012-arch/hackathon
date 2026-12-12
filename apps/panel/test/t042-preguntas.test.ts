/**
 * T-042 · Cada pregunta de la demo contesta LO QUE SE PREGUNTÓ (pregunta X → respuesta X, nunca Y).
 * entender → escena → respuesta en voz → frase de la escena.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { responder } from '../src/voz/respuestas';
import { contextoDemo, planearTodo } from '../src/app/acciones';
import { _reiniciarBase, base, type DatosPerdidos } from '../src/escenas/datos';
import { fraseDe } from '../src/escenas';

// Miércoles 9 dic 2026, 3:00 pm.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => { _reiniciarBase(); base(); });

const correr = (t: string) => {
  const e = entender(t, contextoDemo('hoy'));
  const p = planearTodo(e, { plan: 'pro' })[0]!;
  const vocab = contextoDemo().vocabulario;
  return { e, p, texto: responder(p.intencion, p.hechos, vocab).texto, frase: fraseDe(p.escena, p.datos) };
};

describe('las 4 preguntas de la demo Pro', () => {
  it('"¿Cuánto vendí ayer?" → ventas de AYER', () => {
    const { p, texto } = correr('¿Cuánto vendí ayer?');
    expect(p.escena).toBe('ventas.dia');
    expect(p.intencion.datos.periodo).toBe('ayer');
    expect(texto).toMatch(/^¡Va! Ayer vendiste [\d,]+ pesos\.$/);
  });

  it('"¿Cómo va la semana?" → la semana', () => {
    const { p, texto } = correr('¿Cómo va la semana?');
    expect(p.escena).toBe('citas.semana');
    expect(texto).toMatch(/semana/i);
  });

  it('"¿Quién está en lista de espera?" → la lista de espera', () => {
    const { p, texto } = correr('¿Quién está en lista de espera?');
    expect(p.escena).toBe('citas.espera');
    expect(texto).toMatch(/lista/i);
  });

  it('"¿Qué clientes no han regresado?" → los que no vienen, NUNCA "el más fiel"', () => {
    const { p, texto, frase } = correr('¿Qué clientes no han regresado?');
    expect(p.escena).toBe('clientes.frecuentes');
    expect(p.intencion.datos.perdidos).toBe(true);
    const d = p.datos as DatosPerdidos;
    expect(d.perdidos).toBe(true);
    expect(d.total).toBeGreaterThan(0);
    expect(texto).toMatch(new RegExp(`Hay ${d.total} \\S+ que no vienen desde hace un mes`));
    expect(texto).not.toMatch(/fiel|más viene/i);
    expect(frase).toMatch(/sin venir/);
    expect(frase).not.toMatch(/fiel/);
  });

  it('variantes de "no han regresado" también contestan los que no vienen', () => {
    for (const t of ['¿Quiénes no han vuelto?', '¿Qué clientes dejaron de venir?', '¿Quién no ha venido?', 'hace mucho que no vienen']) {
      const { p, texto } = correr(t);
      expect(p.escena, t).toBe('clientes.frecuentes');
      expect(p.intencion.datos.perdidos, t).toBe(true);
      expect(texto, t).toMatch(/no vienen/);
    }
  });

  it('"¿Quién viene más seguido?" sigue contestando el más fiel', () => {
    const { p, texto } = correr('¿Quién viene más seguido?');
    expect(p.escena).toBe('clientes.frecuentes');
    expect(p.intencion.datos.perdidos).toBeUndefined();
    expect(texto).toMatch(/Quien más viene es/);
  });
});
