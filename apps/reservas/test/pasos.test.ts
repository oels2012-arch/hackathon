// T-022 · Lógica de pasos y saltos del flujo "estilo calendario" (sin red, sin React).
import { describe, expect, it } from 'vitest';
import type { Disponibilidad } from '@deskathon/shared';
import {
  anterior, celdasDelMes, CUALQUIERA, estadoDeDia, mesesDe, mesInicial, pasosDe, pendiente, personasLibres, preguntasDe,
  respuestasIniciales, servicioBase, serviciosQueCaben, trasContestar, type Respuestas,
} from '../src/datos/pasos';

const P = { beto: '20000000-0000-4000-8000-000000000001', tono: '20000000-0000-4000-8000-000000000002', memo: '20000000-0000-4000-8000-000000000003' };
const S = { corte: '40000000-0000-4000-8000-000000000001', barba: '40000000-0000-4000-8000-000000000002', combo: '40000000-0000-4000-8000-000000000003' };
const serv = (id: string, nombre: string, duracion_min: number) => ({ id, nombre, duracion_min, precio_centavos: 10000, moneda: 'MXN' });

const barberia = {
  servicios: [serv(S.barba, 'Barba', 20), serv(S.corte, 'Corte', 30), serv(S.combo, 'Corte + barba', 45)],
  personas: [{ id: P.beto, nombre: 'Beto' }, { id: P.memo, nombre: 'Memo' }, { id: P.tono, nombre: 'Toño' }],
  persona_servicio: [
    [P.beto, S.corte], [P.beto, S.barba], [P.beto, S.combo], [P.tono, S.corte], [P.tono, S.combo], [P.memo, S.corte], [P.memo, S.barba], [P.memo, S.combo],
  ].map(([persona_id, servicio_id]) => ({ persona_id: persona_id!, servicio_id: servicio_id! })),
};
const unSoloTodo = { servicios: [serv(S.corte, 'Corte', 30)], personas: [{ id: P.beto, nombre: 'Beto' }], persona_servicio: [{ persona_id: P.beto, servicio_id: S.corte }] };

const H = '2026-12-14T17:00:00.000Z';
const disp = (servicio: string, horas: { inicio: string; personas: string[] }[]): Disponibilidad =>
  ({ fecha: '2026-12-14', servicio_id: servicio, zona_horaria: 'America/Mexico_City', horas });
const lleno: Respuestas = { servicioId: S.corte, personaId: P.memo, nombre: 'Ana', telefono: '33 1234 5678' };

describe('preguntas y saltos (R3, R4)', () => {
  it('barbería: 4 preguntas, en orden, nunca más de 4', () => {
    expect(preguntasDe(barberia)).toEqual(['servicio', 'persona', 'nombre', 'whatsapp']);
    expect(pasosDe(barberia)).toEqual(['calendario', 'horas', 'servicio', 'persona', 'nombre', 'whatsapp', 'confirmar']);
  });
  it('un solo servicio y una sola persona: salta las dos preguntas', () => {
    expect(preguntasDe(unSoloTodo)).toEqual(['nombre', 'whatsapp']);
    const r = respuestasIniciales(unSoloTodo);
    expect(r.servicioId).toBe(S.corte);
    expect(r.personaId).toBe(CUALQUIERA);
  });
  it('un solo servicio pero varias personas: solo salta el servicio', () => {
    const n = { ...barberia, servicios: [serv(S.corte, 'Corte', 30)] };
    expect(preguntasDe(n)).toEqual(['persona', 'nombre', 'whatsapp']);
  });
  it('siempre se puede regresar un paso (menos en el primero)', () => {
    const pasos = pasosDe(barberia);
    expect(anterior(pasos, 'calendario')).toBeNull();
    expect(anterior(pasos, 'horas')).toBe('calendario');
    expect(anterior(pasos, 'nombre')).toBe('persona');
    expect(anterior(pasos, 'confirmar')).toBe('whatsapp');
    expect(anterior(pasosDe(unSoloTodo), 'nombre')).toBe('horas');
  });
});

