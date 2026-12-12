/** T-046: alta dentro del panel — pendientes, "para después", archivos y almacenamiento roto. */
import { describe, expect, it } from 'vitest';
import { contestar, cuantos, leer, pendientes, recibirArchivo, saltar, textoPendientes, TiendaPendientes, VACIO } from '../src/pendientes/estado';
import { esListo, esParaDespues, opcionOida, preguntasAlta } from '../src/pendientes/preguntas';
import { palabras } from '../src/palabras';

const P = preguntasAlta(palabras());

describe('pendientes', () => {
  it('al inicio todo está pendiente; archivos y preguntas se cuentan aparte', () => {
    const c = cuantos(VACIO, P);
    expect(c.total).toBe(P.length);
    expect(c.archivos).toBe(P.filter((p) => p.tipo === 'archivo').length);
  });

  it('"para después" deja la pregunta pendiente y contestarla la quita', () => {
    let e = saltar(VACIO, 'horario');
    expect(e.saltadas).toEqual(['horario']);
    expect(pendientes(e, P).map((p) => p.id)).toContain('horario');
    e = contestar(e, 'horario', 'lunes a sábado de 10 a 8');
    expect(e.saltadas).toEqual([]);
    expect(pendientes(e, P).map((p) => p.id)).not.toContain('horario');
  });

  it('una respuesta vacía no cuenta y saltar algo contestado no lo regresa', () => {
    expect(contestar(VACIO, 'horario', '   ')).toBe(VACIO);
    const e = contestar(VACIO, 'cobro', 'Efectivo');
    expect(saltar(e, 'cobro')).toBe(e);
  });

  it('subir un archivo cumple la pregunta de archivo (sin repetir el mismo nombre)', () => {
    let e = saltar(VACIO, 'precios');
    e = recibirArchivo(e, 'precios', { nombre: 'precios.pdf', bytes: 2048 });
    e = recibirArchivo(e, 'precios', { nombre: 'precios.pdf', bytes: 4096 });
    expect(e.archivos.precios).toEqual([{ nombre: 'precios.pdf', bytes: 4096 }]);
    expect(pendientes(e, P).map((p) => p.id)).not.toContain('precios');
  });

  it('texto del aviso en singular y plural', () => {
    expect(textoPendientes(1)).toBe('Te falta 1 cosa');
    expect(textoPendientes(4)).toBe('Te faltan 4 cosas');
  });
});

describe('almacenamiento', () => {
  it('lo guardado roto o de otra versión empieza de cero', () => {
    expect(leer('{no es json')).toEqual(VACIO);
    expect(leer(JSON.stringify({ version: 9, visto: true }))).toEqual(VACIO);
    expect(leer(null)).toEqual(VACIO);
  });

  it('guarda y vuelve a leer', () => {
    const m = new Map<string, string>();
    const alm = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const t = new TiendaPendientes('x', alm);
    t.cambiar((e) => ({ ...saltar(e, 'logo'), visto: true, modo: 'voz' }));
    const otra = new TiendaPendientes('x', alm);
    expect(otra.estado.visto).toBe(true);
    expect(otra.estado.modo).toBe('voz');
    expect(otra.estado.saltadas).toEqual(['logo']);
  });

  it('si el almacén truena (modo privado) sigue en memoria', () => {
    const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
    const t = new TiendaPendientes('x', roto);
    let avisos = 0;
    t.oir(() => avisos++);
    t.cambiar((e) => contestar(e, 'horario', 'de 9 a 7'));
    expect(t.estado.respuestas.horario).toBe('de 9 a 7');
    expect(avisos).toBe(1);
  });
});

describe('voz', () => {
  it('entiende "para después"', () => {
    for (const t of ['Después', 'luego te digo', 'no sé', 'Paso', 'ahorita no']) expect(esParaDespues(t)).toBe(true);
    expect(esParaDespues('de 10 a 8')).toBe(false);
  });
  it('entiende "listo"', () => {
    expect(esListo('Ya está')).toBe(true);
    expect(esListo('Listo')).toBe(true);
    expect(esListo('tengo dos')).toBe(false);
  });
  it('lo oído se acerca a una opción', () => {
    expect(opcionOida('con tarjeta casi siempre', ['Efectivo', 'Tarjeta'])).toBe('Tarjeta');
    expect(opcionOida('con vales', ['Efectivo', 'Tarjeta'])).toBe('con vales');
  });
});
