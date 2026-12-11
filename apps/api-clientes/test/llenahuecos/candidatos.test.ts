import { describe, it, expect } from 'vitest';
import { elegirCandidatos, type EntradaLista, type Hueco } from '../../src/llenahuecos/candidatos';

const ZONA = 'America/Mexico_City'; // UTC-6 todo el año
// 2030-03-04 es lunes (dia_semana 1). 16:00 local = 22:00Z.
const AHORA = new Date('2030-03-04T15:00:00Z'); // 9:00 local
const HUECO: Hueco = {
  persona_id: 'tono', persona_nombre: 'Toño',
  inicio: new Date('2030-03-04T22:00:00Z'), fin: new Date('2030-03-04T22:45:00Z'), // 4:00-4:45 pm
};
const corte = { id: 's-corte', duracionMin: 45, nombre: 'Corte' };

function e(o: Partial<EntradaLista> & { id: string }): EntradaLista {
  return {
    servicio: corte, persona_id: 'tono', dias_semana: [1], hora_desde: '15:00', hora_hasta: '18:00',
    hasta_fecha: null, estado: 'activa', creado: new Date('2030-03-01T10:00:00Z'),
    cliente: { nombre: 'Cliente ' + o.id }, ...o,
  };
}
const run = (lista: EntradaLista[], hueco = HUECO, ahora = AHORA) =>
  elegirCandidatos({ hueco, lista, zona: ZONA, ahora });

describe('filtro R7', () => {
  it('deja pasar al que cumple todo', () => {
    expect(run([e({ id: 'a' })]).map((c) => c.lista_espera_id)).toEqual(['a']);
  });
  it('descarta no activos', () => {
    for (const estado of ['atendida', 'retirada', 'vencida'] as const)
      expect(run([e({ id: 'a', estado })])).toEqual([]);
  });
  it('descarta servicio que no cabe, acepta el que cabe justo', () => {
    expect(run([e({ id: 'a', servicio: { id: 'x', duracionMin: 60, nombre: 'Largo' } })])).toEqual([]);
    expect(run([e({ id: 'a', servicio: { id: 'x', duracionMin: 45, nombre: 'Justo' } })])).toHaveLength(1);
  });
  it('persona distinta no, null (quien sea) sí', () => {
    expect(run([e({ id: 'a', persona_id: 'otro' })])).toEqual([]);
    expect(run([e({ id: 'a', persona_id: null })])).toHaveLength(1);
  });
  it('día de la semana (0 = domingo) en hora local', () => {
    expect(run([e({ id: 'a', dias_semana: [0, 2, 3] })])).toEqual([]);
    expect(run([e({ id: 'a', dias_semana: [0, 1] })])).toHaveLength(1);
    // 02:00Z del martes UTC sigue siendo lunes 8 pm local
    const h: Hueco = { persona_id: 'tono', inicio: new Date('2030-03-05T02:00:00Z'), fin: new Date('2030-03-05T02:45:00Z') };
    const l = e({ id: 'a', dias_semana: [1], hora_desde: '19:00', hora_hasta: '22:00' });
    expect(run([l], h, AHORA)).toHaveLength(1);
    expect(run([{ ...l, dias_semana: [2] }], h, AHORA)).toEqual([]);
  });
  it('franja en hora local: incluye el inicio, el final es exclusivo', () => {
    expect(run([e({ id: 'a', hora_desde: '16:00', hora_hasta: '18:00' })])).toHaveLength(1);
    expect(run([e({ id: 'a', hora_desde: '14:00', hora_hasta: '16:00' })])).toEqual([]);
    expect(run([e({ id: 'a', hora_desde: '16:01', hora_hasta: '18:00' })])).toEqual([]);
    expect(run([e({ id: 'a', hora_desde: '15:00:00', hora_hasta: '18:00:00' })])).toHaveLength(1);
  });
  it('vencidos por hasta_fecha (inclusive el último día)', () => {
    expect(run([e({ id: 'a', hasta_fecha: '2030-03-03' })])).toEqual([]);
    expect(run([e({ id: 'a', hasta_fecha: '2030-03-04' })])).toHaveLength(1);
    expect(run([e({ id: 'a', hasta_fecha: '2030-03-10' })])).toHaveLength(1);
  });
});

