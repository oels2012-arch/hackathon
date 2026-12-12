/** T-031 · Lógica crítica: lo que se oye → la orden → el cambio en los datos (y lo que la escena anima). */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { contextoDemo, esDePaga, ocuparLugar, planear, planearTodo, propuestaPara, type Paso } from '../src/app/acciones';
import { _vaciarAlmacen } from '../src/datos/almacen';
import { _reiniciarBase, base, ejemplo, type DatosAgendar, type DatosLista, type DatosLocal, type DatosRegistrar, type DatosReagendar } from '../src/escenas/datos';

// Miércoles 9 dic 2026, 3:00 pm: el negocio está abierto.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });

const oir = (t: string, plan: 'gratis' | 'pro' = 'gratis'): Paso[] => planearTodo(entender(t, contextoDemo('hoy')), { plan });

beforeEach(() => { _vaciarAlmacen(); _reiniciarBase(); base(); });

describe('la demo arranca con los tres colores del mapa', () => {
  it('uno atendiendo, uno con cita pronto (≤ 30 min) y uno libre', () => {
    const estados = ejemplo.local().lugares.map((l) => l.estado);
    expect(estados).toEqual(['ocupado', 'reservado', 'libre']);
  });
});

describe('cancelar', () => {
  it('cancela la cita, el lugar pasa de amarillo a verde y se ofrece la lista de espera', () => {
    const [p] = oir('Cancela la de las 3:20');
    expect(p!.escena).toBe('hoy.lugares');
    const d = p!.datos as DatosLocal;
    const antes = d.lugares.find((l) => l.id === d.cambio!.id)!;
    expect(antes.estado).toBe('reservado');
    expect(d.cambio!.a).toBe('libre');
    expect(p!.cambio?.despues).toBe('Cancelada');
    expect(p!.liberado).toBeDefined();
    // De verdad quedó libre en los datos.
    expect(ejemplo.local().lugares.find((l) => l.id === d.cambio!.id)!.estado).toBe('libre');
  });

  it('el lugar liberado se le ofrece a quien más lleva esperando; "sí" le da la cita', () => {
    const [p] = oir('Cancela la de las 3:20');
    const o = propuestaPara(p!.liberado!)!;
    expect(o).not.toBeNull();
    const antes = ejemplo.espera().total;
    ocuparLugar(o);
    expect(ejemplo.espera().total).toBe(antes - 1);
    expect(ejemplo.local().lugares.find((l) => l.persona === o.persona)!.estado).toBe('reservado');
  });

  it('deshacer regresa la cita', () => {
    const [p] = oir('Cancela la de las 3:20');
    p!.deshacer!();
    expect(ejemplo.local().lugares.map((l) => l.estado)).toEqual(['ocupado', 'reservado', 'libre']);
  });

  it('preguntar cuántas cancelaron no cancela nada', () => {
    const antes = base().d.citas.filter((c) => c.estado === 'cancelada').length;
    const [p] = oir('¿Cuántas citas me cancelaron?');
    expect(p!.escena).toBe('citas.cancelaciones');
    expect(p!.cambio).toBeUndefined();
    expect(base().d.citas.filter((c) => c.estado === 'cancelada').length).toBe(antes);
  });
});

describe('agendar', () => {
  it('agrega la cita mañana a las 5 con la persona pedida y la escena la anima', () => {
    const { d } = base();
    const n = d.citas.length;
    const [p] = oir(`Agenda a Juan mañana a las 5 con ${d.personas[0]!.nombre}`);
    expect(p!.escena).toBe('citas.agendar');
    const x = p!.datos as DatosAgendar;
    expect(x.nueva.ini).toBe(17 * 60);
    expect(x.nueva.persona).toBe(0);
    expect(x.nueva.cuando).toBe('mañana');
    expect(d.citas.length).toBe(n + 1);
    expect(p!.cambio?.que).toContain('Juan');
  });

  it('sin hora no inventa: pregunta', () => {
    const n = base().d.citas.length;
    const [p] = oir('Agenda a Juan');
    expect(p!.cambio).toBeUndefined();
    expect(base().d.citas.length).toBe(n);
  });
});

