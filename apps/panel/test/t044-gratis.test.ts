/**
 * T-044 · /gratis sigue coherente con los datos nuevos: ayer, "este mes" (cifra del mes, no de la semana),
 * precio de un servicio y el cliente más fiel. entender → escena → respuesta en voz.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { responder } from '../src/voz/respuestas';
import { contextoDemo, planearTodo } from '../src/app/acciones';
import { _reiniciarBase, base, type DatosRanking } from '../src/escenas/datos';
import { ventas, ventasDeUnDia } from '../src/datos/consultas';
import { sumarDias, inicioDelDia } from '../src/datos/ejemplo';

// Sábado 12 dic 2026, 1:00 pm.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 12, 13, 0, 0));
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => { _reiniciarBase(); base(); });

const pesos = (c: number) => new Intl.NumberFormat('es-MX').format(Math.round(c / 100));
const correr = (t: string) => {
  const e = entender(t, contextoDemo('hoy'));
  const p = planearTodo(e, { plan: 'gratis' })[0]!;
  return { e, p, texto: responder(p.intencion, p.hechos, contextoDemo().vocabulario).texto };
};

describe('/gratis con los datos nuevos', () => {
  it('"¿Cuánto vendí ayer?" dice lo de ayer', () => {
    const { d, ahora } = base();
    const { texto } = correr('¿Cuánto vendí ayer?');
    expect(texto).toBe(`¡Va! Ayer vendiste ${pesos(ventasDeUnDia(d, sumarDias(inicioDelDia(ahora), -1), ahora).total)} pesos.`);
  });
  it('"¿Cuánto vendí este mes?" dice la cifra del MES y la gráfica es del mes', () => {
    const { d, ahora } = base();
    const { p, texto } = correr('¿Cuánto vendí este mes?');
    const mes = ventas(d, 'mes', ahora).total;
    expect(mes).toBeGreaterThan(ventas(d, 'semana', ahora).total);
    expect(texto).toMatch(new RegExp(`^¡Va! Este mes llevas ${pesos(mes)} pesos\\.`));
    expect((p.datos as DatosRanking).puntos.reduce((s, x) => s + x.valor, 0)).toBe(mes);
  });
  it('"¿Cuánto cuesta un corte?" dice el precio', () => {
    expect(correr('¿Cuánto cuesta un corte?').texto).toBe('¡Va! Corte cuesta 150 pesos.');
  });
  it('"¿Quién es mi cliente más fiel?" → clientes frecuentes', () => {
    const { p, texto } = correr('¿Quién es mi cliente más fiel?');
    expect(p.escena).toBe('clientes.frecuentes');
    expect(texto).toMatch(/^¡Va! Quien más viene es .+ con \d+ visitas\.$/);
  });
});
