/**
 * Voz gratis: entender() con frases reales de un dueño de barbería en México (lógica crítica).
 * Aquí SÍ hay palabras del giro: el código las recibe por contexto (vocabulario, servicios, nombres).
 */
import { describe, expect, it } from 'vitest';
import { entender, type Contexto, type DatosIntencion } from '../src/voz/entender';
import { normalizar } from '../src/voz/normalizar';

// Miércoles 9 de diciembre de 2026, 10:00.
const AHORA = new Date(2026, 11, 9, 10, 0);
const CTX: Contexto = {
  ahora: AHORA,
  personas: ['Beto', 'Toño', 'Memo', 'Luis', 'Ana'],
  clientes: ['Juan Pérez', 'Pedro Martínez', 'José Luis Hernández', 'Miguel Ángel Torres', 'Ricardo Sánchez', 'Alejandro Flores', 'Santiago Mendoza', 'Luis Fernando Gómez'],
  servicios: ['Corte', 'Barba', 'Corte + barba', 'Afeitado clásico'],
  vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' },
};

type Caso = [frase: string, id: string, datos?: Omit<Partial<DatosIntencion>, 'hora'> & { fecha?: string; hora?: string }];

function revisa([frase, id, esperado]: Caso) {
  const r = entender(frase, CTX);
  const [i] = r.intenciones;
  expect(i?.id, `"${frase}" → ${r.normal}`).toBe(id);
  if (!esperado) return;
  const { fecha, hora, ...resto } = esperado;
  expect(i!.datos, `"${frase}"`).toMatchObject(resto);
  if (fecha) expect(i!.datos.dia?.fecha, `"${frase}" fecha`).toBe(fecha);
  if (hora) expect(i!.datos.hora?.texto, `"${frase}" hora`).toBe(hora);
}

