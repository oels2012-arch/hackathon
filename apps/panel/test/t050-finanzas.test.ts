/**
 * T-050 · Finanzas: gastos realistas de la barbería, utilidad, margen neto, punto de equilibrio y "¿cómo va el negocio?".
 * Datos → consultas → pantalla del asistente (/pro) → voz gratis (/gratis). Lógica de dinero: va con pruebas.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearDatos } from '../src/datos/ejemplo';
import { finanzas, finanzasPorMes, gastosEntre, puntoEquilibrio, rangoFin, rubroPorNombre, ventas } from '../src/datos/consultas';
import { RespuestaCompletaEsquema } from '../src/datos/esquemas';
import { entender, preguntar } from '../src/orbe/catalogo';
import { datosNegocio, DEFINICION_RESPONDER, ejecutarResponder, resumenParaVoz } from '../src/asistente/herramientas';
import { entender as entenderVoz } from '../src/voz/entender';
import { responder as responderVoz } from '../src/voz/respuestas';
import { contextoDemo, planearTodo } from '../src/app/acciones';
import { _reiniciarBase, base } from '../src/escenas/datos';

// Sábado 12 dic 2026, 1:00 pm (igual que las otras pruebas).
const AHORA = new Date(2026, 11, 12, 13, 0, 0);
const d = crearDatos('el-guero-barberia', AHORA);
const u = crearDatos('unas-lupita', AHORA);
const sumaRubros = (xs: { monto: number }[]) => xs.reduce((s, g) => s + g.monto, 0);

describe('gastos de ejemplo', () => {
  it('son deterministas y no cambian de un día a otro (el recibo de noviembre es el mismo)', () => {
    const otro = crearDatos('el-guero-barberia', new Date(2026, 11, 13, 10));
    const nov = (x: typeof d) => x.finanzas!.gastos.filter((g) => g.fecha.getMonth() === 10).map((g) => `${g.rubro}:${g.monto_centavos}`);
    expect(nov(otro)).toEqual(nov(d));
  });
  it('nada pagado en el futuro y hay al menos 3 meses completos', () => {
    expect(d.finanzas!.gastos.every((g) => g.fecha <= AHORA)).toBe(true);
    const meses = new Set(d.finanzas!.gastos.map((g) => g.fecha.getMonth()));
    expect([8, 9, 10, 11].every((m) => meses.has(m))).toBe(true);
  });
  it('un mes completo es coherente con una barbería mexicana (margen 20–45 %)', () => {
    const f = finanzas(d, 'mes_pasado', AHORA);
    const rubros = f.por_rubro.map((g) => g.rubro);
    for (const r of ['Renta del local', 'Comisiones de los barberos', 'IMSS y cuotas', 'Internet y teléfono', 'Software y suscripciones', 'Contador',
      'Luz (CFE)', 'Agua', 'Gas', 'Insumos', 'Limpieza', 'Mantenimiento', 'Publicidad en redes', 'Comisión de la terminal']) expect(rubros).toContain(r);
    expect(f.margen!).toBeGreaterThan(20);
    expect(f.margen!).toBeLessThan(45);
    // Comisiones = 45 % de lo que cobran Toño y Memo; terminal = 3.5 % del 60 % con tarjeta.
    const r = rangoFin('mes_pasado', AHORA);
    const conComision = d.personas.filter((p) => p.nombre !== 'Beto').map((p) => p.id);
    const deEllos = d.citas.filter((c) => c.estado === 'atendida' && c.inicio >= r.desde && c.fin <= r.hasta && conComision.includes(c.persona_id))
      .reduce((s, c) => s + d.servicios.find((x) => x.id === c.servicio_id)!.precio_centavos, 0);
    expect(f.por_rubro.find((g) => g.rubro === 'Comisiones de los barberos')!.monto).toBe(Math.round((deEllos * 0.45) / 100) * 100);
    expect(f.por_rubro.find((g) => g.rubro === 'Comisión de la terminal')!.monto).toBe(Math.round((f.ventas * 0.6 * 0.035) / 100) * 100);
  });
});

describe('consultas de finanzas', () => {
  it('utilidad = ventas − gastos; fijos + operación = gastos; margen = utilidad / ventas', () => {
    for (const p of ['mes', 'mes_pasado', 'ultimos_30', 'semana'] as const) {
      const f = finanzas(d, p, AHORA);
      if (p !== 'ultimos_30') expect(f.ventas).toBe(ventas(d, p, AHORA).total);
      expect(f.gastos).toBe(sumaRubros(f.por_rubro));
      expect(f.fijos + f.operacion).toBe(f.gastos);
      expect(f.utilidad).toBe(f.ventas - f.gastos);
      expect(f.margen).toBeCloseTo((f.utilidad / f.ventas) * 100, 0);
    }
    expect(finanzas(d, 'mes', AHORA).ventas).toBe(ventas(d, 'mes', AHORA).total);
  });
  it('gasto más alto y comparativo vs. el mes anterior', () => {
    const f = finanzas(d, 'mes_pasado', AHORA);
    expect(f.mas_alto!.monto).toBe(Math.max(...f.por_rubro.map((g) => g.monto)));
    const r = rangoFin('mes_pasado', AHORA);
    expect(f.anterior.gastos).toBe(sumaRubros(gastosEntre(d, r.desdeAnt, r.hastaAnt)));
    expect(['sube', 'baja', 'igual']).toContain(f.tendencia);
  });
  it('punto de equilibrio: con esas ventas al mes, la utilidad del mes pasado sería ~0', () => {
    const pe = puntoEquilibrio(d, AHORA);
    const f = finanzas(d, 'mes_pasado', AHORA);
    const fijosPuros = f.por_rubro.filter((g) => !g.variable).reduce((s, g) => s + g.monto, 0);
    const variablePorPeso = (f.gastos - fijosPuros) / f.ventas;
    expect(Math.abs(pe.mensual - pe.mensual * variablePorPeso - fijosPuros)).toBeLessThan(200);
    expect(pe.mensual).toBeLessThan(f.ventas);
    expect(pe.servicios).toBeGreaterThan(100);
  });
  it('"luz", "la renta", "cuánto les pago a los barberos" → el rubro', () => {
    expect(rubroPorNombre(d, '¿Cuánto gasté en luz?')).toBe('Luz (CFE)');
    expect(rubroPorNombre(d, 'la renta')).toBe('Renta del local');
    expect(rubroPorNombre(d, 'cuánto les pago a los barberos')).toBe('Comisiones de los barberos');
    expect(rubroPorNombre(d, 'navajas')).toBe('Insumos');
    expect(rubroPorNombre(d, 'cómo va el negocio')).toBeUndefined();
  });
  it('mes por mes: 3 meses + el actual', () => {
    const m = finanzasPorMes(d, AHORA);
    expect(m.map((x) => x.etiqueta)).toEqual(['sep', 'oct', 'nov', 'dic']);
    expect(m[3]!.actual).toBe(true);
    expect(m[2]!.utilidad).toBe(finanzas(d, 'mes_pasado', AHORA).utilidad);
  });
});

describe('/pro: lo que el asistente pone en pantalla', () => {
  it('"¿Cuál es mi margen neto este mes?" → cifra en % (nunca "no puedo")', () => {
    expect(entender('¿Cuál es mi margen neto este mes?', d, AHORA)).toMatchObject({ consulta: 'margen', periodo_fin: 'mes' });
    const r = preguntar('¿Cuál es mi margen neto este mes?', d, AHORA);
    expect(r.tipo).toBe('cifra');
    expect(r.tipo === 'cifra' && r.datos.unidad).toBe('porcentaje');
    expect(r.tipo === 'cifra' && r.datos.valor).toBe(finanzas(d, 'mes', AHORA).margen);
    expect(JSON.parse(resumenParaVoz(r)).valor).toMatch(/%$/);
  });
  it('"¿Cuánto gasté en luz?" → cifra del recibo de luz', () => {
    expect(entender('¿Cuánto gasté en luz?', d, AHORA)).toMatchObject({ consulta: 'gastos', rubro: 'Luz (CFE)' });
    const r = preguntar('¿Cuánto gasté en luz?', d, AHORA);
    const luz = finanzas(d, 'mes', AHORA).por_rubro.find((g) => g.rubro === 'Luz (CFE)')!.monto;
    expect(r.tipo === 'cifra' && r.datos.valor).toBe(luz);
  });
  it('"¿Cómo va el negocio en el último mes?" → últimos 30 días: utilidad mes por mes + todo para la voz', () => {
    expect(entender('¿Cómo va el negocio en el último mes?', d, AHORA)).toMatchObject({ consulta: 'resumen_negocio', periodo_fin: 'ultimos_30' });
    const r = preguntar('¿Cómo va el negocio en el último mes?', d, AHORA);
    expect(r.tipo).toBe('grafica');
    const f = finanzas(d, 'ultimos_30', AHORA);
    expect(r.tipo === 'grafica' && r.datos.destacado?.valor).toBe(f.utilidad);
    expect(r.voz).toMatchObject({ periodo: 'en los últimos 30 días', margen_neto: expect.stringMatching(/%$/) });
  });
  it('gastos por rubro: barras; utilidad: vendido → gastos → lo que queda', () => {
    const g = preguntar('¿Cuánto gasté este mes?', d, AHORA);
    expect(g.tipo === 'grafica' && g.datos.destacado?.valor).toBe(finanzas(d, 'mes', AHORA).gastos);
    const ut = preguntar('¿Cuánto me queda de ganancia el mes pasado?', d, AHORA);
    expect(ut.tipo === 'grafica' && ut.datos.puntos.map((p) => p.etiqueta)).toEqual(['Vendiste', 'Gastos fijos', 'Operación', 'Te queda']);
  });
  it('no confunde lo de siempre', () => {
    expect(entender('¿Cuánto cuesta un corte?', d, AHORA).consulta).toBe('servicios');
    expect(entender('¿Cuánto vendí este mes?', d, AHORA).consulta).toBe('ventas_total');
    expect(entender('¿A qué hora sale Memo?', d, AHORA).consulta).not.toBe('gastos');
    expect(entender('Dame un resumen', d, AHORA).consulta).toBe('resumen');
  });
  it('herramienta: consultas nuevas válidas en los dos negocios y con periodo', () => {
    const props = DEFINICION_RESPONDER.properties as unknown as Record<string, { enum?: readonly string[] }>;
    for (const c of ['gastos', 'margen', 'utilidad', 'resumen_negocio', 'punto_equilibrio']) expect(props.consulta!.enum).toContain(c);
    expect(props.periodo!.enum).toContain('ultimos_30');
    for (const x of [d, u]) for (const consulta of ['gastos', 'margen', 'utilidad', 'resumen_negocio', 'punto_equilibrio'] as const) {
      for (const periodo of ['mes', 'mes_pasado', 'ultimos_30'] as const) {
        const r = ejecutarResponder({ consulta, periodo }, x, AHORA);
        expect(RespuestaCompletaEsquema.safeParse(r).success, `${consulta} ${periodo}`).toBe(true);
        expect(resumenParaVoz(r)).not.toMatch(/\d{5,}/);
      }
    }
    const luz = ejecutarResponder({ consulta: 'gastos', gasto: 'luz', periodo: 'mes_pasado' }, d, AHORA);
    expect(luz.titulo).toContain('Luz');
  });
  it('datos_negocio ya trae las finanzas', () => {
    const r = JSON.parse(datosNegocio(d, AHORA));
    expect(r.finanzas.este_mes.margen_neto).toMatch(/%$/);
    expect(r.finanzas.gastos_mes_pasado.length).toBeGreaterThan(10);
    expect(r.finanzas.punto_de_equilibrio).toMatch(/al mes/);
    expect(JSON.stringify(r)).not.toMatch(/\d{5,}/);
  });
});

describe('/gratis: finanzas con voz', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
  afterAll(() => { vi.useRealTimers(); });
  beforeEach(() => { _reiniciarBase(); base(); });
  const pesos = (c: number) => new Intl.NumberFormat('es-MX').format(Math.round(c / 100));
  const correr = (t: string) => {
    const e = entenderVoz(t, contextoDemo('hoy'));
    const p = planearTodo(e, { plan: 'gratis' })[0]!;
    return { e, p, texto: responderVoz(p.intencion, p.hechos, contextoDemo().vocabulario).texto };
  };
  it('"¿Cuál es mi margen neto este mes?"', () => {
    const { d: b, ahora } = base();
    const f = finanzas(b, 'mes', ahora);
    const { p, texto } = correr('¿Cuál es mi margen neto este mes?');
    expect(p.escena).toBe('ventas.persona');
    expect(texto).toBe(`¡Va! Este mes tu margen es de ${Math.round(f.margen!)} por ciento. Te quedan ${pesos(f.utilidad)} pesos de ganancia.`);
  });
  it('"¿Cuánto gasté en luz?"', () => {
    const { d: b, ahora } = base();
    const luz = finanzas(b, 'mes', ahora).por_rubro.find((g) => g.rubro === 'Luz (CFE)')!.monto;
    expect(correr('¿Cuánto gasté en luz?').texto).toBe(`¡Va! Este mes llevas ${pesos(luz)} pesos de gastos en luz.`);
  });
  it('"¿Cómo va el negocio en el último mes?"', () => {
    const { d: b, ahora } = base();
    const f = finanzas(b, 'ultimos_30', ahora);
    expect(correr('¿Cómo va el negocio en el último mes?').texto)
      .toBe(`¡Va! En el último mes vendiste ${pesos(f.ventas)} pesos y gastaste ${pesos(f.gastos)} pesos. Te quedan ${pesos(f.utilidad)} pesos de ganancia.`);
  });
  it('sigue entendiendo ventas', () => {
    expect(correr('¿Cuánto vendí este mes?').texto).toMatch(/^¡Va! Este mes llevas [\d,]+ pesos\./);
  });
});
