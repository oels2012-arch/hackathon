// T-030 · "Hoy", la semana (lunes–domingo) y el mes se resuelven en la ZONA DEL NEGOCIO, no en UTC ni en la del servidor.
// Tres negocios con el mismo reloj: A (Ciudad de México, UTC-6), Tokio (UTC+9) y uno de Nueva York (cambio de horario).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PanelAgendaEsquema, PanelDatosEsquema, PanelInicioEsquema, PanelVentasEsquema } from '@deskathon/shared';
import { montar, get, type Montaje, A, T, T_PERSONA, T_SERVICIO, T_CLIENTE } from './ayuda';

const NY = '10050000-0000-4000-8000-00000000000d';
const NY_P = '20050000-0000-4000-8000-0000000000d1';
const NY_S = '40050000-0000-4000-8000-0000000000d1';
const NY_C = '60050000-0000-4000-8000-0000000000d1';

let m: Montaje;
beforeAll(async () => {
  m = await montar();
  await m.comoDueno(`
    -- Tokio: una cita a las 00:30 del sábado 12 (hora local) = viernes 11 a las 15:30 UTC.
    INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, precio_centavos) VALUES
      ('c0050000-0000-4000-8000-0000000000c1', '${T}', '${T_PERSONA}', '${T_SERVICIO}', '${T_CLIENTE}',
       '2026-12-12T00:30:00+09:00', '2026-12-12T01:30:00+09:00', 'atendida', 80000);
    INSERT INTO negocio (id, slug, nombre, giro, zona_horaria) VALUES ('${NY}', 'panel-ny', 'Nueva York', 'spa', 'America/New_York');
    INSERT INTO persona (id, negocio_id, nombre) VALUES ('${NY_P}', '${NY}', 'Kim');
    INSERT INTO servicio (id, negocio_id, nombre, duracion_min, precio_centavos) VALUES ('${NY_S}', '${NY}', 'Facial', 30, 10000);
    INSERT INTO cliente (id, negocio_id, nombre) VALUES ('${NY_C}', '${NY}', 'Cliente NY');
    -- 8 de marzo de 2026 dura 23 h en Nueva York: 00:30 (EST), 23:30 (EDT) y ya el 9 a las 00:30 (EDT).
    INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, precio_centavos) VALUES
      ('c0050000-0000-4000-8000-0000000000d1', '${NY}', '${NY_P}', '${NY_S}', '${NY_C}', '2026-03-08T00:30:00-05:00', '2026-03-08T01:00:00-05:00', 'atendida', 10000),
      ('c0050000-0000-4000-8000-0000000000d2', '${NY}', '${NY_P}', '${NY_S}', '${NY_C}', '2026-03-08T23:30:00-04:00', '2026-03-09T00:00:00-04:00', 'atendida', 10000),
      ('c0050000-0000-4000-8000-0000000000d3', '${NY}', '${NY_P}', '${NY_S}', '${NY_C}', '2026-03-09T00:30:00-04:00', '2026-03-09T01:00:00-04:00', 'atendida', 10000)`);
});
afterAll(async () => { await m.b.cerrar(); });

const json = async <E>(r: Response, forma: { parse(x: unknown): E }) => {
  if (r.status !== 200) throw new Error(`${r.status} ${await r.text()}`);
  return forma.parse(await r.json());
};

describe('hoy', () => {
  it('a las 21:00 del viernes en CDMX ya es sábado en Tokio: cada negocio ve su propio hoy', async () => {
    m.fijar(new Date('2026-12-12T03:00:00Z'));
    expect((await json(await get(m, '/panel/inicio', A), PanelInicioEsquema)).fecha).toBe('2026-12-11');
    expect((await json(await get(m, '/panel/inicio', T), PanelInicioEsquema)).fecha).toBe('2026-12-12');
    expect((await json(await get(m, '/panel/datos?consulta=citas&periodo=hoy', A), PanelDatosEsquema))).toMatchObject({ desde: '2026-12-11', hasta: '2026-12-11' });
    expect((await json(await get(m, '/panel/datos?consulta=citas&periodo=hoy', T), PanelDatosEsquema))).toMatchObject({ desde: '2026-12-12', hasta: '2026-12-12', zona_horaria: 'Asia/Tokyo' });
  });
  it('la cita de Tokio de las 00:30 del sábado es de "hoy" allá aunque en UTC todavía sea viernes', async () => {
    m.fijar(new Date('2026-12-12T03:00:00Z'));
    const ag = await json(await get(m, '/panel/agenda?periodo=hoy', T), PanelAgendaEsquema);
    expect(ag.citas.map((c) => c.id)).toEqual(['c0050000-0000-4000-8000-0000000000c1']);
    expect(ag.citas[0]!.inicio).toBe('2026-12-11T15:30:00.000Z'); // se entrega en UTC; el día lo decide la zona
    const v = await json(await get(m, '/panel/ventas?periodo=hoy', T), PanelVentasEsquema);
    expect(v).toMatchObject({ total_centavos: 80000, citas: 1, por_dia: [{ dia: '2026-12-12', total_centavos: 80000, citas: 1, no_vino: 0 }] });
    const d = await json(await get(m, '/panel/datos?consulta=ventas&periodo=hoy&agrupar_por=dia', T), PanelDatosEsquema);
    expect(d.serie).toEqual([{ clave: '2026-12-12', etiqueta: '2026-12-12', valor: 80000 }]);
  });
  it('lo mismo con un rango explícito: el día 11 de Tokio no la trae', async () => {
    const v = await json(await get(m, '/panel/ventas?desde=2026-12-11&hasta=2026-12-11', T), PanelVentasEsquema);
    expect(v.total_centavos).toBe(0);
  });
});