const CASOS: Record<string, Caso[]> = {
  'hoy.resumen': [
    ['¿Cuántas citas tengo hoy?', 'hoy.resumen'],
    ['cuantas citas tuve hoy', 'hoy.resumen'],
    ['¿Cómo vamos hoy?', 'hoy.resumen'],
    ['Oye, ¿cómo va el día?', 'hoy.resumen'],
    ['¿Cuánto llevo vendido hoy?', 'hoy.resumen'],
    ['¿Cuántos vinieron hoy?', 'hoy.resumen'],
    ['Dame el resumen del día', 'hoy.resumen'],
    ['¿Qué tengo para hoy?', 'hoy.resumen'],
    ['citas de hoy', 'hoy.resumen'],
    ['¿Cuántos turnos hay hoy?', 'hoy.resumen'],
  ],
  'hoy.lugares': [
    ['¿Cuántas sillas tengo ocupadas?', 'hoy.lugares'],
    ['¿Quién está libre ahorita?', 'hoy.lugares'],
    ['¿Qué silla se desocupa primero?', 'hoy.lugares'],
    ['¿Hay sillas disponibles?', 'hoy.lugares'],
    ['¿Quién está atendiendo ahorita?', 'hoy.lugares'],
    ['¿Cuántos barberos están ocupados en este momento?', 'hoy.lugares'],
  ],
  'hoy.siguiente': [
    ['¿Quién sigue?', 'hoy.siguiente'],
    ['¿A qué hora es la siguiente?', 'hoy.siguiente'],
    ['¿A quién le toca?', 'hoy.siguiente'],
    ['¿Cuál es la próxima cita?', 'hoy.siguiente'],
    ['¿Qué sigue?', 'hoy.siguiente'],
    ['¿Quién viene ahora?', 'hoy.siguiente'],
  ],
  'citas.semana': [
    ['¿Cómo está mi calendario esta semana?', 'citas.semana', { periodo: 'semana' }],
    ['¿Qué día tengo más citas?', 'citas.semana'],
    ['¿Qué tengo el viernes?', 'citas.semana', { fecha: '2026-12-11' }],
    ['¿Cómo viene la semana?', 'citas.semana'],
    ['Enséñame el calendario', 'citas.semana'],
    ['¿Qué tengo el próximo lunes?', 'citas.semana', { fecha: '2026-12-14' }],
    ['¿Cómo pinta la próxima semana?', 'citas.semana', { periodo: 'semana_proxima' }],
  ],
  'citas.dia': [
    ['¿Qué tiene Luis hoy?', 'citas.dia', { persona: 'Luis', fecha: '2026-12-09' }],
    ['¿Qué tiene Toño mañana?', 'citas.dia', { persona: 'Toño', fecha: '2026-12-10' }],
    ['¿Cuántas citas tengo mañana?', 'citas.dia', { fecha: '2026-12-10' }],
    ['La agenda de mañana', 'citas.dia', { fecha: '2026-12-10' }],
    ['¿Qué hay para pasado mañana?', 'citas.dia', { fecha: '2026-12-11' }],
    ['¿A quién atiende Memo hoy?', 'citas.dia', { persona: 'Memo' }],
    ['¿Cuántas citas tiene Beto?', 'citas.dia', { persona: 'Beto' }],
  ],
  'citas.agendar': [
    ['Agenda a Juan mañana a las 5 con Luis', 'citas.agendar', { cliente: 'Juan Pérez', persona: 'Luis', fecha: '2026-12-10', hora: '17:00' }],
    ['Apártame un corte para Pedro el sábado', 'citas.agendar', { cliente: 'Pedro Martínez', servicio: 'Corte', fecha: '2026-12-12' }],
    ['Agéndale a Ricardo un corte y barba el viernes a las cuatro y media', 'citas.agendar', { cliente: 'Ricardo Sánchez', servicio: 'Corte + barba', fecha: '2026-12-11', hora: '16:30' }],
    ['Ponle una cita a Santiago a las 11 con Ana', 'citas.agendar', { cliente: 'Santiago Mendoza', persona: 'Ana', hora: '11:00' }],
    ['Haz una cita para Mario mañana a las 6', 'citas.agendar', { cliente: 'Mario', nombreNuevo: true, hora: '18:00' }],
    ['Reserva a Alejandro el jueves a las 10 de la mañana', 'citas.agendar', { cliente: 'Alejandro Flores', fecha: '2026-12-10', hora: '10:00' }],
    ['Anótame a Pedro mañana a las cinco y cuarto', 'citas.agendar', { cliente: 'Pedro Martínez', hora: '17:15' }],
    ['Agenda una barba para José Luis a las 3 de la tarde', 'citas.agendar', { cliente: 'José Luis Hernández', servicio: 'Barba', hora: '15:00' }],
    ['Mete a Miguel Ángel a las doce', 'citas.agendar', { cliente: 'Miguel Ángel Torres', hora: '12:00' }],
    ['Agenda a Juan a mediodía', 'citas.agendar', { hora: '12:00' }],
    ['Agenda a Pedro a cuarto para las 6', 'citas.agendar', { hora: '17:45' }],
  ],
  'citas.reagendar': [
    ['Mueve la cita de Juan a las 6', 'citas.reagendar', { cliente: 'Juan Pérez', hora: '18:00' }],
    ['Pásala al jueves', 'citas.reagendar', { fecha: '2026-12-10' }],
    ['Cámbiale la hora a Pedro, mejor a las 7', 'citas.reagendar', { cliente: 'Pedro Martínez', hora: '19:00' }],
    ['Recórrele la cita a Ricardo para el sábado', 'citas.reagendar', { cliente: 'Ricardo Sánchez' }],
    ['Reagenda a Santiago para mañana a las 4', 'citas.reagendar', { cliente: 'Santiago Mendoza', hora: '16:00' }],
    ['Adelanta la de las 5 a las 4', 'citas.reagendar', { hora: '16:00', horaAntes: { h: 17, m: 0, texto: '17:00' } }],
    ['Muévele la de las 3 a las 5', 'citas.reagendar', { hora: '17:00' }],
    ['Cambia la cita de Santiago para el lunes', 'citas.reagendar', { cliente: 'Santiago Mendoza', fecha: '2026-12-14' }],
  ],
  'citas.cancelaciones': [
    ['¿Cuántas citas me cancelaron?', 'citas.cancelaciones', { accion: 'consultar' }],
    ['Cancela la de las 4', 'citas.cancelaciones', { accion: 'cancelar', hora: '16:00' }],
    ['¿Quién no vino esta semana?', 'citas.cancelaciones', { accion: 'consultar', periodo: 'semana' }],
    ['Cancela la cita de Juan', 'citas.cancelaciones', { accion: 'cancelar', cliente: 'Juan Pérez' }],
    ['Quítale la cita a Pedro', 'citas.cancelaciones', { accion: 'cancelar', cliente: 'Pedro Martínez' }],
    ['¿Cuántos me dejaron plantado?', 'citas.cancelaciones'],
    ['Ricardo ya no va a venir', 'citas.cancelaciones', { accion: 'cancelar', cliente: 'Ricardo Sánchez' }],
    ['¿Cuántas cancelaciones llevo este mes?', 'citas.cancelaciones', { periodo: 'mes' }],
  ],
  'citas.espera': [
    ['¿Quién está esperando lugar?', 'citas.espera', { accion: 'consultar' }],
    ['Anota a Mario para un corte con Ana', 'citas.espera', { cliente: 'Mario', servicio: 'Corte', persona: 'Ana', accion: 'anotar' }],
    ['¿Quién está en la lista de espera?', 'citas.espera'],
    ['Agrégalo a la lista de espera', 'citas.espera'],
    ['Avísale a Pedro', 'citas.espera', { accion: 'avisar', cliente: 'Pedro Martínez' }],
  ],
  'clientes.todos': [
    ['Busca a Juan', 'clientes.todos', { cliente: 'Juan Pérez' }],
    ['¿Cuántos clientes tengo?', 'clientes.todos'],
    ['Enséñame mis clientes', 'clientes.todos'],
    ['Búscame a Santiago Mendoza', 'clientes.todos', { cliente: 'Santiago Mendoza' }],
  ],
  'clientes.nuevos': [
    ['¿Cuántos clientes nuevos tuve esta semana?', 'clientes.nuevos', { periodo: 'semana' }],
    ['¿Cuántos vinieron por primera vez?', 'clientes.nuevos'],
    ['¿Hay caras nuevas este mes?', 'clientes.nuevos', { periodo: 'mes' }],
  ],
  'clientes.frecuentes': [
    ['¿Quién viene más seguido?', 'clientes.frecuentes'],
    ['¿Quién no ha venido en un mes?', 'clientes.frecuentes'],
    ['¿Cuáles son mis clientes más fieles?', 'clientes.frecuentes'],
    ['¿Quiénes dejaron de venir?', 'clientes.frecuentes'],
    ['clientes frecuentes', 'clientes.frecuentes'],
  ],
  'clientes.ficha': [
    ['¿Qué se hizo Juan la última vez?', 'clientes.ficha', { cliente: 'Juan Pérez' }],
    ['Anota que Juan prefiere degradado', 'clientes.ficha', { cliente: 'Juan Pérez', accion: 'anotar', nota: 'Juan Pérez prefiere degradado' }],
    ['Ábreme la ficha de Pedro', 'clientes.ficha', { cliente: 'Pedro Martínez' }],
    ['¿Cuándo vino Ricardo?', 'clientes.ficha', { cliente: 'Ricardo Sánchez' }],
    ['¿Cuántas veces ha venido José Luis?', 'clientes.ficha', { cliente: 'José Luis Hernández' }],
    ['Miguel Ángel', 'clientes.ficha', { cliente: 'Miguel Ángel Torres' }],
  ],
  'ventas.dia': [
    ['¿Cuánto vendí esta semana?', 'ventas.dia', { periodo: 'semana' }],
    ['¿Qué día vendo más?', 'ventas.dia'],
    ['¿Cuánto gané ayer?', 'ventas.dia', { periodo: 'ayer' }],
    ['¿Cuánto llevo este mes?', 'ventas.dia', { periodo: 'mes' }],
    ['¿Cómo van las ventas de la semana?', 'ventas.dia'],
    ['¿Cuánto entró la semana pasada?', 'ventas.dia', { periodo: 'semana_pasada' }],
  ],
  'ventas.persona': [
    ['¿Qué barbero tuvo más citas?', 'ventas.persona'],
    ['¿Cuánto vendió Luis este mes?', 'ventas.persona', { persona: 'Luis', periodo: 'mes' }],
    ['¿Quién vendió más esta semana?', 'ventas.persona'],
    ['Ventas por barbero', 'ventas.persona'],
    ['¿Cuánto lleva Toño?', 'ventas.persona', { persona: 'Toño' }],
  ],
  'ventas.servicio': [
    ['¿Qué servicio se vende más?', 'ventas.servicio'],
    ['¿Qué es lo que más me piden?', 'ventas.servicio'],
    ['¿Cuántos cortes vendí esta semana?', 'ventas.servicio', { servicio: 'Corte' }],
    ['Ventas por servicio', 'ventas.servicio'],
  ],
  'ventas.registrar': [
    ['Juan ya pagó', 'ventas.registrar', { cliente: 'Juan Pérez' }],
    ['Registra un corte de $150 con Ana', 'ventas.registrar', { servicio: 'Corte', monto: 150, persona: 'Ana' }],
    ['Cóbrale a Pedro ciento cincuenta', 'ventas.registrar', { cliente: 'Pedro Martínez', monto: 150 }],
    ['Anota una venta de doscientos veinte pesos', 'ventas.registrar', { monto: 220 }],
    ['Me pagaron 350 pesos de un corte y barba', 'ventas.registrar', { monto: 350, servicio: 'Corte + barba' }],
    ['Registra mil quinientos pesos', 'ventas.registrar', { monto: 1500 }],
  ],
  'equipo.ocupacion': [
    ['¿Quién tiene la agenda más llena?', 'equipo.ocupacion'],
    ['¿Cómo va Ana hoy?', 'equipo.ocupacion', { persona: 'Ana' }],
    ['¿Quién está más ocupado?', 'equipo.ocupacion'],
    ['¿Cómo anda Memo?', 'equipo.ocupacion', { persona: 'Memo' }],
    ['¿Qué tan lleno está Beto?', 'equipo.ocupacion', { persona: 'Beto' }],
  ],
  'equipo.horarios': [
    ['¿A qué hora entra Luis mañana?', 'equipo.horarios', { persona: 'Luis', fecha: '2026-12-10' }],
    ['Ana no viene el sábado', 'equipo.horarios', { persona: 'Ana', accion: 'ausencia', fecha: '2026-12-12' }],
    ['¿Cuál es el horario de Toño?', 'equipo.horarios', { persona: 'Toño' }],
    // Voz que actúa (14 dic): "descansa el lunes" es su día de descanso (se configura), no una falta de un día.
    ['Memo descansa el lunes', 'config.inicio', { persona: 'Memo', accion: 'descanso', diaSemana: 1 }],
    ['¿A qué hora sale Beto?', 'equipo.horarios', { persona: 'Beto' }],
    ['¿Quién trabaja el domingo?', 'equipo.horarios'],
  ],
  'config.inicio': [
    ['Abre la configuración', 'config.inicio'],
    ['Quiero cambiar mis precios', 'config.inicio', { opcion: 'servicios' }],
    ['¿Cuál es mi plan?', 'config.inicio', { opcion: 'plan' }],
    ['Conecta mi WhatsApp', 'config.inicio', { opcion: 'conexiones' }],
    ['Pásame la liga de mi página de reservas', 'config.inicio', { opcion: 'reservas' }],
    ['Ajustes', 'config.inicio'],
  ],
};

