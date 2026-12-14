/**
 * Voz que actúa (Eddy, 14 dic) · Lógica crítica (dinero y datos del negocio):
 *   1. Contestar hablando o escribiendo ("sí", "la segunda", "a 250") hace lo mismo que picar el botón.
 *   2. Todo lo de Configuración se pide hablando; si falta un dato se pregunta SOLO ese y la respuesta lo completa.
 *   3. El saludo de la voz se dice una sola vez (nunca va vacío: ElevenLabs ponía el de su configuración encima).
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender, siONo, type Contexto } from '../src/voz/entender';
import { elegirOpcion } from '../src/voz/opciones';
import { contextoDemo, olvidarEspera, planearTodo, type Paso } from '../src/app/acciones';
import { _reiniciarBase, base } from '../src/escenas/datos';
import { _vaciarAlmacen, propuestaActual, proponer } from '../src/datos/almacen';
import { ejecutarConfigVoz } from '../src/asistente/herramientasConfig';
import { primerMensaje, SALUDO_VOZ } from '../src/asistente/useAsistente';
import { horarioDelDia } from '../src/datos/consultas';

// Miércoles 9 dic 2026, 3:00 pm.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });

/** Un equipo como el que dijo Eddy (con Carlos y Luis), para entender las frases tal cual. */
const CTX: Contexto = {
  ahora: new Date(2026, 11, 9, 15, 0, 0),
  personas: ['Beto', 'Carlos', 'Luis', 'Toño'],
  clientes: ['Juan Carlos Ramírez', 'José Luis Hernández', 'Pedro Martínez'],
  servicios: ['Corte', 'Barba', 'Corte + barba'],
  vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', servicio: 'servicio', servicios: 'servicios' },
};
const una = (t: string, ctx: Contexto = CTX) => entender(t, ctx).intenciones[0]!;

describe('entender: los ejemplos de Eddy', () => {
  it('"Cambia el horario de Carlos a 10 a 6" → turno de Carlos 10:00–18:00', () => {
    const i = una('Cambia el horario de Carlos a 10 a 6');
    expect(i.id).toBe('config.inicio');
    expect(i.datos).toMatchObject({ accion: 'turno', persona: 'Carlos', abre: { texto: '10:00' }, cierra: { texto: '18:00' } });
    expect(i.datos.cliente).toBeUndefined();
  });
  it('"Beto no trabaja el lunes" → descanso del lunes (no una falta de un día)', () => {
    expect(una('Beto no trabaja el lunes').datos).toMatchObject({ accion: 'descanso', persona: 'Beto', diaSemana: 1, cerrado: true });
    expect(una('Beto ya trabaja los lunes').datos).toMatchObject({ accion: 'descanso', persona: 'Beto', diaSemana: 1, cerrado: false });
    // Una falta de un día sigue siendo eso.
    expect(una('Toño no viene mañana').datos.accion).toBe('ausencia');
  });
  it('"Abre los sábados hasta las 3" → horario del sábado, solo cambia el cierre', () => {
    const i = una('Abre los sábados hasta las 3');
    expect(i.datos).toMatchObject({ accion: 'horario', diaSemana: 6, cierra: { texto: '15:00' } });
    expect(i.datos.abre).toBeUndefined();
  });
  it('"Sube el corte a 250" → precio', () => {
    expect(una('Sube el corte a 250').datos).toMatchObject({ accion: 'precio', servicio: 'Corte', monto: 250 });
  });
  it('"Agrega el servicio barba a 150 de 30 minutos" → agregar (o cambiar si ya existe)', () => {
    expect(una('Agrega el servicio barba a 150 de 30 minutos').datos).toMatchObject({ accion: 'agregar_servicio', nombre: 'Barba', monto: 150, minutos: 30 });
  });
  it('"Quita a Luis del equipo" → quitar a la persona (aunque haya un cliente José Luis)', () => {
    const i = una('Quita a Luis del equipo');
    expect(i.id).toBe('config.inicio');
    expect(i.datos).toMatchObject({ accion: 'quitar_persona', persona: 'Luis' });
  });
  it('turno con una sola hora y con "y": "Toño entra a las 11 y sale a las 7"', () => {
    const r = entender('Toño entra a las 11 y sale a las 7', CTX);
    expect(r.intenciones).toHaveLength(1);
    expect(r.intenciones[0]!.datos).toMatchObject({ accion: 'turno', persona: 'Toño', abre: { texto: '11:00' }, cierra: { texto: '19:00' } });
    expect(una('Luis sale a las 8').datos).toMatchObject({ accion: 'turno', persona: 'Luis', cierra: { h: 8 } });
  });
  it('las preguntas siguen siendo preguntas', () => {
    expect(una('¿A qué hora entra Luis mañana?').id).toBe('equipo.horarios');
    expect(una('¿Cuál es el horario de Toño?').id).toBe('equipo.horarios');
    expect(una('¿A qué hora abres el sábado?').datos.accion).toBeUndefined();
    expect(una('Abre la agenda del sábado').datos.accion).not.toBe('horario');
  });
});