describe('R5 hueco pasado o muy cercano', () => {
  const l = [e({ id: 'a' })];
  it('hueco pasado -> vacío', () => expect(run(l, HUECO, new Date('2030-03-04T23:00:00Z'))).toEqual([]));
  it('en menos de 30 min -> vacío', () => expect(run(l, HUECO, new Date('2030-03-04T21:31:00Z'))).toEqual([]));
  it('justo 30 min -> sí', () => expect(run(l, HUECO, new Date('2030-03-04T21:30:00Z'))).toHaveLength(1));
});

describe('orden R8', () => {
  it('1) mejor encaje de hora: centro de la franja más cerca del inicio', () => {
    // inicio 16:00. centros: a 16:30 (30), b 16:00 (0), c 15:00 (60)
    const r = run([
      e({ id: 'a', hora_desde: '15:00', hora_hasta: '18:00' }),
      e({ id: 'b', hora_desde: '15:00', hora_hasta: '17:00' }),
      e({ id: 'c', hora_desde: '14:00', hora_hasta: '16:30' }),
    ]);
    expect(r.map((c) => c.lista_espera_id)).toEqual(['b', 'a', 'c']);
    expect(r.map((c) => c.orden)).toEqual([1, 2, 3]);
  });
  it('2) a igual encaje, el servicio que llena más el hueco', () => {
    const r = run([
      e({ id: 'corto', servicio: { id: 'x', duracionMin: 30, nombre: 'Barba' } }),
      e({ id: 'largo', servicio: corte }),
    ]);
    expect(r.map((c) => c.lista_espera_id)).toEqual(['largo', 'corto']);
  });
  it('3) a igual todo, quien se anotó antes', () => {
    const r = run([
      e({ id: 'tarde', creado: new Date('2030-03-03T10:00:00Z') }),
      e({ id: 'temprano', creado: new Date('2030-03-01T10:00:00Z') }),
    ]);
    expect(r.map((c) => c.lista_espera_id)).toEqual(['temprano', 'tarde']);
  });
  it('empate total: conserva el orden de entrada y es determinista', () => {
    const l = [e({ id: 'x' }), e({ id: 'y' }), e({ id: 'z' })];
    const a = run(l).map((c) => c.lista_espera_id);
    expect(a).toEqual(['x', 'y', 'z']);
    expect(run([...l]).map((c) => c.lista_espera_id)).toEqual(a);
  });
  it('no muta la lista de entrada', () => {
    const l = [e({ id: 'b', creado: new Date('2030-03-03T00:00:00Z') }), e({ id: 'a' })];
    const copia = l.map((x) => x.id);
    run(l);
    expect(l.map((x) => x.id)).toEqual(copia);
  });
});

describe('razón R9', () => {
  it('con persona', () => {
    const [c] = run([e({ id: 'a' })]);
    expect(c!.razon).toBe('pidió a Toño entre 3 y 6');
  });
  it('quien sea', () => {
    const [c] = run([e({ id: 'a', persona_id: null, hora_desde: '15:30', hora_hasta: '18:00' })]);
    expect(c!.razon).toBe('le sirve cualquiera, entre 3:30 y 6');
  });
  it('sin nombre de persona usa texto neutro', () => {
    const [c] = run([e({ id: 'a' })], { ...HUECO, persona_nombre: undefined });
    expect(c!.razon).toBe('pidió a esa persona entre 3 y 6');
  });
});

describe('demo: Luis primero', () => {
  it('Luis (corte, Toño, 3-6 pm) gana a dos que no le ganan', () => {
    const luis = e({ id: 'luis', cliente: { nombre: 'Luis' }, hora_desde: '15:00', hora_hasta: '17:00' });
    const ana = e({ id: 'ana', cliente: { nombre: 'Ana' }, persona_id: null, hora_desde: '14:00', hora_hasta: '19:00', servicio: { id: 'b', duracionMin: 30, nombre: 'Barba' } });
    const beto = e({ id: 'beto', cliente: { nombre: 'Beto' }, hora_desde: '16:00', hora_hasta: '20:00', creado: new Date('2030-03-02T10:00:00Z') });
    const r = run([ana, beto, luis]);
    expect(r[0]!.lista_espera_id).toBe('luis');
    expect(r[0]!.cliente.nombre).toBe('Luis');
    expect(r[0]!.servicio.nombre).toBe('Corte');
    expect(r).toHaveLength(3);
  });
});