describe('entender: una orden por frase', () => {
  for (const [grupo, casos] of Object.entries(CASOS)) {
    describe(grupo, () => {
      for (const c of casos) it(c[0], () => revisa(c));
    });
  }
});

const EXTRA: Caso[] = [
  ['¿Cuántos clientes atendimos hoy?', 'hoy.resumen'],
  ['Échame un resumen', 'hoy.resumen'],
  ['Oye, ¿quién sigue después?', 'hoy.siguiente'],
  ['¿Ya llegó el de las 4?', 'hoy.siguiente', { hora: '16:00' }],
  ['¿Quién se desocupa primero?', 'hoy.lugares'],
  ['¿Cuántas sillas libres hay?', 'hoy.lugares'],
  ['¿Qué tiene Memo el sábado?', 'citas.dia', { persona: 'Memo', fecha: '2026-12-12' }],
  ['¿Cuántas citas tuve ayer?', 'citas.dia', { fecha: '2026-12-08' }],
  ['Agéndame a Juan el viernes a las 6 de la tarde para un corte', 'citas.agendar', { cliente: 'Juan Pérez', servicio: 'Corte', hora: '18:00', fecha: '2026-12-11' }],
  ['Ponme a Pedro con Toño mañana a las once', 'citas.agendar', { cliente: 'Pedro Martínez', persona: 'Toño', hora: '11:00' }],
  ['Separa un lugar para Ricardo mañana a las 4', 'citas.agendar', { cliente: 'Ricardo Sánchez', hora: '16:00' }],
  ['Cancélale a Alejandro', 'citas.cancelaciones', { cliente: 'Alejandro Flores', accion: 'cancelar' }],
  ['Cancela todas las citas de Memo de mañana', 'citas.cancelaciones', { persona: 'Memo', accion: 'cancelar', fecha: '2026-12-10' }],
  ['¿Quién me canceló hoy?', 'citas.cancelaciones', { accion: 'consultar' }],
  ['¿Cuántos no vinieron este mes?', 'citas.cancelaciones', { periodo: 'mes' }],
  ['¿Hay alguien en lista de espera para mañana?', 'citas.espera'],
  ['Ofrécele el lugar a Pedro', 'citas.espera', { cliente: 'Pedro Martínez', accion: 'avisar' }],
  ['Actualiza la lista de espera', 'citas.espera', { accion: 'actualizar' }],
  ['Sí, actualiza la lista', 'citas.espera', { accion: 'actualizar' }],
  ['¿Qué clientes no han regresado?', 'clientes.frecuentes'],
  ['¿Quiénes son mis mejores clientes?', 'clientes.frecuentes'],
  ['Ficha de Ricardo', 'clientes.ficha', { cliente: 'Ricardo Sánchez' }],
  ['¿Qué le gusta a Juan?', 'clientes.ficha', { cliente: 'Juan Pérez' }],
  ['¿Cuánto dinero hice el lunes?', 'ventas.dia', { fecha: '2026-12-07' }],
  ['¿Cómo estuvo ayer?', 'ventas.dia', { periodo: 'ayer' }],
  ['¿Cuánto se vendió en la semana?', 'ventas.dia', { periodo: 'semana' }],
  ['¿Cuánto generó Ana esta semana?', 'ventas.persona', { persona: 'Ana' }],
  ['¿Cuál es el servicio que más se vende?', 'ventas.servicio'],
  ['¿Cuántas barbas hicimos hoy?', 'ventas.servicio', { servicio: 'Barba' }],
  ['Pedro pagó 200', 'ventas.registrar', { cliente: 'Pedro Martínez', monto: 200 }],
  ['Registra 250 de un corte y barba con Beto', 'ventas.registrar', { monto: 250, servicio: 'Corte + barba', persona: 'Beto' }],
  ['Ricardo me dejó 50 de propina', 'ventas.registrar', { monto: 50 }],
  ['¿Cómo va el equipo?', 'equipo.ocupacion'],
  ['¿Quién trabaja mañana?', 'equipo.horarios'],
  ['Toño no viene mañana', 'equipo.horarios', { persona: 'Toño', accion: 'ausencia' }],
  ['Luis llega tarde mañana', 'equipo.horarios', { persona: 'Luis' }],
  ['¿A qué hora cierra Ana el viernes?', 'equipo.horarios', { persona: 'Ana' }],
  // Voz que actúa (14 dic): ya no solo abre servicios; es un cambio de precio y pregunta a cuánto.
  ['Sube el precio del corte', 'config.inicio', { accion: 'precio', servicio: 'Corte' }],
  ['¿Cuánto vale un corte?', 'config.inicio'],
  ['Abre mi plan', 'config.inicio', { opcion: 'plan' }],
  ['¿Dónde está mi código QR?', 'config.inicio', { opcion: 'reservas' }],
  ['Hola', 'no_entendi'],
  ['¿Qué hora es?', 'no_entendi'],
];