describe('semana (lunes a domingo)', () => {
  it('domingo 10:00 en CDMX es lunes 01:00 en Tokio: semanas distintas', async () => {
    m.fijar(new Date('2026-12-13T16:00:00Z'));
    expect(await json(await get(m, '/panel/datos?consulta=citas&periodo=semana', A), PanelDatosEsquema)).toMatchObject({ desde: '2026-12-07', hasta: '2026-12-13' });
    expect(await json(await get(m, '/panel/datos?consulta=citas&periodo=semana', T), PanelDatosEsquema)).toMatchObject({ desde: '2026-12-14', hasta: '2026-12-20' });
    expect((await json(await get(m, '/panel/agenda?periodo=semana', T), PanelAgendaEsquema)).filtros).toEqual({ desde: '2026-12-14', hasta: '2026-12-20' });
  });
  it('a un segundo del cambio de semana en CDMX (lunes 00:00 = 06:00Z) cambia la semana de A', async () => {
    m.fijar(new Date('2026-12-14T05:59:59Z'));
    expect((await json(await get(m, '/panel/inicio', A), PanelInicioEsquema)).fecha).toBe('2026-12-13');
    expect(await json(await get(m, '/panel/datos?consulta=citas&periodo=semana', A), PanelDatosEsquema)).toMatchObject({ desde: '2026-12-07', hasta: '2026-12-13' });
    m.fijar(new Date('2026-12-14T06:00:00Z'));
    expect((await json(await get(m, '/panel/inicio', A), PanelInicioEsquema)).fecha).toBe('2026-12-14');
    expect(await json(await get(m, '/panel/datos?consulta=citas&periodo=semana', A), PanelDatosEsquema)).toMatchObject({ desde: '2026-12-14', hasta: '2026-12-20' });
  });
});

describe('mes', () => {
  it('31 de dic 14:00 en CDMX es 1 de enero 05:00 en Tokio: cada uno su mes', async () => {
    m.fijar(new Date('2026-12-31T20:00:00Z'));
    expect(await json(await get(m, '/panel/datos?consulta=citas&periodo=mes', A), PanelDatosEsquema)).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-31' });
    const t = await json(await get(m, '/panel/datos?consulta=citas&periodo=mes&agrupar_por=dia', T), PanelDatosEsquema);
    expect(t).toMatchObject({ desde: '2027-01-01', hasta: '2027-01-31' });
    expect(t.serie).toHaveLength(31);
  });
  it('febrero de 2027 tiene 28 días', async () => {
    m.fijar(new Date('2027-02-15T18:00:00Z'));
    const d = await json(await get(m, '/panel/datos?consulta=citas&periodo=mes&agrupar_por=dia', A), PanelDatosEsquema);
    expect(d).toMatchObject({ desde: '2027-02-01', hasta: '2027-02-28' });
    expect(d.serie).toHaveLength(28);
  });
});

describe('cambio de horario (Nueva York, 8 de marzo de 2026: el día dura 23 h)', () => {
  it('cada cita cae en su día local', async () => {
    m.fijar(new Date('2026-03-09T16:00:00Z')); // mediodía del 9 en Nueva York
    const dia = async (d: string) => json(await get(m, `/panel/ventas?desde=${d}&hasta=${d}`, NY), PanelVentasEsquema);
    expect((await dia('2026-03-08')).citas).toBe(2); // 00:30 EST y 23:30 EDT
    expect((await dia('2026-03-09')).citas).toBe(1);
    const hoy = await json(await get(m, '/panel/datos?consulta=ventas&periodo=hoy', NY), PanelDatosEsquema);
    expect(hoy).toMatchObject({ desde: '2026-03-09', hasta: '2026-03-09', total: 10000 });
    const semana = await json(await get(m, '/panel/datos?consulta=citas&periodo=semana&agrupar_por=dia', NY), PanelDatosEsquema);
    expect(semana).toMatchObject({ desde: '2026-03-09', hasta: '2026-03-15' }); // el 9 de marzo es lunes
  });
});
