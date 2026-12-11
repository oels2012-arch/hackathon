// guardar_dato: valida y normaliza `valor` por cada `campo` del enum de herramientas.ts. Puro, sin IA.
import { describe, it, expect } from 'vitest';
import { HERRAMIENTAS_ALTA } from '@deskathon/shared';
import { validarGuardarDato, CAMPOS_GUARDAR_DATO } from '../../src/alta/guardar-dato';
import { PLANTILLAS } from '../../src/alta/plantillas';

const ok = (campo: string, valor: unknown) => {
  const r = validarGuardarDato(campo, valor);
  if (!r.ok) throw new Error(r.error);
  return r.valor;
};
const error = (campo: string, valor: unknown) => {
  const r = validarGuardarDato(campo, valor);
  if (r.ok) throw new Error('se esperaba error');
  return r.error;
};

describe('cobertura del enum', () => {
  it('maneja exactamente los campos de guardar_dato', () => {
    const enumDelContrato = HERRAMIENTAS_ALTA.guardar_dato.parametros.shape.campo.options;
    expect([...CAMPOS_GUARDAR_DATO].sort()).toEqual([...enumDelContrato].sort());
  });
  it('campo desconocido: error claro', () => {
    expect(error('color_favorito', {})).toMatch(/campo.*color_favorito/i);
  });
  it('valor que no es objeto: error claro', () => {
    for (const v of [null, undefined, 'Toño', 5, ['a']]) expect(error('persona', v)).toMatch(/objeto|valor/i);
  });
});

describe('nombre', () => {
  it('recorta y junta espacios', () => expect(ok('nombre', { nombre: '  El   Güero  Barbería ' })).toEqual({ nombre: 'El Güero Barbería' }));
  it('vacío o faltante', () => {
    expect(error('nombre', { nombre: '   ' })).toMatch(/nombre.*vacío/i);
    expect(error('nombre', {})).toMatch(/nombre/i);
  });
  it('demasiado largo', () => expect(error('nombre', { nombre: 'x'.repeat(121) })).toMatch(/120/));
  it('tipo equivocado', () => expect(error('nombre', { nombre: 7 })).toMatch(/texto/i));
});

describe('zona_horaria', () => {
  it('acepta una IANA real', () => expect(ok('zona_horaria', { zona_horaria: 'America/Tijuana' })).toEqual({ zona_horaria: 'America/Tijuana' }));
  it('rechaza formato inválido y zona inexistente', () => {
    expect(error('zona_horaria', { zona_horaria: 'Guadalajara' })).toMatch(/zona horaria/i);
    expect(error('zona_horaria', { zona_horaria: 'America/Narnia' })).toMatch(/zona horaria/i);
    expect(error('zona_horaria', {})).toMatch(/zona horaria/i);
  });
});

describe('persona y lugar', () => {
  it('persona: nombre normalizado', () => expect(ok('persona', { nombre: ' Toño ' })).toEqual({ nombre: 'Toño' }));
  it('lugar: nombre normalizado', () => expect(ok('lugar', { nombre: 'Silla  1' })).toEqual({ nombre: 'Silla 1' }));
  it('sin nombre: error con la palabra del campo', () => {
    expect(error('persona', {})).toMatch(/persona.*nombre|nombre/i);
    expect(error('lugar', { nombre: '' })).toMatch(/lugar|nombre/i);
  });
  it('ignora campos de más', () => expect(ok('persona', { nombre: 'Memo', rol: 'jefe' })).toEqual({ nombre: 'Memo' }));
});