describe('servicio base y lo que cabe a una hora', () => {
  it('el más común: el que más personas hacen; si empatan, el más corto', () => {
    expect(servicioBase(barberia)).toBe(S.corte); // Corte y Combo los hacen 3; Corte dura menos
  });
  it('solo ofrece los servicios que tienen esa hora libre', () => {
    const ds = { [S.corte]: disp(S.corte, [{ inicio: H, personas: [P.beto, P.memo] }]), [S.combo]: disp(S.combo, []), [S.barba]: undefined };
    expect(serviciosQueCaben(barberia, ds, '2026-12-14T11:00:00-06:00').map((s) => s.id)).toEqual([S.corte]);
  });
  it('personas libres a esa hora, en el orden del negocio', () => {
    expect(personasLibres(barberia, disp(S.corte, [{ inicio: H, personas: [P.memo, P.beto] }]), H).map((p) => p.nombre)).toEqual(['Beto', 'Memo']);
  });
});

describe('a dónde va después', () => {
  const q = preguntasDe(barberia);
  const ctx = { caben: [S.corte, S.combo], libres: [P.beto, P.memo] };
  it('primera vez: la primera pregunta', () => {
    expect(pendiente(q, respuestasIniciales(barberia), ctx)).toBe('servicio');
  });
  it('tras contestar: la siguiente', () => {
    const r = { ...respuestasIniciales(barberia), servicioId: S.corte };
    expect(trasContestar(q, 'servicio', r, ctx)).toBe('persona');
    expect(trasContestar(q, 'whatsapp', lleno, ctx)).toBe('confirmar');
  });
  it('R6: regresa por choque con todo contestado y aún válido → directo a confirmar', () => {
    expect(pendiente(q, lleno, ctx)).toBe('confirmar');
  });
  it('R6: si el servicio ya no cabe a la nueva hora, se vuelve a preguntar (sin borrar nombre ni WhatsApp)', () => {
    expect(pendiente(q, lleno, { caben: [S.combo], libres: [P.memo] })).toBe('servicio');
  });
  it('R6: si la persona elegida ya no está libre, se pregunta "con quién"; "quien esté libre" siempre vale', () => {
    expect(pendiente(q, lleno, { caben: [S.corte], libres: [P.beto] })).toBe('persona');
    expect(pendiente(q, { ...lleno, personaId: CUALQUIERA }, { caben: [S.corte], libres: [] })).toBe('confirmar');
  });
  it('WhatsApp de menos de 10 dígitos o nombre vacío no pasan', () => {
    expect(pendiente(q, { ...lleno, telefono: '12345' }, ctx)).toBe('whatsapp');
    expect(pendiente(q, { ...lleno, nombre: '   ' }, ctx)).toBe('nombre');
  });
});

describe('calendario (R1)', () => {
  it('diciembre 2026 empieza en martes: un hueco antes del 1 (semana de lunes)', () => {
    const c = celdasDelMes('2026-12');
    expect(c[0]).toBeNull();
    expect(c[1]).toBe('2026-12-01');
    expect(c.filter(Boolean)).toHaveLength(31);
  });
  it('la ventana puede tocar dos meses', () => {
    expect(mesesDe(['2026-12-30', '2026-12-31', '2027-01-01'])).toEqual(['2026-12', '2027-01']);
  });
  it('abre en el mes del primer día con lugar', () => {
    expect(mesInicial(['2026-12-31', '2027-01-01'], { '2026-12-31': 'lleno', '2027-01-01': 'libre' })).toBe('2027-01');
  });
  it('estado del día: con horas = libre; sin horas o cerrado = lleno; fuera de la ventana = fuera', () => {
    expect(estadoDeDia(true, disp(S.corte, [{ inicio: H, personas: [P.beto] }]), true)).toBe('libre');
    expect(estadoDeDia(true, disp(S.corte, []), true)).toBe('lleno');
    expect(estadoDeDia(true, undefined, false)).toBe('lleno');
    expect(estadoDeDia(true, undefined, true)).toBe('cargando');
    expect(estadoDeDia(true, 'error', true)).toBe('error');
    expect(estadoDeDia(false, undefined, true)).toBe('fuera');
  });
});
