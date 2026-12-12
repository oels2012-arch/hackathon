/**
 * Pendientes 8 y 9 (Eddy, 12 dic) · Cada pregunta cae en SU tema, no en finanzas.
 * Se prueban los dos caminos que contestan una pregunta escrita o dicha:
 *   - voz/entender → escena del panel (/gratis y lo inmediato de /pro).
 *   - asistente/enrutar → respuesta en pantalla del catálogo (/pro sin IA, o cuando la IA no está).
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { responder } from '../src/voz/respuestas';
import { contextoDemo, planearTodo } from '../src/app/acciones';
import { esConexiones, intencionPregunta, respuestaLocal } from '../src/asistente/enrutar';
import { _reiniciarBase, base } from '../src/escenas/datos';
import { FIJAS } from '../src/voz/respuestas';

// Miércoles 9 dic 2026, 3:00 pm.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => { _reiniciarBase(); base(); });

const FINANZAS = new Set(['gastos', 'margen', 'utilidad', 'resumen_negocio', 'equilibrio']);

/** [pregunta, escena esperada (voz), consulta esperada (catálogo de respuestas)] */
const CASOS: [string, string, string][] = [
  ['¿Cuántas citas tengo hoy?', 'hoy.resumen', 'citas_del_dia'],
  ['¿Quién viene hoy?', 'hoy.resumen', 'citas_del_dia'],
  ['¿Qué citas me quedan hoy?', 'hoy.resumen', 'citas_del_dia'],
  ['¿Cuántos me quedan por atender?', 'hoy.resumen', 'citas_del_dia'],
  ['¿Quién sigue?', 'hoy.siguiente', 'proximas_citas'],
  ['¿Quién está libre ahorita?', 'hoy.lugares', 'huecos_libres'],
  ['¿Cuántos lugares me quedan libres hoy?', 'hoy.lugares', 'huecos_libres'],
  ['¿Tengo huecos mañana?', 'citas.dia', 'huecos_libres'],
  ['¿Cuántas citas tengo mañana?', 'citas.dia', 'citas_del_dia'],
  ['¿Quién faltó esta semana?', 'citas.cancelaciones', 'cancelaciones'],
  ['¿Cuántas cancelaciones hubo este mes?', 'citas.cancelaciones', 'cancelaciones'],
  ['¿Quién está en la lista de espera?', 'citas.espera', 'lista_espera'],
  ['¿Cuál es el servicio más pedido?', 'ventas.servicio', 'servicio_top'],
  ['¿Cuántos clientes nuevos tuve esta semana?', 'clientes.nuevos', 'clientes_nuevos'],
  ['¿Quiénes son mis mejores clientes?', 'clientes.frecuentes', 'clientes_frecuentes'],
  ['¿Qué clientes ya no han vuelto?', 'clientes.frecuentes', 'no_han_vuelto'],
  ['¿Cuántos clientes tengo?', 'clientes.todos', 'clientes_frecuentes'],
  ['¿A qué hora abrimos el sábado?', 'config.inicio', 'horario'],
  ['¿Cuál es el horario del negocio?', 'config.inicio', 'horario'],
  ['¿Qué precios tengo?', 'config.inicio', 'servicios'],
  ['¿Qué servicios ofrezco?', 'config.inicio', 'servicios'],
  ['¿Cuántos empleados tengo?', 'equipo.horarios', 'equipo'],
  ['¿Quién trabaja el sábado?', 'equipo.horarios', 'equipo'],
  ['¿Quién atiende más clientes?', 'equipo.ocupacion', 'ocupacion'],
  ['¿Qué tan llena está la agenda?', 'equipo.ocupacion', 'ocupacion'],
  ['¿Cuánto vendí esta semana?', 'ventas.dia', 'ventas_total'],
  ['¿Cuánto vendió Toño esta semana?', 'ventas.persona', 'ventas_total'],
];

describe('cada pregunta cae en su tema (no en finanzas)', () => {
  for (const [q, escena, consulta] of CASOS) {
    it(q, () => {
      const e = entender(q, contextoDemo('hoy'));
      expect(e.ok, `voz no entendió "${q}"`).toBe(true);
      const p = planearTodo(e, { plan: 'pro' })[0]!;
      expect(p.escena).toBe(escena);
      expect(p.intencion.datos.finanzas).toBeUndefined();
      expect(p.paga).toBeUndefined();

      const { d } = base();
      const i = intencionPregunta(q, d);
      expect(i?.consulta).toBe(consulta);
      expect(FINANZAS.has(i!.consulta)).toBe(false);
      const r = respuestaLocal(q, d)!;
      expect(r.sugeridas, 'no debe salir "Esa todavía no me la sé"').toBeUndefined();
    });
  }
});

describe('las de dinero siguen en finanzas', () => {
  for (const [q, fin, consulta] of [
    ['¿Cuánto gasté este mes?', 'gastos', 'gastos'],
    ['¿Cuál es mi margen?', 'margen', 'margen'],
    ['¿Cuál es mi ganancia de hoy?', 'utilidad', 'utilidad'],
    ['¿Cómo va el negocio?', 'resumen', 'resumen_negocio'],
  ] as const) {
    it(q, () => {
      expect(entender(q, contextoDemo('hoy')).intenciones[0]!.datos.finanzas).toBe(fin);
      expect(intencionPregunta(q, base().d)?.consulta).toBe(consulta);
    });
  }
});

describe('respuestas que dicen lo que se preguntó', () => {
  it('"¿Cuántos clientes tengo?" dice cuántos clientes', () => {
    const { d } = base();
    const r = respuestaLocal('¿Cuántos clientes tengo?', d)!;
    expect(r.tipo).toBe('cifra');
    expect(r.frase).toMatch(new RegExp(`Tienes ${d.clientes.length} clientes`));
  });
  it('"¿Cuántos empleados tengo?" dice cuántos y quiénes (no lo vendido)', () => {
    const { d } = base();
    const r = respuestaLocal('¿Cuántos empleados tengo?', d)!;
    expect(r.frase).toMatch(/^Son \d/);
    expect(r.frase).not.toMatch(/\$/);
  });
  it('"¿A qué hora abrimos el sábado?" NO propone cambiar el horario', () => {
    const e = entender('¿A qué hora abrimos el sábado?', contextoDemo('hoy'));
    expect(e.intenciones[0]!.datos.accion).toBeUndefined();
  });
  it('lo que el catálogo no sabe se deja a la IA (null)', () => {
    expect(respuestaLocal('¿Qué me recomiendas para vender más?', base().d)).toBeNull();
  });
});

describe('conexiones: WhatsApp e Instagram (Pendiente 8)', () => {
  for (const q of ['¿Puedo conectar WhatsApp?', '¿Cómo conecto Instagram?', 'Conecta mis redes sociales', '¿Ya puedo contestar mensajes de Instagram?']) {
    it(q, () => {
      expect(esConexiones(q)).toBe(true);
      const e = entender(q, contextoDemo('hoy'));
      const p = planearTodo(e, { plan: 'gratis' })[0]!;
      expect(p.abrir).toBe('proximamente');
      expect(p.paga).toBeUndefined();
      expect(responder(p.intencion, p.hechos, contextoDemo().vocabulario).texto).toBe(FIJAS.proximamente_conexiones);
    });
  }
  it('no confunde otras preguntas', () => {
    for (const q of ['¿Cuántas citas tengo hoy?', 'Mándale mensaje a Juan', '¿Cuánto vendí?']) expect(esConexiones(q)).toBe(false);
  });
});
