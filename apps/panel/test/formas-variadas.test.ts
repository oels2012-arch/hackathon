/**
 * Pendiente 6 (12 dic) · Más variedad en cómo se muestran los datos.
 * - Cada tipo de dato cae en una forma válida que le queda bien (medidor solo para proporciones, línea solo para el
 *   tiempo, línea del día solo para citas con hora, calor solo para "¿qué día / cuándo vendo más?").
 * - La elección es determinista por pregunta y dos respuestas seguidas del mismo tipo NO repiten forma.
 * - Las formas nuevas exponen el marcado que usa el orbe (data-orbe-dato / es-explica).
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { crearDatos } from '../src/datos/ejemplo';
import { preguntar } from '../src/orbe/catalogo';
import { elegirForma, formaDe, formasPosibles, FORMAS, huella, type Forma } from '../src/vistas/formas/elegir';
import { mapaDeCalor } from '../src/vistas/formas/mapaCalor';
import { minutosDe, LineaDelDia } from '../src/vistas/formas/LineaDelDia';
import { Medidor, Medidores } from '../src/vistas/formas/Medidor';
import { AntesAhora } from '../src/vistas/formas/AntesAhora';
import { Ranking } from '../src/vistas/formas/Ranking';
import { Linea } from '../src/vistas/formas/Linea';

const AHORA = new Date(2026, 11, 12, 13, 0);
const d = crearDatos('el-guero-barberia', AHORA);
const r = (p: string) => preguntar(p, d, AHORA);

const PREGUNTAS = [
  '¿Cuál es mi margen neto este mes?', '¿Cuántas citas me cancelaron?', '¿Cuánto cuesta un corte?', '¿Cuánto llevo hoy?',
  '¿Cuánto vendí ayer?', '¿Cuánto vendí cada día este mes?', '¿Cuánto vendí esta semana?', '¿Cuánto vendí este mes?',
  '¿Cuánto vendí por servicio esta semana?', '¿Cómo va el negocio en el último mes?', '¿Quién vendió más esta semana?',
  '¿Quiénes son mis clientes más fieles?', '¿Qué citas tengo hoy?', '¿Quién está en lista de espera?', '¿Cuál es mi ticket promedio?',
  '¿Qué día vendo más?', '¿Qué es lo más vendido?', '¿Qué tan llena va la agenda?', '¿Cuánto me queda este mes?',
  '¿Cuáles son mis gastos?', 'Resumen del negocio', '¿Cuánto vendí el mes pasado?',
];

describe('cada tipo de dato → una forma válida que le queda bien', () => {
  it('toda pregunta cae en una forma que existe y que está entre las posibles de su dato', () => {
    for (const p of PREGUNTAS) {
      const resp = r(p);
      const posibles = formasPosibles(resp, d);
      const f = elegirForma(resp, d, p);
      expect(FORMAS).toContain(f);
      expect(posibles).toContain(f);
      // La forma base (T-052) siempre sigue siendo una opción, salvo cuando una nueva la sustituye por ser más fiel.
      expect(posibles.length).toBeGreaterThanOrEqual(1);
    }
  });
  it('proporción (margen, %) → medidor; dinero sin proporción → nunca medidor', () => {
    expect(formasPosibles(r('¿Cuál es mi margen neto este mes?'), d)[0]).toBe('medidor');
    expect(formasPosibles(r('¿Qué tan llena va la agenda?'), d)).toContain('medidor');
    for (const p of ['¿Cuánto vendí esta semana?', '¿Cuánto vendí ayer?', '¿Quién vendió más esta semana?', '¿Cuánto cuesta un corte?']) {
      expect(formasPosibles(r(p), d)).not.toContain('medidor');
    }
  });
  it('tiempo → columnas o línea; meses → línea; nombres → nunca línea', () => {
    expect(formasPosibles(r('¿Cuánto vendí ayer?'), d)).toEqual(['columnas', 'linea']);
    expect(formasPosibles(r('¿Cuánto vendí cada día este mes?'), d)).toEqual(['area', 'linea']);
    expect(formasPosibles(r('¿Cómo va el negocio en el último mes?'), d)).toContain('linea');
    expect(formasPosibles(r('¿Quién vendió más esta semana?'), d)).not.toContain('linea');
  });
  it('ranking de personas / servicios / gastos → barras o nombres grandes; cuentas que se restan → solo barras', () => {
    expect(formasPosibles(r('¿Quién vendió más esta semana?'), d)).toEqual(['barras', 'ranking']);
    expect(formasPosibles(r('¿Cuáles son mis gastos?'), d)).toContain('ranking');
    expect(formasPosibles(r('¿Cuánto me queda este mes?'), d)).toEqual(['barras']);
  });
  it('cifra con su antes → par de barras o antes → ahora; sin antes → cifra sola', () => {
    expect(formasPosibles(r('¿Cuánto vendí esta semana?'), d)).toEqual(['cifra-par', 'antes-ahora']);
    expect(formasPosibles(r('¿Cuántas citas me cancelaron?'), d)).toEqual(['cifra', 'antes-ahora']);
    expect(formasPosibles(r('¿Cuánto cuesta un corte?'), d)).toEqual(['cifra']);
  });
  it('citas de hoy (con hora) → línea de tiempo del día; otras listas → tabla; resumen → ficha', () => {
    expect(formasPosibles(r('¿Qué citas tengo hoy?'), d)).toEqual(['linea-dia', 'tabla']);
    expect(formasPosibles(r('¿Quiénes son mis clientes más fieles?'), d)).toEqual(['tabla']);
    expect(formasPosibles(r('Resumen del negocio'), d)).toEqual(['ficha']);
  });
  it('"¿qué día vendo más?" → mapa de calor día × hora', () => {
    expect(formasPosibles(r('¿Qué día vendo más?'), d)[0]).toBe('calor');
  });
  it('la forma base de T-052 no cambió', () => {
    expect(formaDe(r('¿Cuánto vendí ayer?'), d)).toBe('columnas');
    expect(formaDe(r('¿Cuánto vendí esta semana?'), d)).toBe('cifra-par');
  });
});

describe('rotación determinista: dos preguntas seguidas del mismo tipo → formas distintas', () => {
  it('la misma pregunta da siempre la misma forma', () => {
    for (const p of PREGUNTAS) expect(elegirForma(r(p), d, p)).toBe(elegirForma(r(p), d, p));
    expect(huella('¿Cuánto vendí?')).toBe(huella('cuanto vendi'));
  });
  it('pares del mismo tipo, uno tras otro, nunca repiten', () => {
    const pares: [string, string][] = [
      ['¿Cuánto vendí esta semana?', '¿Cuánto vendí este mes?'],
      ['¿Cuánto vendí este mes?', '¿Cuál es mi ticket promedio?'],
      ['¿Cuánto vendí ayer?', '¿Cuánto vendí cada día este mes?'],
      ['¿Quién vendió más esta semana?', '¿Cuáles son mis gastos?'],
      ['¿Qué es lo más vendido?', '¿Quién vendió más esta semana?'],
      ['¿Cuál es mi margen neto este mes?', '¿Cuál es mi margen neto este mes, otra vez?'],
      ['¿Qué citas tengo hoy?', '¿Cuántas citas tengo hoy?'],
    ];
    for (const [a, b] of pares) {
      const fa = elegirForma(r(a), d, a);
      const fb = elegirForma(r(b), d, b, fa);
      expect(fb, `${a} → ${b}`).not.toBe(fa);
    }
  });
  it('en una ronda de 8 preguntas de ventas salen al menos 5 formas distintas', () => {
    const ronda = ['¿Cuánto vendí esta semana?', '¿Cuánto vendí ayer?', '¿Quién vendió más esta semana?', '¿Cuál es mi margen neto este mes?',
      '¿Qué día vendo más?', '¿Cuánto vendí por servicio esta semana?', '¿Cómo va el negocio en el último mes?', '¿Cuánto vendí cada día este mes?'];
    let antes: Forma | undefined;
    const vistas = ronda.map((p) => (antes = elegirForma(r(p), d, p, antes)));
    expect(new Set(vistas).size).toBeGreaterThanOrEqual(5);
  });
});

describe('datos de las formas nuevas', () => {
  it('mapa de calor: un renglón por día que abre, una columna por hora, y su máximo está en la rejilla', () => {
    const m = mapaDeCalor(d, AHORA);
    expect(m.dias.length).toBe(d.dias.length);
    expect(m.valores.every((f) => f.length === m.horas.length)).toBe(true);
    expect(m.max.valor).toBeGreaterThan(0);
    const f = m.dias.indexOf(m.max.dia), k = m.horas.indexOf(m.max.hora);
    expect(m.valores[f]![k]).toBe(m.max.valor);
    expect(Math.max(...m.valores.flat())).toBe(m.max.valor);
  });
  it('horas de la línea del día', () => {
    expect(minutosDe('12:40 pm')).toBe(12 * 60 + 40);
    expect(minutosDe('9:05 am')).toBe(9 * 60 + 5);
    expect(minutosDe('12:10 am')).toBe(10);
    expect(Number.isNaN(minutosDe('Mañana'))).toBe(true);
  });
});

describe('las formas nuevas exponen el marcado del orbe', () => {
  it('medidor y antes → ahora marcan su número principal (data-orbe-dato)', () => {
    expect(renderToStaticMarkup(createElement(Medidor, { valor: 42, titulo: 'Margen' }))).toContain('data-orbe-dato');
    expect(renderToStaticMarkup(createElement(AntesAhora, { actual: 200, anterior: 100, etiqueta: 'vs. la semana pasada', unidad: 'numero', titulo: 'x' }))).toContain('data-orbe-dato');
  });
  it('lo que se está explicando lleva es-explica (ranking, línea, medidores, línea del día)', () => {
    const puntos = [{ etiqueta: 'Beto', valor: 3 }, { etiqueta: 'Toño', valor: 5 }, { etiqueta: 'Memo', valor: 1 }];
    expect(renderToStaticMarkup(createElement(Ranking, { puntos, unidad: 'numero', titulo: 'x', foco: 'Toño' }))).toMatch(/ranking__fila[^"]*es-explica/);
    expect(renderToStaticMarkup(createElement(Linea, { puntos: [{ etiqueta: 'lun', valor: 1 }, { etiqueta: 'mar', valor: 2 }], unidad: 'numero', titulo: 'x', foco: 'lun' }))).toContain('es-explica');
    expect(renderToStaticMarkup(createElement(Medidores, { puntos: [{ etiqueta: 'Toño (%)', valor: 47 }, { etiqueta: 'Beto (%)', valor: 30 }], titulo: 'x', foco: 'Beto (%)' }))).toMatch(/medidor__item[^"]*es-explica/);
    expect(renderToStaticMarkup(createElement(LineaDelDia, { encabezados: ['Hora', 'Cliente'], filas: [['1:00 pm', 'Juan'], ['2:00 pm', 'Ana']], titulo: 'x', foco: '2:00 pm' }))).toMatch(/linea-dia__cita[^"]*es-explica/);
  });
});