describe('contestar con voz = picar el botón', () => {
  it('sí / no cortos', () => {
    for (const t of ['sí', 'Sí, guárdalo', 'órale', 'ándale pues', 'está bien', 'sí por favor', 'dáselo', 'va']) expect(siONo(t), t).toBe('si');
    for (const t of ['no', 'No, déjalo así', 'mejor no', 'todavía no']) expect(siONo(t), t).toBe('no');
    for (const t of ['¿cuánto vendí hoy?', 'sube el corte a 250', 'si no viene Juan cancela su cita y avísale a Pedro por favor']) expect(siONo(t), t).toBeNull();
  });
  it('con un cambio esperando su sí, "sí" confirma y "no" descarta', () => {
    expect(una('sí, guárdalo', { ...CTX, pendiente: true }).datos.accion).toBe('confirmar');
    expect(una('no, déjalo así', { ...CTX, pendiente: true }).datos.accion).toBe('descartar');
  });
  it('elegir una de las opciones en pantalla hablando', () => {
    const ops = ['¿Cuánto vendí hoy?', '¿Quién sigue?', '¿Cómo va la semana?'];
    expect(elegirOpcion('la segunda', ops)).toBe(1);
    expect(elegirOpcion('la primera', ops)).toBe(0);
    expect(elegirOpcion('la última', ops)).toBe(2);
    expect(elegirOpcion('la 3', ops)).toBe(2);
    expect(elegirOpcion('quién sigue', ops)).toBe(1);
    expect(elegirOpcion('la de la semana', ops)).toBe(2);
    expect(elegirOpcion('agenda a Juan a las 5', ops)).toBeNull();
    expect(elegirOpcion('la segunda', [])).toBeNull();
  });
});

// ── De punta a punta con el negocio de ejemplo (Beto, Toño y Memo) ─────────────────────────────────────────
const oir = (t: string): Paso[] => planearTodo(entender(t, contextoDemo('hoy')));
const dicho = (p: Paso[]) => p.map((x) => x.hechos.dicho).join(' ');
const servicio = (n: string) => base().d.servicios.find((s) => s.nombre === n);
const persona = (n: string) => base().d.personas.find((p) => p.nombre === n);

beforeEach(() => { _vaciarAlmacen(); _reiniciarBase(); base(); olvidarEspera(); });

