// T-020 P1 · "Tus citas" (localStorage): guarda, limpia las pasadas y nunca guarda datos personales.
import { describe, expect, it } from 'vitest';
import type { CitaCreada } from '@deskathon/shared';
import { guardarCita, leerCitas, olvidarCita, type Almacen } from '../src/datos/misCitas';

class AlmacenFalso implements Almacen {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const AHORA = new Date('2099-01-05T12:00:00.000Z');
const cita = (id: string, inicio: string, token = `tok-${id}-000000000000000000000000000000`): CitaCreada => ({
  cita: {
    id, inicio, fin: new Date(Date.parse(inicio) + 30 * 60_000).toISOString(),
    persona: { id: '20000000-0000-4000-8000-000000000002', nombre: 'Toño' },
    servicio: { id: '40000000-0000-4000-8000-000000000001', nombre: 'Corte' },
    precio_centavos: 15000,
  },
  token_cancelar: token,
});
const ID1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const ID2 = 'aaaaaaaa-0000-4000-8000-000000000002';

describe('tus citas', () => {
  it('guarda solo id, token, servicio y hora (sin nombre, teléfono ni persona)', () => {
    const alm = new AlmacenFalso();
    guardarCita(alm, 'el-guero', cita(ID1, '2099-01-06T17:15:00.000Z'), AHORA);
    const crudo = alm.getItem('yakedo:citas:el-guero')!;
    const [g] = JSON.parse(crudo) as Record<string, unknown>[];
    expect(Object.keys(g!).sort()).toEqual(['id', 'inicio', 'servicio', 'token']);
    expect(g).toEqual({ id: ID1, token: `tok-${ID1}-000000000000000000000000000000`, servicio: 'Corte', inicio: '2099-01-06T17:15:00.000Z' });
    expect(crudo).not.toMatch(/Toño|telefono|nombre|precio/);
  });

  it('lee de la más próxima a la más lejana y no duplica el reintento de la misma cita', () => {
    const alm = new AlmacenFalso();
    guardarCita(alm, 'el-guero', cita(ID2, '2099-01-08T17:00:00.000Z'), AHORA);
    guardarCita(alm, 'el-guero', cita(ID1, '2099-01-06T17:00:00.000Z'), AHORA);
    guardarCita(alm, 'el-guero', cita(ID1, '2099-01-06T17:00:00.000Z'), AHORA);
    expect(leerCitas(alm, 'el-guero', AHORA).map((c) => c.id)).toEqual([ID1, ID2]);
  });

  it('borra las que ya pasaron (y las reescribe fuera del almacén)', () => {
    const alm = new AlmacenFalso();
    guardarCita(alm, 'el-guero', cita(ID1, '2099-01-05T13:00:00.000Z'), AHORA);
    guardarCita(alm, 'el-guero', cita(ID2, '2099-01-07T13:00:00.000Z'), AHORA);
    const despues = new Date('2099-01-06T00:00:00.000Z');
    expect(leerCitas(alm, 'el-guero', despues).map((c) => c.id)).toEqual([ID2]);
    expect(JSON.parse(alm.getItem('yakedo:citas:el-guero')!)).toHaveLength(1);
    expect(leerCitas(alm, 'el-guero', new Date('2099-02-01T00:00:00.000Z'))).toEqual([]);
    expect(alm.getItem('yakedo:citas:el-guero')).toBeNull();
  });

  it('cada negocio tiene sus citas', () => {
    const alm = new AlmacenFalso();
    guardarCita(alm, 'el-guero', cita(ID1, '2099-01-06T17:00:00.000Z'), AHORA);
    expect(leerCitas(alm, 'unas-lupita', AHORA)).toEqual([]);
  });

  it('si alguien mete datos de más o basura, se tiran al leer', () => {
    const alm = new AlmacenFalso();
    alm.setItem('yakedo:citas:el-guero', JSON.stringify([
      { id: ID1, token: 't', servicio: 'Corte', inicio: '2099-01-06T17:00:00.000Z', telefono: '3312345678', nombre: 'Ana' },
      { id: ID2 }, 'basura',
    ]));
    expect(leerCitas(alm, 'el-guero', AHORA)).toEqual([{ id: ID1, token: 't', servicio: 'Corte', inicio: '2099-01-06T17:00:00.000Z' }]);
    expect(alm.getItem('yakedo:citas:el-guero')).not.toMatch(/3312345678|Ana/);
    alm.setItem('yakedo:citas:el-guero', '{no es json');
    expect(leerCitas(alm, 'el-guero', AHORA)).toEqual([]);
  });

  it('al cancelar con la liga se olvida esa cita', () => {
    const alm = new AlmacenFalso();
    const c1 = cita(ID1, '2099-01-06T17:00:00.000Z');
    guardarCita(alm, 'el-guero', c1, AHORA);
    guardarCita(alm, 'el-guero', cita(ID2, '2099-01-07T17:00:00.000Z'), AHORA);
    olvidarCita(alm, c1.token_cancelar);
    expect(leerCitas(alm, 'el-guero', AHORA).map((c) => c.id)).toEqual([ID2]);
  });

  it('si el almacén falla (modo privado), no truena', () => {
    const alm = new AlmacenFalso();
    alm.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(() => guardarCita(alm, 'el-guero', cita(ID1, '2099-01-06T17:00:00.000Z'), AHORA)).not.toThrow();
  });
});
