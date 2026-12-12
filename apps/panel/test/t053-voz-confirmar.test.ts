/** T-053: el onboarding por voz no avanza con ruido y pide confirmar lo entendido. */
import { describe, expect, it } from 'vitest';
import { DIAS, esRepetir, esRuido, esSi, opcionesOidas, preguntasAlta } from '../src/pendientes/preguntas';
import { contestarVarias, cuantos, leer, VACIO } from '../src/pendientes/estado';
import { textoPermitido } from '../src/pendientes/frases';
import { palabras } from '../src/palabras';

describe('varias opciones a la vez', () => {
  const pago = ['Efectivo', 'Tarjeta', 'Transferencia'];
  it('entiende varias en una frase, en el orden de la lista', () => {
    expect(opcionesOidas('lunes, miércoles y viernes', DIAS)).toEqual(['Lunes', 'Miércoles', 'Viernes']);
    expect(opcionesOidas('tarjeta y efectivo', pago)).toEqual(['Efectivo', 'Tarjeta']);
  });
  it('rangos y "todos"', () => {
    expect(opcionesOidas('de lunes a sábado', DIAS)).toEqual(DIAS.slice(0, 6));
    expect(opcionesOidas('del martes al viernes', DIAS)).toEqual(['Martes', 'Miércoles', 'Jueves', 'Viernes']);
    expect(opcionesOidas('toda la semana', DIAS)).toEqual(DIAS);
    expect(opcionesOidas('con gallinas', pago)).toEqual([]);
  });
  it('se guarda como lista y como texto; lo guardado antes (sin listas) se sigue leyendo', () => {
    const e = contestarVarias(VACIO, 'dias', ['Lunes', 'Martes', 'Lunes']);
    expect(e.multiples?.dias).toEqual(['Lunes', 'Martes']);
    expect(e.respuestas.dias).toBe('Lunes, Martes');
    expect(contestarVarias(VACIO, 'dias', [])).toBe(VACIO);
    const viejo = leer(JSON.stringify({ version: 1, visto: true, modo: 'texto', respuestas: { horario: 'de 9 a 7' }, saltadas: [], archivos: {} }));
    expect(viejo.respuestas.horario).toBe('de 9 a 7');
    expect(viejo.multiples).toBeUndefined();
    expect(leer(JSON.stringify(e)).multiples?.dias).toEqual(['Lunes', 'Martes']);
    const P = preguntasAlta(palabras());
    expect(cuantos(e, P).total).toBe(P.length - 1);
  });
  it('las frases nuevas (cortas) las deja decir /decir', () => {
    for (const p of preguntasAlta(palabras())) expect(textoPermitido(p.dice ?? p.texto), p.id).toBe(true);
  });
});

describe('ruido de Whisper', () => {
  it('vacío, una letra, puntos y frases fantasma son ruido', () => {
    for (const t of ['', ' ', '.', '...', 'a', '¡Gracias!', 'Gracias por ver', 'Subtítulos realizados por la comunidad de Amara.org', '¡Suscríbete!', 'Mmm', 'Música']) {
      expect(esRuido(t), t).toBe(true);
    }
  });
  it('respuestas cortas de verdad no son ruido', () => {
    for (const t of ['Sí', 'Juan', 'De 10 a 8', 'Barbería Don Beto', '30']) expect(esRuido(t), t).toBe(false);
  });
});

describe('confirmar lo entendido', () => {
  it('sí / así / correcto confirman', () => {
    for (const t of ['Sí', 'sí, así', 'Así es', 'correcto', 'Ok', 'Está bien']) expect(esSi(t), t).toBe(true);
    expect(esSi('Simón Pérez')).toBe(false);
  });
  it('no / repetir / otra vez piden volver a oír', () => {
    for (const t of ['No', 'no, repite', 'Repetir', 'otra vez', 'Está mal']) expect(esRepetir(t), t).toBe(true);
    expect(esRepetir('Noé')).toBe(false);
  });
});