describe('servicio', () => {
  it('completo', () => {
    expect(ok('servicio', { nombre: 'Corte', precio_centavos: 15000, duracion_min: 45 })).toEqual({ nombre: 'Corte', precio_centavos: 15000, duracion_min: 45 });
  });
  it('solo nombre es obligatorio (precio y duración se piden después)', () => expect(ok('servicio', { nombre: 'Barba' })).toEqual({ nombre: 'Barba' }));
  it('personas recortadas', () => expect(ok('servicio', { nombre: 'Corte', personas: [' Toño '] })).toEqual({ nombre: 'Corte', personas: ['Toño'] }));
  it('precio en pesos por error: explica que va en centavos', () => {
    expect(error('servicio', { nombre: 'Corte', precio: 150 })).toMatch(/precio_centavos.*15000|centavos/i);
  });
  it('precio fraccionario o negativo', () => {
    expect(error('servicio', { nombre: 'Corte', precio_centavos: 150.5 })).toMatch(/centavos enteros/i);
    expect(error('servicio', { nombre: 'Corte', precio_centavos: -1 })).toMatch(/negativo/i);
  });
  it('duración fuera de rango o no múltiplo de 5', () => {
    expect(error('servicio', { nombre: 'Corte', duracion_min: 10 })).toMatch(/15 minutos/);
    expect(error('servicio', { nombre: 'Corte', duracion_min: 500 })).toMatch(/480/);
    expect(error('servicio', { nombre: 'Corte', duracion_min: 47 })).toMatch(/múltiplos de 5/);
  });
  it('el error nombra el campo', () => expect(error('servicio', { nombre: 'Corte', duracion_min: 10 })).toMatch(/duración/i));
  it('sin nombre', () => expect(error('servicio', { precio_centavos: 100 })).toMatch(/nombre/i));
});

describe('horario', () => {
  it('válido: días ordenados y sin repetir', () => {
    expect(ok('horario', { persona: 'Toño', dias: [3, 1, 1, 2], abre: '10:00', cierra: '20:00' }))
      .toEqual({ persona: 'Toño', dias: [1, 2, 3], abre: '10:00', cierra: '20:00' });
  });
  it('persona null o ausente = todos igual', () => {
    expect(ok('horario', { dias: [1], abre: '09:00', cierra: '18:00' })).toEqual({ persona: null, dias: [1], abre: '09:00', cierra: '18:00' });
    expect(ok('horario', { persona: null, dias: [1], abre: '09:00', cierra: '18:00' }).persona).toBeNull();
  });
  it('completa horas de un dígito ("9:00" → "09:00") y acepta HH:MM:SS recortado', () => {
    expect(ok('horario', { dias: [0], abre: '9:00', cierra: '18:00:00' })).toMatchObject({ abre: '09:00', cierra: '18:00' });
  });
  it('cierre antes de apertura', () => expect(error('horario', { dias: [1], abre: '20:00', cierra: '10:00' })).toMatch(/cierre.*después/i));
  it('hora inválida', () => expect(error('horario', { dias: [1], abre: '25:00', cierra: '26:00' })).toMatch(/HH:MM/));
  it('día fuera de rango, sin días o no lista', () => {
    expect(error('horario', { dias: [7], abre: '10:00', cierra: '12:00' })).toMatch(/0 \(domingo\) a 6/);
    expect(error('horario', { dias: [], abre: '10:00', cierra: '12:00' })).toMatch(/al menos un día/i);
    expect(error('horario', { dias: 'lunes', abre: '10:00', cierra: '12:00' })).toMatch(/lista/i);
  });
});

describe('vocabulario', () => {
  it('acepta el de una plantilla', () => expect(ok('vocabulario', PLANTILLAS.dentista.vocabulario)).toEqual(PLANTILLAS.dentista.vocabulario));
  it('recorta palabras', () => {
    expect(ok('vocabulario', { ...PLANTILLAS.spa.vocabulario, cliente: ' cliente ' }).cliente).toBe('cliente');
  });
  it('falta una palabra: dice cuál', () => {
    const { lugares: _quitada, ...incompleto } = PLANTILLAS.spa.vocabulario;
    expect(error('vocabulario', incompleto)).toMatch(/lugares/i);
  });
  it('palabra vacía', () => expect(error('vocabulario', { ...PLANTILLAS.spa.vocabulario, persona: ' ' })).toMatch(/persona/i));
});

describe('errores', () => {
  it('siempre en español y sin jerga de zod', () => {
    const malos: [string, unknown][] = [
      ['nombre', { nombre: 5 }], ['persona', {}], ['servicio', { nombre: 1 }], ['horario', {}], ['vocabulario', {}], ['zona_horaria', {}],
    ];
    for (const [campo, valor] of malos) {
      const e = error(campo, valor);
      expect(e, campo).not.toMatch(/invalid input|expected|received|undefined|required/i);
    }
  });
});
