/**
 * T-054 · Configurar y registrar desde el panel (lógica crítica: dinero y datos del negocio).
 * Un cambio se propone, se confirma con el sí, se ve en TODAS las consultas y se puede deshacer.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { contextoDemo, planearTodo, type Paso } from '../src/app/acciones';
import { _reiniciarBase, base, ejemplo } from '../src/escenas/datos';
import { _diario, _vaciarAlmacen, confirmarPropuesta, estadoAlmacen, guardar, propuestaActual } from '../src/datos/almacen';
import { horario, servicios, ventas } from '../src/datos/consultas';
import { ejecutarResponder } from '../src/asistente/herramientas';
import { ejecutarConfig } from '../src/asistente/herramientasConfig';

// Miércoles 9 dic 2026, 3:00 pm: el negocio está abierto.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });

const oir = (t: string): Paso[] => planearTodo(entender(t, contextoDemo('config')), { plan: 'gratis' });
const corte = () => base().d.servicios.find((s) => s.nombre === 'Corte')!;

beforeEach(() => { _vaciarAlmacen(); _reiniciarBase(); base(); });

describe('entender: órdenes de configuración', () => {
  const ctx = () => contextoDemo('config');
  const una = (t: string) => entender(t, ctx()).intenciones[0]!;
  it('precio', () => {
    for (const t of ['Cambia el corte a 180', 'Sube el precio del corte a 180 pesos', 'Ponle 180 al corte', 'El corte ahora cuesta 180']) {
      const i = una(t);
      expect(i.id, t).toBe('config.inicio');
      expect(i.datos.accion, t).toBe('precio');
      expect(i.datos.servicio, t).toBe('Corte');
      expect(i.datos.monto, t).toBe(180);
    }
  });
  it('servicio nuevo y quitar servicio', () => {
    const a = una('Agrega un servicio de mascarilla a 120 pesos de 20 minutos');
    expect([a.id, a.datos.accion, a.datos.nombre, a.datos.monto, a.datos.minutos]).toEqual(['config.inicio', 'agregar_servicio', 'Mascarilla', 120, 20]);
    const q = una('Quita las cejas de mis servicios');
    expect([q.id, q.datos.accion, q.datos.servicio]).toEqual(['config.inicio', 'quitar_servicio', 'Cejas']);
  });
  it('horario por día', () => {
    const h = una('El sábado abro de 9 a 3');
    expect([h.id, h.datos.accion, h.datos.diaSemana, h.datos.abre?.h, h.datos.cierra?.h]).toEqual(['config.inicio', 'horario', 6, 9, 15]);
    const c = una('Los domingos no abrimos');
    expect([c.id, c.datos.accion, c.datos.diaSemana, c.datos.cerrado]).toEqual(['config.inicio', 'horario', 0, true]);
  });
  it('equipo', () => {
    const a = una('Agrega a Lalo al equipo de 11 a 7');
    expect([a.id, a.datos.accion, a.datos.nombre, a.datos.abre?.h, a.datos.cierra?.h]).toEqual(['config.inicio', 'agregar_persona', 'Lalo', 11, 19]);
    const q = una('Quita a Memo del equipo');
    expect([q.id, q.datos.accion, q.datos.persona]).toEqual(['config.inicio', 'quitar_persona', 'Memo']);
  });
  it('mi negocio (el valor tal cual)', () => {
    const t = una('El teléfono es 55 9876 5432');
    expect([t.id, t.datos.accion, t.datos.campo, t.datos.valor]).toEqual(['config.inicio', 'negocio', 'telefono', '55 9876 5432']);
  });
  it('venta con varios servicios y método', () => {
    const v = una('Registra un corte y cejas con Toño en tarjeta');
    expect([v.id, v.datos.servicios, v.datos.persona, v.datos.metodo]).toEqual(['ventas.registrar', ['Corte', 'Cejas'], 'Toño', 'tarjeta']);
  });
  it('"sí" y "no" solo cuentan si hay algo pendiente', () => {
    expect(entender('sí', ctx()).ok).toBe(false);
    oir('Cambia el corte a 180');
    expect(entender('Sí, cámbialo', contextoDemo('config')).intenciones[0]!.datos.accion).toBe('confirmar');
    expect(entender('No, mejor no', contextoDemo('config')).intenciones[0]!.datos.accion).toBe('descartar');
  });
});

describe('cambiar un precio', () => {
  it('primero pregunta; nada cambia sin el sí', () => {
    const [p] = oir('Cambia el corte a 180');
    expect(p!.escena).toBe('config.inicio');
    expect(p!.hechos.dicho).toBe('¿Cambio Corte de $150 a $180?');
    expect(p!.cambio).toBeUndefined();
    expect(corte().precio_centavos).toBe(15000);
    expect(propuestaActual()?.cambio).toMatchObject({ tipo: 'precio', centavos: 18000 });
  });

  it('con el sí: se refleja en las consultas, en la venta sugerida y en el histórico; deshacer lo revierte', () => {
    const { d, ahora } = base();
    const vendidoHoy = ventas(d, 'hoy', ahora).total;
    const vendidoMes = ventas(d, 'mes', ahora).total;
    oir('Cambia el corte a 180');
    const [p] = oir('sí');
    expect(p!.cambio).toEqual({ que: 'Precio · Corte', antes: '$150', despues: '$180' });
    expect(p!.hechos.dicho).toBe('Listo: Corte ahora cuesta $180.');
    expect(corte().precio_centavos).toBe(18000);
    // La consulta de servicios (pantalla y asistente) ya dice $180.
    expect(servicios(d, ahora).find((s) => s.nombre === 'Corte')!.precio).toBe(18000);
    const r = ejecutarResponder({ consulta: 'servicios', servicio: 'corte' }, d, ahora);
    expect(JSON.stringify(r)).toContain('180');
    // Lo ya vendido NO cambia (se cobró al precio de antes).
    expect(ventas(d, 'hoy', ahora).total).toBe(vendidoHoy);
    expect(ventas(d, 'mes', ahora).total).toBe(vendidoMes);
    // La venta sugerida usa el precio nuevo.
    const [v] = oir('Registra un corte con Toño');
    expect((propuestaActual()!.cambio as { monto_centavos: number }).monto_centavos).toBe(18000);
    expect(v!.hechos.dicho).toContain('$180');
    // Deshacer.
    p!.deshacer!();
    expect(corte().precio_centavos).toBe(15000);
    expect(ventas(d, 'mes', ahora).total).toBe(vendidoMes);
  });

  it('"no" lo descarta', () => {
    oir('Cambia el corte a 180');
    const [p] = oir('no');
    expect(p!.hechos.dicho).toBe('Va, no cambio nada.');
    expect(propuestaActual()).toBeNull();
    expect(corte().precio_centavos).toBe(15000);
  });
});

describe('registrar una venta', () => {
  it('se suma a lo de hoy ("¿cuánto llevo hoy?") y deshacer la quita', () => {
    const { d, ahora } = base();
    const antes = ejemplo.resumen().vendido;
    const totalHoy = ventas(d, 'hoy', ahora).total;
    const [p] = oir('Juan ya pagó 150 pesos');
    expect(p!.escena).toBe('ventas.registrar');
    expect(ejemplo.resumen().vendido).toBe(antes); // todavía no: falta el sí
    const [ok] = oir('sí');
    expect(ok!.escena).toBe('ventas.registrar');
    expect((ok!.datos as { monto: number }).monto).toBe(15000);
    expect(ejemplo.resumen().vendido).toBe(antes + 15000);
    expect(ventas(d, 'hoy', ahora).total).toBe(totalHoy + 15000);
    // "¿Cuánto llevo hoy?" (panel gratis) dice el total nuevo.
    const [hoy] = oir('¿Cuánto llevo hoy?');
    expect(hoy!.hechos.vendido).toBe((antes + 15000) / 100);
    // Y el asistente de Pro también.
    const r = ejecutarResponder({ consulta: 'ventas', periodo: 'hoy' }, d, ahora);
    expect(r.tipo === 'cifra' && r.datos.valor).toBe(totalHoy + 15000);
    ok!.deshacer!();
    expect(ejemplo.resumen().vendido).toBe(antes);
  });

  it('monto sugerido = suma de los precios; por persona y por servicio', () => {
    const { d, ahora } = base();
    const toño = d.personas.find((x) => x.nombre === 'Toño')!;
    const antesToño = ventas(d, 'hoy', ahora).por_persona.find((x) => x.etiqueta === 'Toño')?.valor ?? 0;
    oir('Registra un corte y cejas con Toño en tarjeta');
    expect(propuestaActual()!.cambio).toMatchObject({ tipo: 'venta', monto_centavos: 20000, metodo: 'tarjeta', persona_id: toño.id });
    confirmarPropuesta(d, ahora);
    expect(ventas(d, 'hoy', ahora).por_persona.find((x) => x.etiqueta === 'Toño')!.valor).toBe(antesToño + 20000);
  });
});

describe('horario, equipo y negocio', () => {
  it('horario del sábado: la consulta lo dice; deshacer lo regresa', () => {
    const { d, ahora } = base();
    oir('El sábado abro de 9 a 3');
    const [p] = oir('sí');
    expect(d.horarioDias?.[6]).toEqual([9, 15]);
    expect(horario(d, ahora).distintos).toEqual([{ dia: 6, abre: 9, cierra: 15 }]);
    expect(JSON.stringify(ejecutarResponder({ consulta: 'horario' }, d, ahora))).toContain('sábado de 9');
    p!.deshacer!();
    expect(horario(d, ahora).distintos).toEqual([]);
  });

  it('agregar y quitar persona', () => {
    const { d } = base();
    oir('Agrega a Lalo al equipo de 11 a 7');
    oir('sí');
    expect(d.personas.map((p) => p.nombre)).toContain('Lalo');
    expect(d.turnos?.Lalo).toEqual([11, 19]);
    oir('Quita a Memo del equipo');
    const [q] = oir('sí');
    expect(d.personas.map((p) => p.nombre)).not.toContain('Memo');
    q!.deshacer!();
    expect(d.personas.map((p) => p.nombre)).toContain('Memo');
  });

  it('el cambio sobrevive a volver a armar el negocio (sessionStorage)', () => {
    const { d, ahora } = base();
    guardar(d, { tipo: 'negocio', campo: 'telefono', valor: '55 0000 1111' }, ahora);
    guardar(d, { tipo: 'precio', servicio_id: 's1', centavos: 19000 }, ahora);
    expect(_diario()).toHaveLength(2);
    _reiniciarBase();
    const nuevo = base().d;
    expect(nuevo).not.toBe(d);
    expect(nuevo.local?.telefono).toBe('55 0000 1111');
    expect(nuevo.servicios.find((s) => s.id === 's1')!.precio_centavos).toBe(19000);
  });
});

describe('herramientas del asistente (Pro): confirman antes de guardar', () => {
  it('sin confirmado solo propone; con confirmado guarda una sola vez', () => {
    const { d, ahora } = base();
    const a = ejecutarConfig('cambiar_precio', { servicio: 'corte', precio: 200 });
    expect(a.guardado).toBe(false);
    expect(a.texto).toContain('¿Cambio Corte de $150 a $200?');
    expect(corte().precio_centavos).toBe(15000);
    const b = ejecutarConfig('cambiar_precio', { servicio: 'corte', precio: 200, confirmado: true });
    expect(b.guardado).toBe(true);
    expect(corte().precio_centavos).toBe(20000);
    // Si el panel ya lo guardó con el "sí" que oyó, la herramienta no lo guarda otra vez.
    const c = ejecutarConfig('cambiar_precio', { servicio: 'corte', precio: 200, confirmado: true });
    expect(c.guardado).toBe(false);
    expect(_diario()).toHaveLength(1);
    void d; void ahora;
  });

  it('registrar_venta confirmado suma a hoy una sola vez', () => {
    const { d, ahora } = base();
    const antes = ventas(d, 'hoy', ahora).total;
    ejecutarConfig('registrar_venta', { servicio: 'corte', persona: 'Beto' });
    expect(ventas(d, 'hoy', ahora).total).toBe(antes);
    ejecutarConfig('registrar_venta', { servicio: 'corte', persona: 'Beto', confirmado: true });
    ejecutarConfig('registrar_venta', { servicio: 'corte', persona: 'Beto', confirmado: true });
    expect(ventas(d, 'hoy', ahora).total).toBe(antes + 15000);
    expect(estadoAlmacen().propuesta).toBeNull();
  });
});