describe('entender: frases extra (las que se probaron sin ajustar antes)', () => {
  for (const c of EXTRA) it(c[0], () => revisa(c));
});

describe('entender: dos órdenes en una frase', () => {
  it('cancela la de Juan y anota a Pedro', () => {
    const r = entender('Cancela la de Juan y anota a Pedro', CTX);
    expect(r.intenciones.map((i) => i.id)).toEqual(['citas.cancelaciones', 'citas.espera']);
    expect(r.intenciones[0]!.datos).toMatchObject({ cliente: 'Juan Pérez', accion: 'cancelar' });
    expect(r.intenciones[1]!.datos).toMatchObject({ cliente: 'Pedro Martínez', accion: 'anotar' });
  });
  it('cancela la de Juan y avísale a Pedro', () => {
    const r = entender('Cancela la de Juan, y avísale a Pedro', CTX);
    expect(r.intenciones.map((i) => i.id)).toEqual(['citas.cancelaciones', 'citas.espera']);
    expect(r.intenciones[1]!.datos.accion).toBe('avisar');
  });
  it('agenda a Juan a las 5 y cancela la de Ricardo', () => {
    const r = entender('Agenda a Juan a las 5 y cancela la de Ricardo', CTX);
    expect(r.intenciones.map((i) => [i.id, i.datos.cliente])).toEqual([['citas.agendar', 'Juan Pérez'], ['citas.cancelaciones', 'Ricardo Sánchez']]);
  });
  it('cuántas citas tengo hoy y cuánto vendí esta semana', () => {
    const r = entender('¿Cuántas citas tengo hoy y cuánto vendí esta semana?', CTX);
    expect(r.intenciones.map((i) => i.id)).toEqual(['hoy.resumen', 'ventas.dia']);
  });
  it('cancela la de Juan y la de Pedro (misma orden, dos clientes)', () => {
    const r = entender('Cancela la de Juan y la de Pedro', CTX);
    expect(r.intenciones.map((i) => [i.id, i.datos.cliente])).toEqual([['citas.cancelaciones', 'Juan Pérez'], ['citas.cancelaciones', 'Pedro Martínez']]);
  });
  it('Juan y Pedro ya pagaron (el primero hereda)', () => {
    const r = entender('Juan y Pedro ya pagaron', CTX);
    expect(r.intenciones.map((i) => [i.id, i.datos.cliente])).toEqual([['ventas.registrar', 'Juan Pérez'], ['ventas.registrar', 'Pedro Martínez']]);
  });
  it('agenda a Juan mañana y que sea con Beto (es una sola orden)', () => {
    const r = entender('Agenda a Juan mañana a las 5 y que sea con Beto', CTX);
    expect(r.intenciones).toHaveLength(1);
    expect(r.intenciones[0]!.datos).toMatchObject({ cliente: 'Juan Pérez', persona: 'Beto', hora: { texto: '17:00' } });
  });
  it('mueve la de Pedro a las 6 y luego dime quién sigue', () => {
    const r = entender('Mueve la de Pedro a las 6 y luego dime quién sigue', CTX);
    expect(r.intenciones.map((i) => i.id)).toEqual(['citas.reagendar', 'hoy.siguiente']);
  });
  it('cancela la de las 5 y pásale el lugar a Pedro', () => {
    const r = entender('Cancela la de las 5 y pásale el lugar a Pedro', CTX);
    expect(r.intenciones.map((i) => [i.id, i.datos.accion])).toEqual([['citas.cancelaciones', 'cancelar'], ['citas.espera', 'avisar']]);
  });
  it('borra la de Miguel Ángel y agéndalo el jueves (el "lo" es Miguel Ángel)', () => {
    const r = entender('Borra la cita de Miguel Ángel y agéndalo el jueves a las 10', CTX);
    expect(r.intenciones.map((i) => [i.id, i.datos.cliente])).toEqual([['citas.cancelaciones', 'Miguel Ángel Torres'], ['citas.agendar', 'Miguel Ángel Torres']]);
  });
  it('tres órdenes: agenda, cancela y quién sigue', () => {
    const r = entender('agenda a juan y cancela la de pedro y dime quien sigue', CTX);
    expect(r.intenciones.map((i) => i.id)).toEqual(['citas.agendar', 'citas.cancelaciones', 'hoy.siguiente']);
  });
  it('"corte y barba" no parte la frase', () => {
    const r = entender('Agenda un corte y barba para Juan a las 4', CTX);
    expect(r.intenciones).toHaveLength(1);
    expect(r.intenciones[0]!.datos.servicio).toBe('Corte + barba');
  });
  it('"cinco y media" no parte la frase', () => {
    const r = entender('Agenda a Pedro a las cinco y media', CTX);
    expect(r.intenciones).toHaveLength(1);
    expect(r.intenciones[0]!.datos.hora?.texto).toBe('17:30');
  });
});

