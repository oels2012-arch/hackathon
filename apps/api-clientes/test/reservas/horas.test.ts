import { describe, it, expect } from 'vitest';
import { horasLibres } from '../../src/reservas/horas';

const ZONA = 'America/Mexico_City'; // UTC-6 todo el año
// 2030-03-04 es lunes (dia_semana 1)
const FECHA = '2030-03-04';
const ANTES = new Date('2030-03-01T12:00:00Z');
const utc = (s: string) => new Date(s);
const base = {
  horarios: [{ persona_id: 'tono', dia_semana: 1, abre: '10:00', cierra: '12:00' }],
  personas: ['tono'],
  duracionMin: 30,
  ocupados: [] as { persona_id: string; inicio: Date; fin: Date }[],
  fecha: FECHA,
  ahora: ANTES,
  zona: ZONA,
};
const horas = (r: { inicio: Date }[]) => r.map((s) => s.inicio.toISOString());

describe('horasLibres', () => {
  it('caso básico: pasos de 15 min, último inicio deja caber el servicio', () => {
    const r = horasLibres(base);
    expect(horas(r)).toEqual([
      '2030-03-04T16:00:00.000Z',
      '2030-03-04T16:15:00.000Z',
      '2030-03-04T16:30:00.000Z',
      '2030-03-04T16:45:00.000Z',
      '2030-03-04T17:00:00.000Z',
      '2030-03-04T17:15:00.000Z',
      '2030-03-04T17:30:00.000Z',
    ]);
    expect(r[0]!.personas).toEqual(['tono']);
  });

  it('servicio que no cabe antes del cierre no se ofrece', () => {
    const r = horasLibres({ ...base, duracionMin: 90 });
    expect(horas(r)).toEqual(['2030-03-04T16:00:00.000Z', '2030-03-04T16:15:00.000Z', '2030-03-04T16:30:00.000Z']);
    expect(horasLibres({ ...base, duracionMin: 121 })).toEqual([]);
  });

  it('cita ocupada bloquea lo que se encima; [inicio, fin) permite pegadas', () => {
    const ocupados = [{ persona_id: 'tono', inicio: utc('2030-03-04T16:30:00Z'), fin: utc('2030-03-04T17:00:00Z') }];
    const r = horas(horasLibres({ ...base, ocupados }));
    expect(r).toEqual([
      '2030-03-04T16:00:00.000Z', // termina 16:30 justo cuando empieza la cita
      '2030-03-04T17:00:00.000Z', // empieza justo cuando termina
      '2030-03-04T17:15:00.000Z',
      '2030-03-04T17:30:00.000Z',
    ]);
  });

  it('hora mínima: nada antes de ahora + 30 min', () => {
    const ahora = utc('2030-03-04T16:10:00Z');
    const r = horas(horasLibres({ ...base, ahora }));
    expect(r[0]).toBe('2030-03-04T16:45:00.000Z'); // 16:40 es el límite, siguiente paso 16:45
    const justo = horas(horasLibres({ ...base, ahora: utc('2030-03-04T16:15:00Z') }));
    expect(justo[0]).toBe('2030-03-04T16:45:00.000Z'); // exactamente ahora+30 sí se ofrece
  });

  it('cualquiera: junta horas y lista personas libres en orden', () => {
    const horarios = [
      ...base.horarios,
      { persona_id: 'beto', dia_semana: 1, abre: '11:00', cierra: '12:00' },
    ];
    const ocupados = [{ persona_id: 'tono', inicio: utc('2030-03-04T17:00:00Z'), fin: utc('2030-03-04T17:30:00Z') }];
    const r = horasLibres({ ...base, horarios, personas: ['tono', 'beto'], ocupados, persona: 'cualquiera' });
    const m = new Map(r.map((s) => [s.inicio.toISOString(), s.personas]));
    expect(m.get('2030-03-04T16:00:00.000Z')).toEqual(['tono']); // beto aún no abre
    expect(m.get('2030-03-04T17:00:00.000Z')).toEqual(['beto']); // tono ocupado
    expect(m.get('2030-03-04T17:30:00.000Z')).toEqual(['tono', 'beto']); // ambos libres, tono primero
    expect(m.get('2030-03-04T17:15:00.000Z')).toEqual(['beto']);
    const libres2 = horasLibres({ ...base, horarios, personas: ['tono', 'beto'], persona: 'cualquiera' });
    expect(libres2.find((s) => s.inicio.toISOString() === '2030-03-04T17:00:00.000Z')!.personas).toEqual(['tono', 'beto']);
    expect(horas(r)).toEqual([...horas(r)].sort());
  });

  it('persona específica: solo esa', () => {
    const horarios = [...base.horarios, { persona_id: 'beto', dia_semana: 1, abre: '10:00', cierra: '12:00' }];
    const r = horasLibres({ ...base, horarios, personas: ['tono', 'beto'], persona: 'beto' });
    expect(r.every((s) => s.personas.length === 1 && s.personas[0] === 'beto')).toBe(true);
    expect(r.length).toBe(7);
  });

  it('persona que no hace el servicio (o no está activa) no aparece', () => {
    const horarios = [...base.horarios, { persona_id: 'beto', dia_semana: 1, abre: '10:00', cierra: '12:00' }];
    expect(horasLibres({ ...base, horarios, personas: ['tono'], persona: 'beto' })).toEqual([]);
    const r = horasLibres({ ...base, horarios, personas: ['tono'], persona: 'cualquiera' });
    expect(r.every((s) => !s.personas.includes('beto'))).toBe(true);
  });

  it('dos bloques el mismo día (comida)', () => {
    const horarios = [
      { persona_id: 'tono', dia_semana: 1, abre: '10:00', cierra: '11:00' },
      { persona_id: 'tono', dia_semana: 1, abre: '14:00', cierra: '15:00' },
    ];
    const r = horas(horasLibres({ ...base, horarios }));
    expect(r).toEqual([
      '2030-03-04T16:00:00.000Z', '2030-03-04T16:15:00.000Z', '2030-03-04T16:30:00.000Z',
      '2030-03-04T20:00:00.000Z', '2030-03-04T20:15:00.000Z', '2030-03-04T20:30:00.000Z',
    ]);
  });

  it('día sin horario (otro día de la semana) → vacío', () => {
    expect(horasLibres({ ...base, fecha: '2030-03-05' })).toEqual([]);
  });

  it('día pasado → vacío', () => {
    expect(horasLibres({ ...base, ahora: utc('2030-03-05T15:00:00Z') })).toEqual([]);
  });

  it('zona horaria: 10:00–20:00 CDMX cruza medianoche UTC', () => {
    const horarios = [{ persona_id: 'tono', dia_semana: 1, abre: '10:00', cierra: '20:00' }];
    const r = horasLibres({ ...base, horarios, duracionMin: 60 });
    expect(r[0]!.inicio.toISOString()).toBe('2030-03-04T16:00:00.000Z');
    expect(r[r.length - 1]!.inicio.toISOString()).toBe('2030-03-05T01:00:00.000Z'); // 19:00 local
    expect(r.length).toBe(37);
  });

  it('ocupado cruzando medianoche UTC bloquea bien', () => {
    const horarios = [{ persona_id: 'tono', dia_semana: 1, abre: '10:00', cierra: '20:00' }];
    const ocupados = [{ persona_id: 'tono', inicio: utc('2030-03-05T00:00:00Z'), fin: utc('2030-03-05T01:00:00Z') }];
    const r = horas(horasLibres({ ...base, horarios, ocupados, duracionMin: 60 }));
    expect(r).not.toContain('2030-03-04T23:45:00.000Z');
    expect(r).not.toContain('2030-03-05T00:00:00.000Z');
    expect(r).toContain('2030-03-04T23:00:00.000Z');
    expect(r).toContain('2030-03-05T01:00:00.000Z');
  });
});
