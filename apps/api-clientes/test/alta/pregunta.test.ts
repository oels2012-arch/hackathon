// siguientePregunta: lo que responde la herramienta siguiente_pregunta. Regla fija, sin IA.
import { describe, it, expect } from 'vitest';
import { GIROS } from '@deskathon/shared';
import { siguientePregunta, type AvanceParaPregunta } from '../../src/alta/pregunta';
import { VOCABULARIO_GENERICO, vocabularioPorGiro } from '../../src/alta/vocabulario';
import type { DatoAlta, TipoDato } from '../../src/alta/tipos';

let n = 0;
const dato = (tipo: TipoDato, datos: Record<string, unknown>, estado: DatoAlta['estado'] = 'confirmado', confianza: number | null = null): DatoAlta =>
  ({ id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, tipo, datos, estado, origen: 'formulario', confianza, archivo_id: null, reemplaza_id: null });
const avance = (paso: AvanceParaPregunta['paso'], datos: DatoAlta[], vocabulario = VOCABULARIO_GENERICO): AvanceParaPregunta => ({ paso, datos, vocabulario });

describe('siguientePregunta', () => {
  it('negocio vacío: pregunta el nombre', () => {
    const p = siguientePregunta(avance('negocio', []))!;
    expect(p.campo).toBe('nombre');
    expect(p.pregunta).toMatch(/cómo se llama/i);
    expect(p.opciones).toBeUndefined();
  });
  it('sin giro: pregunta a qué se dedica y ofrece los giros como opciones', () => {
    const p = siguientePregunta(avance('negocio', [dato('negocio', { nombre: 'X', giro: '' })]))!;
    expect(p.campo).toBe('giro');
    expect(p.opciones).toEqual([...GIROS]);
  });
  it('negocio completo: null (el paso está completo)', () => {
    expect(siguientePregunta(avance('negocio', [dato('negocio', { nombre: 'X', giro: 'spa' })]))).toBeNull();
  });
  it('equipo: usa la palabra del negocio', () => {
    const barberia = vocabularioPorGiro('barbería');
    const p = siguientePregunta(avance('equipo', [], barberia))!;
    expect(p.campo).toBe('personas');
    expect(p.pregunta).toMatch(/barberos/);
    expect(p.pregunta).toMatch(/clientes/);
    const dent = siguientePregunta(avance('equipo', [], vocabularioPorGiro('dentista')))!;
    expect(dent.pregunta).toMatch(/doctores/);
    expect(dent.pregunta).toMatch(/pacientes/);
  });
  it('servicios vacío: pide nombre, precio y duración con la palabra del negocio', () => {
    const p = siguientePregunta(avance('servicios', [], vocabularioPorGiro('spa')))!;
    expect(p.campo).toBe('servicios');
    expect(p.pregunta).toMatch(/tratamientos/);
  });
  it('servicio sin duración: pregunta por ese servicio y da opciones', () => {
    const corte = dato('servicio', { nombre: 'Corte', precio_centavos: 15000 });
    const p = siguientePregunta(avance('servicios', [dato('persona', { nombre: 'Toño' }), corte]))!;
    expect(p.campo).toBe('duracion_min');
    expect(p.pregunta).toContain('Corte');
    expect(p.opciones).toEqual(['15 min', '30 min', '45 min', '60 min', '90 min', '120 min']);
  });
  it('servicio sin precio', () => {
    const p = siguientePregunta(avance('servicios', [dato('servicio', { nombre: 'Tinte', duracion_min: 60 })]))!;
    expect(p.campo).toBe('precio_centavos');
    expect(p.pregunta).toContain('Tinte');
    expect(p.pregunta).toMatch(/cuesta/i);
  });
  it('servicio sin quién lo hace: opciones = personas confirmadas + todos', () => {
    const datos = [dato('persona', { nombre: 'Toño' }), dato('persona', { nombre: 'Memo' }), dato('servicio', { nombre: 'Corte', precio_centavos: 15000, duracion_min: 45 })];
    const p = siguientePregunta(avance('servicios', datos, vocabularioPorGiro('barbería')))!;
    expect(p.campo).toBe('personas');
    expect(p.pregunta).toContain('Corte');
    expect(p.opciones).toEqual(['Toño', 'Memo', 'Todos']);
  });
  it('horario de una persona: la nombra', () => {
    const memo = dato('persona', { nombre: 'Memo' });
    const p = siguientePregunta(avance('horarios', [dato('persona', { nombre: 'Toño' }), memo, dato('horario', { persona: 'Toño', dias: [1], abre: '10:00', cierra: '20:00' })]))!;
    expect(p.campo).toBe('horario');
    expect(p.pregunta).toContain('Memo');
  });
  it('un propuesto por confirmar va primero y se describe', () => {
    const propuesto = dato('servicio', { nombre: 'Corte', precio_centavos: 15000 }, 'propuesto', 0.9);
    const p = siguientePregunta(avance('servicios', [propuesto]))!;
    expect(p.campo).toBe('servicio');
    expect(p.pregunta).toContain('Corte');
    expect(p.pregunta).toContain('$150');
    expect(p.opciones).toEqual(['Sí', 'No']);
  });
  it('confirmar vocabulario en revisión: lista las palabras', () => {
    const p = siguientePregunta(avance('revision', [dato('vocabulario', vocabularioPorGiro('dentista'), 'propuesto')]))!;
    expect(p.campo).toBe('vocabulario');
    expect(p.pregunta).toMatch(/paciente/);
    expect(p.opciones).toEqual(['Sí', 'No']);
  });
  it('confirmar persona, horario y cliente tienen texto propio', () => {
    expect(siguientePregunta(avance('equipo', [dato('persona', { nombre: 'Toño' }, 'propuesto')]))!.pregunta).toContain('Toño');
    expect(siguientePregunta(avance('horarios', [dato('horario', { persona: null, dias: [1, 2], abre: '10:00', cierra: '20:00' }, 'propuesto')]))!.pregunta).toMatch(/lunes y martes.*10:00.*20:00/i);
    expect(siguientePregunta(avance('clientes', [dato('cliente', { nombre: 'Ana', telefono: '3312345678' }, 'propuesto')]))!.pregunta).toContain('Ana');
  });
  it('clientes y publicado sin pendientes: null', () => {
    expect(siguientePregunta(avance('clientes', []))).toBeNull();
    expect(siguientePregunta(avance('publicado', []))).toBeNull();
  });
  it('es determinista: mismo avance, misma pregunta', () => {
    const a = avance('equipo', []);
    expect(siguientePregunta(a)).toEqual(siguientePregunta(a));
  });
});
