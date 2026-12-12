/**
 * Pendiente 6, 2.ª parte · En el panel real las preguntas CONCRETAS muestran la forma que mejor les queda
 * (no la escena de la sección); lo demás (navegación, órdenes, preguntas sin forma pedida) sigue igual.
 */
import { describe, expect, it } from 'vitest';
import { crearDatos } from '../src/datos/ejemplo';
import { respuestaConcreta } from '../src/vistas/formas/concreta';
import { elegirForma } from '../src/vistas/formas/elegir';

const AHORA = new Date(2026, 11, 12, 13, 0);
const d = crearDatos(undefined, AHORA);

const SEIS: [string, string][] = [
  ['¿Cuál es mi margen?', 'medidor'],
  ['¿Quién vendió más esta semana?', 'ranking'],
  ['¿Qué citas hay hoy?', 'linea-dia'],
  ['¿Cuál es mi día más fuerte?', 'calor'],
  ['¿Cómo voy?', 'linea'],
  ['¿Vendí más que la semana pasada?', 'antes-ahora'],
];

describe('las 6 preguntas concretas → su forma', () => {
  it.each(SEIS)('%s → %s', (p, forma) => {
    const c = respuestaConcreta(p, d, AHORA);
    expect(c?.forma).toBe(forma);
    // Y la respuesta la pinta con esa forma aunque la anterior haya sido la misma.
    expect(elegirForma(c!.r, d, p, c!.forma as never)).toBe(forma);
  });
  it('variantes que también piden su forma', () => {
    const casos: [string, string][] = [
      ['¿Qué tan llena va la agenda?', 'medidor'], ['¿Qué es lo más vendido?', 'ranking'], ['¿Quién viene hoy?', 'linea-dia'],
      ['¿A qué hora vendo más?', 'calor'], ['¿Cuándo vendo más?', 'calor'], ['¿Cómo va el negocio?', 'linea'],
      ['¿Cuánto vendí hoy vs ayer?', 'antes-ahora'], ['¿Cómo voy contra el mes pasado?', 'antes-ahora'],
    ];
    for (const [p, f] of casos) expect(respuestaConcreta(p, d, AHORA)?.forma, p).toBe(f);
  });
});

describe('lo demás sigue igual (escenas, órdenes, navegación)', () => {
  it('preguntas sin forma pedida y nombres de sección no se desvían', () => {
    for (const p of ['¿Cuánto vendí esta semana?', 'Ventas', 'Abre citas', 'Por barbero', 'Agenda a Juan mañana a las 5', '¿Cómo vamos hoy?', '¿Por qué bajaron mis ventas?']) {
      expect(respuestaConcreta(p, d, AHORA), p).toBeNull();
    }
  });
});
