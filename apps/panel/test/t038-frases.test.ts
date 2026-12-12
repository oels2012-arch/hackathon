/**
 * T-038 · De punta a punta: las 4 frases de la demo cambian la pantalla y contestan (escrito en /gratis, en voz en /pro).
 * Aquí se prueba la parte que decide: entender → escena → respuesta. Y el texto del aviso de la lista de espera.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { responder } from '../src/voz/respuestas';
import { contextoDemo, esDePaga, planearTodo, propuestaPara } from '../src/app/acciones';
import { _reiniciarBase, base, type DatosVentasFoco } from '../src/escenas/datos';
import { fraseVentasDia } from '../src/escenas/Secciones';
import { textoAviso } from '../src/aviso/Aviso';
import { esPedidoDeLectura, pedirLectura } from '../src/asistente/useAsistente';

// Miércoles 9 dic 2026, 3:00 pm.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => { _reiniciarBase(); base(); });

const correr = (t: string, plan: 'gratis' | 'pro' = 'gratis') => {
  const e = entender(t, contextoDemo('hoy'));
  const pasos = planearTodo(e, { plan });
  const p = pasos[0]!;
  return { e, p, texto: responder(p.intencion, p.hechos, contextoDemo().vocabulario).texto };
};

describe('las 4 frases de la demo', () => {
  it('"las ventas de ayer": entiende AYER, abre las ventas del día y contesta con lo de ayer', () => {
    const { e, p, texto } = correr('las ventas de ayer');
    expect(e.ok).toBe(true);
    expect(e.intenciones[0]!.datos.periodo).toBe('ayer');
    expect(e.intenciones[0]!.datos.dia?.fecha).toBe('2026-12-08');
    expect(p.escena).toBe('ventas.dia');
    expect(texto).toMatch(/^¡Va! Ayer vendiste [\d,]+ pesos\.$/);
    expect(esDePaga(e.normal)).toBe(false);
    // La escena enfoca AYER (no la semana): la cifra dicha es la de la columna en foco.
    const d = p.datos as DatosVentasFoco;
    expect(d.dicho).toBe('ayer');
    const enFoco = d.puntos[d.foco]!.valor / 100;
    expect(p.hechos.vendido).toBe(enFoco);
    expect(fraseVentasDia(d)).toMatch(/^Ayer vendiste \$[\d,]+\.$/);
  });

  it('variantes de ayer también se entienden', () => {
    for (const t of ['¿cuánto vendí ayer?', 'ventas de ayer', '¿Cómo me fue ayer en ventas?']) {
      const { e, p } = correr(t);
      expect(e.ok, t).toBe(true);
      expect(p.escena, t).toBe('ventas.dia');
      expect(e.intenciones[0]!.datos.periodo, t).toBe('ayer');
    }
  });

  it('"¿cómo está mi semana?": calendario de la semana y el día más lleno', () => {
    const { e, p, texto } = correr('¿cómo está mi semana?');
    expect(e.ok).toBe(true);
    expect(p.escena).toBe('citas.semana');
    expect(texto).toMatch(/^¡Va! Esta semana tienes \d+ citas\. El día más lleno es [\wáéíóú]+ con \d+ citas\.$/);
  });

  it('"cancela la de Juan": cancela, pinta el mapa del local con el lugar libre y ofrece el lugar a la lista de espera', () => {
    const { e, p, texto } = correr('cancela la de Juan');
    expect(e.ok).toBe(true);
    expect(p.escena).toBe('hoy.lugares');
    expect(p.cambio?.despues).toBe('Cancelada');
    expect(texto).toMatch(/^¡Listo! Cancelé la cita de Juan/);
    expect(texto).not.toMatch(/hueco/i);
    expect(p.liberado).toBeDefined();
    expect(propuestaPara(p.liberado!)).not.toBeNull();
  });

  it('"¿quién está libre ahorita?": mapa del local con los lugares libres', () => {
    const { e, p, texto } = correr('¿quién está libre ahorita?');
    expect(e.ok).toBe(true);
    expect(p.escena).toBe('hoy.lugares');
    expect(texto).toMatch(/^¡Va! Ahorita hay \d+ \w+ libres?\./);
  });

  it('en Pro las 4 frases son del catálogo: el panel arma la escena al instante y el asistente solo la dice en voz', () => {
    for (const t of ['las ventas de ayer', '¿cómo está mi semana?', 'cancela la de Juan', '¿quién está libre ahorita?']) {
      const e = entender(t, contextoDemo('hoy'));
      expect(e.ok && !esDePaga(e.normal), t).toBe(true);
    }
  });
});

describe('aviso de la lista de espera (corto y sin "huecos")', () => {
  it('dice quién quedó libre, quién espera y pregunta "¿Se lo doy?"', () => {
    const o = { id: 'x', cliente: 'Luis Gómez', persona: 'Toño', inicio: new Date(2026, 11, 10, 16, 0).toISOString() } as Parameters<typeof textoAviso>[0];
    expect(textoAviso(o)).toBe('Toño quedó libre mañana a las 4 pm. Luis está en lista de espera. ¿Se lo doy?');
  });
  it('con minutos: "a las 3:20 pm"', () => {
    const o = { id: 'y', cliente: 'Ana', persona: 'Beto Ruiz', inicio: new Date(2026, 11, 9, 15, 20).toISOString() } as Parameters<typeof textoAviso>[0];
    expect(textoAviso(o)).toBe('Beto quedó libre hoy a las 3:20 pm. Ana está en lista de espera. ¿Se lo doy?');
  });
});

describe('Pro: lo que el panel le pide al asistente leer no se confunde con lo que dice el dueño', () => {
  it('pedirLectura se reconoce y lleva la frase', () => {
    const m = pedirLectura('¡Va! Ayer vendiste 3,200 pesos.');
    expect(esPedidoDeLectura(m)).toBe(true);
    expect(m).toContain('¡Va! Ayer vendiste 3,200 pesos.');
    expect(esPedidoDeLectura('las ventas de ayer')).toBe(false);
  });
});
