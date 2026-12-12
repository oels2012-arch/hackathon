/** T-053: el onboarding por voz no avanza con ruido y pide confirmar lo entendido. */
import { describe, expect, it } from 'vitest';
import { esRepetir, esRuido, esSi } from '../src/pendientes/preguntas';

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
