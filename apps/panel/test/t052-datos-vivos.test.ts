/**
 * T-052 · Datos que se leen y se tocan: la forma sale del dato, el color de la respuesta es el de su tema,
 * las filas abren la ficha correcta (datos de clientes), el orden por columna y lo que se resalta al explicar.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { crearDatos, inicioDelDia, sumarDias } from '../src/datos/ejemplo';
import { clienteInfo, clientes } from '../src/datos/consultas';
import { preguntar } from '../src/orbe/catalogo';
import { formaDe } from '../src/vistas/Respuesta';
import { seccionDeRespuesta } from '../src/vistas/tema';
import { citasDeUnDia, entidadDeFila, esSerieDeTiempo, fechasDeSerie, fichaDe, valorOrden } from '../src/vistas/detalle';
import { etiquetasDichas, pasosDeExplicacion } from '../src/vistas/explicando';
import { TablaViva } from '../src/vistas/TablaViva';
import { nombresDelPar } from '../src/graficas/Par';
import { dinero } from '../src/palabras';

// Sábado 12 dic 2026, 1 pm.
const AHORA = new Date(2026, 11, 12, 13, 0);
const d = crearDatos('el-guero-barberia', AHORA);
const r = (p: string) => preguntar(p, d, AHORA);

describe('el color de la respuesta es el de su tema (pregunta de ventas desde Citas → Ventas)', () => {
  it('ventas, clientes y agenda pintan su sección', () => {
    expect(seccionDeRespuesta(r('¿Cuánto vendí esta semana?'))).toBe('ventas');
    expect(seccionDeRespuesta(r('¿Quiénes son mis clientes más fieles?'))).toBe('clientes');
    expect(seccionDeRespuesta(r('¿Qué citas tengo hoy?'))).toBe('citas');
  });
  it('lo que no es de ningún tema no cambia el color', () => {
    expect(seccionDeRespuesta({ titulo: 'Esa todavía no me la sé', sugeridas: ['x'] })).toBeNull();
  });
  it('si la respuesta trae su sección, esa manda; el equipo se reconoce por su título', () => {
    expect(seccionDeRespuesta({ titulo: 'Gastos del mes', tono: 'ventas', seccion: 'ventas' })).toBe('ventas');
    expect(seccionDeRespuesta({ titulo: 'Tu equipo: 3 personas', tono: 'agenda' })).toBe('equipo');
  });
});

describe('variedad: la forma sale del dato', () => {
  it('serie corta en el tiempo → columnas; larga → área', () => {
    expect(formaDe(r('¿Cuánto vendí ayer?'), d)).toBe('columnas');
    expect(formaDe(r('¿Cuánto vendí cada día este mes?'), d)).toBe('area');
  });
  it('ranking de personas → barras; partes de un todo (servicios en dinero) → apilada', () => {
    expect(formaDe(r('¿Quién vendió más esta semana?'), d)).toBe('barras');
    expect(formaDe(r('¿Cuánto vendí por servicio esta semana?'), d)).toBe('partes');
  });
  it('cifra con su periodo anterior → número + par de barras; listas → tabla viva', () => {
    expect(formaDe(r('¿Cuánto vendí esta semana?'), d)).toBe('cifra-par');
    expect(formaDe(r('¿Quiénes son mis clientes más fieles?'), d)).toBe('tabla');
  });
  it('no siempre la misma gráfica: al menos 4 formas distintas en 6 preguntas de ventas/clientes', () => {
    const formas = new Set(['¿Cuánto vendí ayer?', '¿Cuánto vendí cada día este mes?', '¿Quién vendió más esta semana?',
      '¿Cuánto vendí por servicio esta semana?', '¿Cuánto vendí esta semana?', '¿Quiénes son mis clientes más fieles?'].map((p) => formaDe(r(p), d)));
    expect(formas.size).toBeGreaterThanOrEqual(4);
  });
  it('días y horas son series de tiempo; nombres no', () => {
    expect(esSerieDeTiempo(['lun', 'mar', 'mié'])).toBe(true);
    expect(esSerieDeTiempo(['lun 7', 'mar 8'])).toBe(true);
    expect(esSerieDeTiempo(['Beto', 'Toño'])).toBe(false);
  });
  it('par: "vs. semana pasada" → Esta semana / Semana pasada', () => {
    expect(nombresDelPar('vs. semana pasada')).toEqual(['Esta semana', 'Semana pasada']);
    expect(nombresDelPar('vs. mes pasado')).toEqual(['Este mes', 'Mes pasado']);
  });
});

describe('filas que se tocan: la ficha correcta (datos de clientes)', () => {
  const fieles = clientes(d, AHORA).frecuentes;
  it('una fila de clientes abre la ficha de ESE cliente con sus visitas y su gasto', () => {
    const top = fieles[0]!;
    const e = entidadDeFila(d, ['Cliente', 'Visitas', 'Última vez'], [top.nombre, String(top.visitas), 'hoy']);
    expect(e).toMatchObject({ tipo: 'cliente', nombre: top.nombre });
    const f = fichaDe(d, e!, AHORA);
    const info = clienteInfo(d, e!.id, AHORA)!;
    expect(f.datos.find((x) => x.etiqueta === 'visitas')?.valor).toBe(String(info.visitas));
    expect(f.datos.find((x) => x.etiqueta === 'gasto total')?.valor).toBe(dinero(info.gastado, d.negocio.moneda));
    expect(f.datos.some((x) => x.etiqueta.endsWith('favorito'))).toBe(true);
  });
  it('una barra con el nombre de una persona abre su ficha; un servicio, la suya', () => {
    expect(entidadDeFila(d, ['Barbero', 'Entra'], ['Toño', '10 am'])).toMatchObject({ tipo: 'persona', nombre: 'Toño' });
    const s = d.servicios[0]!;
    expect(entidadDeFila(d, ['Servicio', 'Precio'], [s.nombre, '$100'])).toMatchObject({ tipo: 'servicio', id: s.id });
  });
  it('tocar un día enseña sus citas en orden de hora, con cliente, servicio y persona', () => {
    const ayer = sumarDias(inicioDelDia(AHORA), -1);
    const cs = citasDeUnDia(d, ayer);
    expect(cs.length).toBeGreaterThan(0);
    for (let i = 1; i < cs.length; i++) expect(cs[i]!.inicio.getTime()).toBeGreaterThanOrEqual(cs[i - 1]!.inicio.getTime());
    expect(cs[0]).toMatchObject({ cliente: expect.any(String), servicio: expect.any(String), persona: expect.any(String) });
  });
  it('las etiquetas de una serie se vuelven fechas: con resaltado, hacia atrás desde él', () => {
    // vie resaltado (ayer) con la semana antes
    const f = fechasDeSerie(['sáb', 'lun', 'mar', 'mié', 'jue', 'vie'], AHORA, { foco: 5 });
    expect(f[5]!.fecha.getDate()).toBe(11);
    expect(f[0]!.fecha.getDate()).toBe(5);
    // semana actual sin resaltado: lunes 7
    expect(fechasDeSerie(['lun', 'mar'], AHORA)[0]!.fecha.getDate()).toBe(7);
    // mes: día 3
    expect(fechasDeSerie(['1', '2', '3'], AHORA)[2]!.fecha.getDate()).toBe(3);
  });
});

describe('ordenar por columna', () => {
  it('dinero, cantidades, días y horas se ordenan como números', () => {
    expect(valorOrden('$1,250')).toBe(1250);
    expect(valorOrden('45 min')).toBe(45);
    expect(valorOrden('80%')).toBe(80);
    expect(valorOrden('hace 12 días')).toBe(12);
    expect(valorOrden('ayer')).toBe(1);
    expect(valorOrden('4:30 pm')).toBeGreaterThan(valorOrden('11:00 am') as number);
    expect(valorOrden('Mañana 10:00 am', AHORA)).toBeGreaterThan(valorOrden('Hoy 6:00 pm', AHORA) as number);
  });
});

describe('se resalta lo que está explicando', () => {
  it('frase → dato → los elementos que nombra, en el orden en que los dice', () => {
    const pasos = pasosDeExplicacion({ conDato: true, etiquetas: ['Beto', 'Toño', 'Memo'], dicho: 'Toño va arriba y Beto le sigue.' });
    expect(pasos.map((p) => p.parte)).toEqual(['frase', 'dato', 'grafico', 'grafico']);
    expect(pasos.slice(2).map((p) => p.foco)).toEqual(['Toño', 'Beto']);
  });
  it('si no nombra a nadie, se enciende el protagonista', () => {
    const pasos = pasosDeExplicacion({ conDato: false, etiquetas: ['lun', 'mar'], dicho: 'Vas bien.', protagonista: 'mar' });
    expect(pasos).toEqual([{ parte: 'frase' }, { parte: 'grafico', foco: 'mar' }]);
  });
  it('reconoce nombres completos por su nombre de pila', () => {
    expect(etiquetasDichas('Arturo es el más fiel', ['José Luis Hernández', 'Arturo Salinas'])).toEqual(['Arturo Salinas']);
  });
});

describe('la tabla viva se pinta sin cajas y se puede ordenar y tocar', () => {
  it('encabezados con botón para ordenar, filas tocables y la protagonista con indicador (no fondo)', () => {
    const fieles = clientes(d, AHORA).frecuentes.slice(0, 5);
    const html = renderToStaticMarkup(createElement(TablaViva, {
      encabezados: ['Cliente', 'Visitas', 'Última vez'],
      filas: fieles.map((f) => [f.nombre, String(f.visitas), 'hoy']),
      titulo: 'Tus clientes más fieles', datos: d, protagonistaPrimera: true,
    }));
    expect(html.match(/aria-sort="none"/g)?.length).toBe(3);
    expect(html).toContain('es-tocable');
    expect(html).toContain('es-foco');
    expect(html).toContain('tabla-viva__mini');
    expect(html).not.toMatch(/background/);
  });
});