describe('reagendar', () => {
  it('mueve la cita de las 3:20 a las 6', () => {
    const [p] = oir('Mueve la de las 3:20 a las 6');
    expect(p!.escena).toBe('citas.reagendar');
    const x = p!.datos as DatosReagendar;
    expect(x.mover.ini).toBe(15 * 60 + 20);
    expect(x.a.ini).toBe(18 * 60);
    const movida = base().d.citas.find((c) => c.inicio.getHours() * 60 + c.inicio.getMinutes() === x.a.ini && c.estado === 'confirmada');
    expect(movida).toBeDefined();
  });
});

describe('registrar venta', () => {
  it('suma el monto a lo vendido hoy (T-054: después del sí)', () => {
    const antes = ejemplo.resumen().vendido;
    const [propuesta] = oir('Juan ya pagó 150 pesos');
    expect(propuesta!.escena).toBe('ventas.registrar');
    expect(ejemplo.resumen().vendido).toBe(antes);
    const [p] = oir('sí');
    expect(p!.escena).toBe('ventas.registrar');
    expect((p!.datos as DatosRegistrar).monto).toBe(15000);
    expect(ejemplo.resumen().vendido).toBe(antes + 15000);
    p!.deshacer!();
    expect(ejemplo.resumen().vendido).toBe(antes);
  });
});

describe('lista de espera', () => {
  it('anota al cliente y su fila entra arriba marcada', () => {
    const antes = ejemplo.espera().total;
    const [p] = oir('Anota a Santiago Mendoza en la lista de espera');
    expect(p!.escena).toBe('citas.espera');
    const x = p!.datos as DatosLista;
    expect(x.total).toBe(antes + 1);
    expect(x.filas[0]!.titulo).toBe('Santiago Mendoza');
    expect(x.filas[0]!.marca).toBe('bien');
  });
});

describe('varias órdenes en una frase', () => {
  it('cada orden es su propio paso', () => {
    const pasos = oir('Cancela la de las 3:20 y anota a Santiago Mendoza en la lista de espera');
    expect(pasos.map((p) => p.escena)).toEqual(['hoy.lugares', 'citas.espera']);
    expect(pasos.every((p) => p.cambio)).toBe(true);
  });
});

describe('consultas', () => {
  it('¿cómo está mi semana? → calendario de la semana con el día más lleno', () => {
    const [p] = oir('¿Cómo está mi semana?');
    expect(p!.escena).toBe('citas.semana');
    expect(p!.hechos.total).toBeGreaterThan(0);
    expect(p!.cambio).toBeUndefined();
  });
});

describe('lo de paga', () => {
  it('preguntas de análisis son de Pro', () => {
    expect(esDePaga('¿Por qué bajaron mis ventas el martes?')).toBe(true);
    expect(esDePaga('¿A quién le debo mandar promo? recomiéndame')).toBe(true);
    expect(esDePaga('¿Cuántas citas tengo hoy?')).toBe(false);
    // Lo que el panel revisa es la frase ya normalizada de entender().
    expect(esDePaga(entender('¿Por qué bajaron mis ventas el martes?', contextoDemo()).normal)).toBe(true);
    expect(esDePaga(entender('¿Cuánto vendí esta semana?', contextoDemo()).normal)).toBe(false);
  });

  it('Conexiones (Pendiente 8): en cualquier plan, "Próximamente" con las dos ventanas (sin paywall)', () => {
    expect(oir('Conecta mi WhatsApp')[0]!.paga).toBeUndefined();
    expect(oir('Conecta mi WhatsApp')[0]!.abrir).toBe('proximamente');
    expect(oir('Conecta mi WhatsApp', 'pro')[0]!.abrir).toBe('proximamente');
  });

  it('el alma del asistente es de paga', () => {
    expect(planear(entender('Abre el alma del asistente', contextoDemo()).intenciones[0]!).paga).toBeDefined();
  });
});