describe('cambiar la configuración hablando (propone → "sí" → guardado)', () => {
  it('"Sube el corte a 250" + "sí" escrito → el corte cuesta $250', () => {
    expect(dicho(oir('Sube el corte a 250'))).toMatch(/\$150 a \$250/);
    expect(propuestaActual()).not.toBeNull();
    expect(dicho(oir('sí'))).toMatch(/Listo/);
    expect(servicio('Corte')!.precio_centavos).toBe(25000);
  });
  it('"Cambia el horario de Toño de 10 a 6" + "sí" → turno 10–18', () => {
    oir('Cambia el horario de Toño de 10 a 6');
    oir('sí');
    expect(base().d.turnos?.['Toño']).toEqual([10, 18]);
  });
  it('"Cambia el horario de Carlos a 10 a 6" con Carlos fuera del equipo → propone sumarlo con ese horario', () => {
    expect(dicho(oir('Cambia el horario de Carlos a 10 a 6'))).toMatch(/Carlos no está en tu equipo.*Agrego a Carlos/);
    oir('sí');
    expect(persona('Carlos')).toBeDefined();
    expect(base().d.turnos?.['Carlos']).toEqual([10, 18]);
  });
  it('"Beto no trabaja el lunes" + "sí" → Beto descansa los lunes', () => {
    expect(dicho(oir('Beto no trabaja el lunes'))).toMatch(/Beto descansa los lunes/);
    oir('sí');
    expect(base().d.descansos?.['Beto']).toEqual([1]);
  });
  it('"Abre los sábados hasta las 3" + "sí" → el sábado cierra a las 15', () => {
    const antes = horarioDelDia(base().d, 6)!;
    oir('Abre los sábados hasta las 3');
    oir('sí');
    expect(horarioDelDia(base().d, 6)).toEqual([antes[0], 15]);
  });
  it('"Agrega el servicio facial a 150 de 30 minutos" + "sí" → servicio nuevo', () => {
    oir('Agrega el servicio facial a 150 de 30 minutos');
    oir('sí');
    expect(servicio('Facial')).toMatchObject({ precio_centavos: 15000, duracion_min: 30 });
  });
  it('"Agrega el servicio barba a 150" cuando ya existe → cambia su precio (no dice "ya está" y ya)', () => {
    expect(dicho(oir('Agrega el servicio barba a 150 de 30 minutos'))).toMatch(/Barba de \$100 a \$150/);
  });
  it('"Quita a Memo del equipo" + "sí" → ya no está', () => {
    oir('Quita a Memo del equipo');
    oir('sí');
    expect(persona('Memo')).toBeUndefined();
  });
  it('"no" descarta: nada cambia', () => {
    oir('Sube el corte a 250');
    expect(dicho(oir('no'))).toMatch(/no cambio nada/);
    expect(servicio('Corte')!.precio_centavos).toBe(15000);
  });
});

describe('si falta un dato, pregunta SOLO ese y la respuesta completa el cambio', () => {
  it('precio sin cifra: "Sube el precio del corte" → "¿A cuánto?" → "a 250" → "sí"', () => {
    expect(dicho(oir('Sube el precio del corte'))).toMatch(/A cuánto dejo Corte/);
    expect(dicho(oir('a 250'))).toMatch(/\$150 a \$250/);
    oir('sí');
    expect(servicio('Corte')!.precio_centavos).toBe(25000);
  });
  it('turno sin horas: "Cambia el horario de Toño" → "¿De qué hora a qué hora?" → "de 10 a 6"', () => {
    expect(dicho(oir('Cambia el horario de Toño'))).toMatch(/De qué hora a qué hora trabaja Toño/);
    expect(dicho(oir('de 10 a 6'))).toMatch(/Toño entra a las 10:00 y sale a las 18:00/);
    oir('sí');
    expect(base().d.turnos?.['Toño']).toEqual([10, 18]);
  });
  it('alguien que no está: "Quita a Luis del equipo" → dice quiénes están → "a Memo"', () => {
    expect(dicho(oir('Quita a Luis del equipo'))).toMatch(/Luis no está en tu equipo\. Tienes a Beto, Toño y Memo/);
    expect(dicho(oir('a Memo'))).toMatch(/Quito a Memo/);
    oir('sí');
    expect(persona('Memo')).toBeUndefined();
  });
  it('servicio nuevo sin precio: "Agrega el servicio de facial" → "¿Cuánto cuesta?" → "180"', () => {
    expect(dicho(oir('Agrega el servicio de facial'))).toMatch(/Cuánto cuesta Facial/);
    expect(dicho(oir('180'))).toMatch(/Agrego Facial a \$180/);
  });
  it('con el "¿lo guardo?" en pantalla, "no, mejor a 300" corrige y "sí" guarda 300', () => {
    oir('Sube el corte a 250');
    expect(dicho(oir('no, mejor a 300'))).toMatch(/\$150 a \$300/);
    oir('sí');
    expect(servicio('Corte')!.precio_centavos).toBe(30000);
  });
  it('una pregunta distinta no se toma como el dato que faltaba', () => {
    oir('Sube el precio del corte');
    const r = entender('¿cuánto vendí hoy?', contextoDemo('hoy'));
    expect(r.intenciones[0]!.id).not.toBe('config.inicio');
  });
});