describe('entender: no entendí', () => {
  for (const f of ['¿Va a llover mañana?', 'pon música', 'eh', '', 'cuéntame un chiste']) {
    it(`"${f}" → no_entendi + 3 sugerencias`, () => {
      const r = entender(f, CTX);
      expect(r.ok).toBe(false);
      expect(r.intenciones[0]!.id).toBe('no_entendi');
      expect(r.sugerencias).toHaveLength(3);
      for (const s of r.sugerencias) expect(s).not.toMatch(/[{}]/);
    });
  }
  it('las sugerencias cambian por sección y usan nombres del negocio', () => {
    const r = entender('blablabla', { ...CTX, seccion: 'ventas' });
    expect(r.sugerencias).toContain('¿Cuánto vendió Beto este mes?');
  });
});

describe('entender: genérico por giro', () => {
  it('uñas: "manicurista" y "mesa" salen del vocabulario', () => {
    const ctx: Contexto = {
      ahora: AHORA, personas: ['Lupita', 'Karla'], clientes: ['Sofía Ramírez'], servicios: ['Manicure', 'Uñas acrílicas'],
      vocabulario: { cliente: 'clienta', clientes: 'clientas', persona: 'manicurista', personas: 'manicuristas', lugar: 'mesa', lugares: 'mesas' },
    };
    expect(entender('¿Cuántas mesas tengo ocupadas?', ctx).intenciones[0]!.id).toBe('hoy.lugares');
    expect(entender('¿Qué manicurista vendió más?', ctx).intenciones[0]!.id).toBe('ventas.persona');
    expect(entender('¿Cuántas clientas nuevas tuve?', ctx).intenciones[0]!.id).toBe('clientes.nuevos');
    expect(entender('Agenda a Sofía unas acrílicas el viernes a las 4 con Karla', ctx).intenciones[0]!.datos)
      .toMatchObject({ cliente: 'Sofía Ramírez', servicio: 'Uñas acrílicas', persona: 'Karla', hora: { texto: '16:00' } });
  });
});

describe('normalizar', () => {
  it.each([
    ['Ciento cincuenta y cinco pesos', '155 pesos'],
    ['a las cinco y media', 'a las 5:30'],
    ['cuarto para las seis', '5:45'],
    ['dos mil trescientos', '2300'],
    ['un corte', 'un corte'],
    ['a la una y media', 'a la 1:30'],
    ['¿Cuántas citas tengo hoy?', 'cuantas citas tengo hoy'],
  ])('%s → %s', (a, b) => expect(normalizar(a)).toBe(b));
});
