/**
 * T-044 · El asistente contesta todo con datos creíbles.
 * Lógica crítica: dinero (ayer, mes ≠ semana, ticket), datos de clientes (el más fiel con visitas razonables) y el resaltado.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { crearDatos, esDePaso, inicioDelDia, sumarDias } from '../src/datos/ejemplo';
import { clientes, ventas, ventasDeUnDia } from '../src/datos/consultas';
import { RespuestaCompletaEsquema } from '../src/datos/esquemas';
import { CONSULTAS_ASISTENTE, datosNegocio, ejecutarResponder, resumenParaVoz, type ParamsResponder } from '../src/asistente/herramientas';
import { entender, preguntar } from '../src/orbe/catalogo';
import { Columnas } from '../src/graficas/Columnas';
import { dinero } from '../src/palabras';

// Sábado 12 dic 2026, 1 pm.
const AHORA = new Date(2026, 11, 12, 13, 0);
const d = crearDatos('el-guero-barberia', AHORA);
const u = crearDatos('unas-lupita', AHORA);
const AYER = sumarDias(inicioDelDia(AHORA), -1);

describe('datos de ejemplo creíbles', () => {
  it('entre 120 y 180 clientes, 3 barberos y 6–8 servicios con precio', () => {
    expect(d.clientes.length).toBeGreaterThanOrEqual(120);
    expect(d.clientes.length).toBeLessThanOrEqual(180);
    expect(d.personas.map((p) => p.nombre)).toEqual(['Beto', 'Toño', 'Memo']);
    expect(d.servicios.length).toBeGreaterThanOrEqual(6);
    expect(d.servicios.length).toBeLessThanOrEqual(8);
    for (const s of d.servicios) expect(s.precio_centavos).toBeGreaterThan(0);
  });
  it('el cliente más fiel tiene visitas razonables (12–30 en 3 meses), no ~200', () => {
    const top = clientes(d, AHORA).frecuentes[0]!;
    expect(top.visitas).toBeGreaterThanOrEqual(12);
    expect(top.visitas).toBeLessThanOrEqual(30);
    expect(esDePaso(top.id)).toBe(false);
  });
  it('ventas diarias realistas: un día abierto vende entre $1,000 y $9,000; el sábado más que el lunes', () => {
    const porDow = new Map<number, number[]>();
    for (let i = 1; i <= 56; i++) {
      const dia = sumarDias(inicioDelDia(AHORA), -i);
      if (!d.dias.includes(dia.getDay())) continue;
      const t = ventasDeUnDia(d, dia, AHORA).total;
      expect(t).toBeGreaterThan(100000);
      expect(t).toBeLessThan(900000);
      porDow.set(dia.getDay(), [...(porDow.get(dia.getDay()) ?? []), t]);
    }
    const prom = (dow: number) => porDow.get(dow)!.reduce((a, b) => a + b, 0) / porDow.get(dow)!.length;
    expect(prom(6)).toBeGreaterThan(prom(1));
  });
  it('hay cancelaciones, no-shows, lista de espera y citas de mañana en adelante', () => {
    expect(d.citas.some((c) => c.estado === 'cancelada')).toBe(true);
    expect(d.citas.some((c) => c.estado === 'no_vino')).toBe(true);
    expect(d.espera.length).toBeGreaterThanOrEqual(4);
    expect(d.citas.some((c) => c.estado === 'confirmada' && c.inicio > sumarDias(inicioDelDia(AHORA), 1))).toBe(true);
  });
  it('siempre salen iguales para el mismo día (semilla fija)', () => {
    const otra = crearDatos('el-guero-barberia', AHORA);
    expect(otra.citas.length).toBe(d.citas.length);
    expect(ventas(otra, 'mes', AHORA).total).toBe(ventas(d, 'mes', AHORA).total);
  });
});

describe('periodos: ayer y "este mes" ≠ "esta semana"', () => {
  it('"este mes" da la cifra del mes (más que la de la semana a mitad de mes)', () => {
    const mes = ventas(d, 'mes', AHORA).total;
    const semana = ventas(d, 'semana', AHORA).total;
    expect(mes).toBeGreaterThan(semana);
    const r = preguntar('¿Cuánto vendí este mes?', d, AHORA);
    expect(r.tipo === 'cifra' && r.datos.valor).toBe(mes);
  });
  it('"¿cuánto vendí ayer?" → la semana con ayer resaltado y la cifra grande de ayer', () => {
    expect(entender('¿Cuánto vendí ayer?', d, AHORA)).toMatchObject({ consulta: 'ventas_dia', dia: -1 });
    const r = preguntar('¿Cuánto vendí ayer?', d, AHORA);
    expect(r.tipo).toBe('grafica');
    if (r.tipo !== 'grafica') return;
    const total = ventasDeUnDia(d, AYER, AHORA).total;
    expect(r.datos.destacado?.valor).toBe(total);
    const encendidos = r.datos.puntos.filter((p) => p.resaltar);
    expect(encendidos).toHaveLength(1);
    expect(r.datos.puntos[r.datos.puntos.length - 1]).toEqual({ etiqueta: 'vie', valor: total, resaltar: true });
    expect(r.datos.puntos.length).toBe(6);
  });
  it('el asistente: periodo "ayer", dia -1 y dia_semana "viernes" dan lo mismo un sábado', () => {
    const a = ejecutarResponder({ consulta: 'ventas', periodo: 'ayer' }, d, AHORA);
    const b = ejecutarResponder({ consulta: 'ventas', dia: -1 }, d, AHORA);
    const c = ejecutarResponder({ consulta: 'ventas', dia_semana: 'viernes' }, d, AHORA);
    expect(b).toEqual(a);
    expect(c.tipo === 'grafica' && c.datos.destacado?.valor).toBe(a.tipo === 'grafica' && a.datos.destacado?.valor);
    expect(JSON.parse(resumenParaVoz(a)).valor).toBe(dinero(ventasDeUnDia(d, AYER, AHORA).total));
  });
  it('un lunes, "ayer" (domingo) dice que no abrió, sin inventar', () => {
    const lunes = new Date(2026, 11, 14, 12, 0);
    const r = preguntar('¿Cuánto vendí ayer?', crearDatos('el-guero-barberia', lunes), lunes);
    expect(r.frase).toMatch(/no abriste/);
    expect(r.tipo === 'grafica' && r.datos.destacado?.valor).toBe(0);
  });
  it('"¿cuánto vendí el viernes?" resalta el viernes', () => {
    const r = preguntar('¿Cuánto vendí el viernes?', d, AHORA);
    expect(r.tipo === 'grafica' && r.datos.puntos.find((p) => p.resaltar)?.etiqueta).toBe('vie');
  });
});

describe('el resaltado se pinta', () => {
  it('Columnas: el punto resaltado va encendido (es-foco) y ninguno como "el más alto"', () => {
    const html = renderToStaticMarkup(createElement(Columnas, { puntos: [{ etiqueta: 'jue', valor: 900 }, { etiqueta: 'vie', valor: 500, resaltar: true }], unidad: 'dinero', titulo: 't' }));
    expect(html).toContain('columnas--foco');
    expect((html.match(/es-foco/g) ?? []).length).toBe(1);
    expect(html).not.toContain('es-max');
  });
});

describe('nuevas consultas del asistente', () => {
  it('cada consulta arma una pantalla válida en los dos negocios', () => {
    for (const x of [d, u]) for (const consulta of CONSULTAS_ASISTENTE) {
      const p: ParamsResponder = { consulta, ...(consulta === 'cliente' ? { cliente: x.clientes[0]!.nombre.split(' ')[0] } : {}) };
      const r = ejecutarResponder(p, x, AHORA);
      expect(RespuestaCompletaEsquema.safeParse(r).success, `${consulta}`).toBe(true);
      expect(resumenParaVoz(r)).not.toMatch(/\d{5,}/); // nada de centavos sueltos
    }
  });
  it('"¿cuánto cuesta un corte?" → el precio del servicio', () => {
    expect(entender('¿Cuánto cuesta un corte?', d, AHORA)).toMatchObject({ consulta: 'servicios', servicio: 'Corte' });
    const r = preguntar('¿Cuánto cuesta un corte?', d, AHORA);
    expect(r.tipo === 'cifra' && r.datos.valor).toBe(15000);
    expect(JSON.parse(resumenParaVoz(r)).valor).toBe('$150');
  });
  it('un cliente por su nombre: visitas, última vez y favorito', () => {
    const r = ejecutarResponder({ consulta: 'cliente', cliente: 'José Luis' }, d, AHORA);
    expect(r.titulo).toBe('José Luis Hernández');
    expect(r.voz?.visitas_3_meses).toBeGreaterThan(5);
    expect(r.voz?.servicio_favorito).toBeTruthy();
    expect(preguntar('¿Cuándo vino Arturo Salinas?', d, AHORA).titulo).toBe('Arturo Salinas');
  });
  it('no confunde un servicio con un apellido', () => {
    expect(entender('¿Cuántos cortes vendí este mes?', d, AHORA).consulta).not.toBe('cliente');
  });
  it('horario, equipo, ticket, mejor día y lo más vendido salen de los datos', () => {
    expect(preguntar('¿A qué hora abrimos?', d, AHORA).titulo).toContain('10 am');
    expect(entender('¿Quién trabaja conmigo?', d, AHORA).consulta).toBe('equipo');
    const t = preguntar('¿Cuál es mi ticket promedio?', d, AHORA);
    const v = ventas(d, 'mes', AHORA);
    expect(t.tipo === 'cifra' && t.datos.valor).toBe(Math.round(v.total / v.citas / 100) * 100);
    expect(entender('¿Qué día vendo más?', d, AHORA).consulta).toBe('mejor_dia');
    expect(entender('¿Cuál es el servicio más vendido?', d, AHORA).consulta).toBe('servicio_top');
  });
  it('datos_negocio: resumen con servicios, equipo, horario y cifras ya en pesos', () => {
    const r = JSON.parse(datosNegocio(d, AHORA));
    expect(r.servicios).toHaveLength(d.servicios.length);
    expect(r.equipo).toHaveLength(3);
    expect(r.ventas.este_mes).toBe(dinero(ventas(d, 'mes', AHORA).total));
    expect(r.ventas.ayer).toBe(dinero(ventasDeUnDia(d, AYER, AHORA).total));
    expect(r.horario).toMatch(/lunes a sábado/);
  });
});