describe('la IA de /pro y el panel no se contradicen', () => {
  it('con confirmado, se guarda LO QUE ESTÁ EN PANTALLA (como picar Guardar)', () => {
    oir('Cambia el horario de Toño de 10 a 6');
    // La IA manda otra cosa (horario del negocio): se guarda lo que el dueño vio y aprobó.
    const r = ejecutarConfigVoz('cambiar_horario', { dia: 'todos', abre: '10:00', cierra: '18:00', confirmado: true });
    expect(r.guardado).toBe(true);
    expect(base().d.turnos?.['Toño']).toEqual([10, 18]);
  });
  it('sin confirmado, si el panel ya propuso, la IA pregunta eso (no lo pisa)', () => {
    oir('Beto no trabaja el lunes');
    const r = ejecutarConfigVoz('cambiar_horario', { dia: 'lunes', cerrado: true });
    expect(r.texto).toMatch(/Beto descansa los lunes/);
    expect(propuestaActual()!.cambio.tipo).toBe('descanso');
  });
  it('ya guardado por la voz del panel → "Ya quedó guardado" (no se guarda dos veces)', () => {
    oir('Sube el corte a 250');
    oir('sí');
    const r = ejecutarConfigVoz('cambiar_precio', { servicio: 'Corte', precio: 250, confirmado: true });
    expect(r.guardado).toBe(false);
    expect(r.texto).toMatch(/Ya quedó guardado/);
  });
  it('sin nada en pantalla, la herramienta funciona como siempre', () => {
    const { d, ahora } = base();
    expect(proponer).toBeTypeOf('function');
    expect(d && ahora).toBeTruthy();
    const r = ejecutarConfigVoz('cambiar_precio', { servicio: 'Corte', precio: 190 });
    expect(r.guardado).toBe(false);
    expect(propuestaActual()!.pregunta).toMatch(/\$190/);
  });
});

describe('saludo: una sola vez y nunca vacío', () => {
  it('la primera frase de cada sesión de voz', () => {
    expect(primerMensaje({ cual: 'voz', microAbierto: true, presentado: false })).toBe(SALUDO_VOZ);
    expect(primerMensaje({ cual: 'voz', microAbierto: true, presentado: true })).toBe('Te escucho.');
    expect(primerMensaje({ cual: 'voz', microAbierto: false, presentado: true, frase: 'Listo: Corte ahora cuesta $250.' })).toBe('Listo: Corte ahora cuesta $250.');
    expect(primerMensaje({ cual: 'voz', microAbierto: false, presentado: false })).toBe('Déjame ver.');
    expect(primerMensaje({ cual: 'texto', microAbierto: false, presentado: false })).toBe('Déjame ver.');
    for (const p of [true, false]) for (const m of [true, false]) expect(primerMensaje({ cual: 'voz', microAbierto: m, presentado: p }).trim()).not.toBe('');
  });
  it('la presentación es una frase, no una pregunta', () => {
    expect(SALUDO_VOZ).not.toMatch(/\?/);
  });
});
