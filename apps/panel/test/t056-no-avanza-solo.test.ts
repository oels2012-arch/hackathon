/**
 * T-056 v2 · El onboarding con IA no avanza solo, no inventa ni adelanta respuestas y no repite (Eddy 12 dic).
 * Las herramientas solo guardan lo que el dueño dijo de verdad (Oido); el saludo no se repite al volver.
 */
import { describe, expect, it, vi } from 'vitest';
import { TiendaPendientes } from '../src/pendientes/estado';
import { faltan, herramientasAlta, Oido, promptAlta, queSigue, quiereParar, saludoAlta, vieneDeLoDicho } from '../src/pendientes/altaIA';
import { preguntasAlta } from '../src/pendientes/preguntas';
import { palabras } from '../src/palabras';

const v = palabras();
const P = preguntasAlta(v);
const preparar = () => {
  const t = new TiendaPendientes('t056v2', null);
  const m = { pedirArchivo: vi.fn(), terminar: vi.fn(), alGuardar: vi.fn() };
  const o = new Oido();
  const dejadas = new Set<string>();
  return { t, m, o, dejadas, h: herramientasAlta(t, P, m, dejadas, o) };
};

describe('no avanza sin una respuesta real', () => {
  it('sin que el dueño haya dicho nada, no guarda ni avanza', async () => {
    const { t, h, m } = preparar();
    const r = await h.guardar_respuesta({ id: 'dias', valores: ['Lunes', 'Martes'] });
    expect(t.estado.respuestas).toEqual({});
    expect(m.alGuardar).not.toHaveBeenCalled();
    expect(r).toContain('todavía no lo ha dicho');
    expect(faltan(t, P)[0]!.id).toBe('dias');
  });

  it('con su respuesta, guarda; y no se adelanta a la siguiente que no dijo', async () => {
    const { t, h, o } = preparar();
    o.oir('de lunes a viernes');
    expect(await h.guardar_respuesta({ id: 'dias', valores: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'] })).toContain('Sigue: horario');
    // La IA "se imagina" el horario: no se guarda.
    expect(await h.guardar_respuesta({ id: 'horario', valor: 'de 9 a 6' })).toContain('todavía no lo ha dicho');
    expect(t.estado.respuestas.horario).toBeUndefined();
    o.oir('abro a las 10 y cierro a las 8');
    await h.guardar_respuesta({ id: 'horario', valor: 'de 10 a 8' });
    expect(t.estado.respuestas.horario).toBe('de 10 a 8');
  });

  it('si en una respuesta dice dos cosas, se guardan las dos (solo lo que sí dijo)', async () => {
    const { t, h, o } = preparar();
    o.oir('lunes a sábado de 10 a 8');
    await h.guardar_respuesta({ id: 'dias', valor: 'lunes a sábado' });
    await h.guardar_respuesta({ id: 'horario', valor: '10 a 8' });
    expect(t.estado.multiples?.dias).toHaveLength(6);
    expect(t.estado.respuestas.horario).toBe('10 a 8');
    expect(await h.guardar_respuesta({ id: 'equipo', valor: 'Ana y Luis' })).toContain('todavía no');
  });

  it('opción traducida por la IA: solo la pregunta en turno', async () => {
    const { t, h, o } = preparar();
    for (const id of ['dias', 'horario', 'equipo', 'cobro']) t.cambiar((e) => ({ ...e, respuestas: { ...e.respuestas, [id]: 'x' } }));
    t.cambiar((e) => ({ ...e, archivos: { precios: [{ nombre: 'p.pdf', bytes: 1 }] } }));
    o.oir('le hablo por teléfono');
    await h.guardar_respuesta({ id: 'faltas', valor: 'Le marco' });
    expect(t.estado.respuestas.faltas).toBe('Le marco');
  });

  it('no re-guarda lo ya guardado: le dice que no lo repita', async () => {
    const { h, o, m } = preparar();
    o.oir('de 10 a 8');
    await h.guardar_respuesta({ id: 'horario', valor: 'de 10 a 8' });
    expect(await h.guardar_respuesta({ id: 'horario', valor: 'de 10 a 8' })).toContain('no lo repitas');
    expect(m.alGuardar).toHaveBeenCalledTimes(1);
  });

  it('para_despues solo si el dueño lo pidió', async () => {
    const { t, h, o } = preparar();
    o.oir('lunes');
    expect(await h.para_despues({ id: 'horario' })).toContain('todavía no');
    expect(t.estado.saltadas).toEqual([]);
    o.oir('eso luego');
    await h.para_despues({ id: 'horario' });
    expect(t.estado.saltadas).toContain('horario');
  });

  it('no pide un archivo fuera de turno ni termina mientras falte algo (salvo que lo pida)', async () => {
    const { h, o, m } = preparar();
    o.oir('hola');
    expect(await h.pedir_archivo({ id: 'logo' })).toContain('primero va dias');
    expect(m.pedirArchivo).not.toHaveBeenCalled();
    expect(await h.terminar()).toContain('No termines');
    expect(m.terminar).not.toHaveBeenCalled();
    o.oir('ya acabé, luego sigo');
    await h.terminar();
    expect(m.terminar).toHaveBeenCalledTimes(1);
  });
});

describe('prompt, saludo y qué sigue (v2)', () => {
  it('qué sigue dice solo la siguiente (sin la lista que hacía adelantarse)', () => {
    const r = queSigue(P);
    expect(r).toContain('Sigue: dias');
    expect(r).not.toContain('Después');
    expect(r).not.toContain('logo');
  });
  it('el prompt pide una pregunta a la vez, esperar y no adelantar ni repetir', () => {
    const p = promptAlta(v, P);
    expect(p).toContain('UNA sola pregunta');
    expect(p).toContain('ESPERA');
    expect(p).toMatch(/Nunca supongas, adelantes ni sugieras/);
    expect(p).toContain('No repitas su respuesta');
  });
  it('al volver a abrir la plática no repite el saludo', () => {
    expect(saludoAlta(P, true)).not.toContain('Hola');
    expect(saludoAlta(P, true)).toContain(P[0]!.texto);
  });
  it('vieneDeLoDicho y quiereParar', () => {
    expect(vieneDeLoDicho('Ana, Luis', 'atienden Ana y Luis')).toBe(true);
    expect(vieneDeLoDicho('de 9 a 6', 'lunes a viernes')).toBe(false);
    expect(vieneDeLoDicho('Efectivo, Tarjeta', 'en efectivo y con tarjeta', ['Efectivo', 'Tarjeta', 'Transferencia'])).toBe(true);
    expect(quiereParar('ya acabé')).toBe(true);
    expect(quiereParar('eso para después')).toBe(false);
  });
});
