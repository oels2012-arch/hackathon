// T-030 · GET /panel/datos (respalda responder_en_pantalla): 5 consultas × 3 periodos × agrupar por día, persona o servicio.
// Los números se calcularon a mano sobre los datos fijos de ayuda.ts (ahora = viernes 11 dic 2026, 12:00 en CDMX).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  AGRUPAR_POR_PANEL, CONSULTAS_PANEL, ErrorApiEsquema, HERRAMIENTAS_PANEL, PERIODOS_PANEL, PanelDatosEsquema, type PanelDatos,
} from '@deskathon/shared';
import { crearApp } from '../../src/index';
import { crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado } from '../../src/base/simulados';
import { GUERO } from '../apoyo';
import { montar, get, ENV, ORIGEN, A, B, type Montaje } from './ayuda';

let m: Montaje;
beforeAll(async () => { m = await montar(); });
afterAll(async () => { await m.b.cerrar(); });

async function datos(consulta: string, periodo: string, agrupar?: string, negocio = A): Promise<PanelDatos> {
  const q = new URLSearchParams({ consulta, periodo, ...(agrupar ? { agrupar_por: agrupar } : {}) });
  const r = await get(m, `/panel/datos?${q}`, negocio);
  if (r.status !== 200) throw new Error(`${r.status} ${await r.text()}`);
  return PanelDatosEsquema.parse(await r.json());
}
const dias = (desde: number, hasta: number, valores: Record<number, number>) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => [`2026-12-${String(desde + i).padStart(2, '0')}`, valores[desde + i] ?? 0]);
const porClave = (d: PanelDatos) => d.serie.map((s) => [s.clave, s.valor]);
const porNombre = (d: PanelDatos) => d.serie.map((s) => [s.etiqueta, s.valor]);

describe('ventas (centavos, solo citas atendidas)', () => {
  it('hoy', async () => {
    const d = await datos('ventas', 'hoy');
    expect(d).toMatchObject({ consulta: 'ventas', periodo: 'hoy', agrupar_por: null, desde: '2026-12-11', hasta: '2026-12-11', unidad: 'centavos', moneda: 'MXN', total: 30000, serie: [] });
    expect(d.frase_resumen).toBe('Hoy vendiste $300 en 2 citas.');
    expect(porClave(await datos('ventas', 'hoy', 'dia'))).toEqual([['2026-12-11', 30000]]);
    expect(porNombre(await datos('ventas', 'hoy', 'persona'))).toEqual([['Memo', 30000]]);
    expect(porNombre(await datos('ventas', 'hoy', 'servicio'))).toEqual([['Corte', 30000]]);
  });
  it('semana (lunes 7 a domingo 13)', async () => {
    const d = await datos('ventas', 'semana', 'dia');
    expect(d).toMatchObject({ desde: '2026-12-07', hasta: '2026-12-13', total: 70000 });
    expect(d.frase_resumen).toBe('Esta semana vendiste $700 en 5 citas.');
    expect(porClave(d)).toEqual(dias(7, 13, { 10: 40000, 11: 30000 }));
    expect(porNombre(await datos('ventas', 'semana', 'persona'))).toEqual([['Memo', 55000], ['Toño', 15000]]);
    expect(porNombre(await datos('ventas', 'semana', 'servicio'))).toEqual([['Corte', 60000], ['Barba', 10000]]);
  });
  it('mes (diciembre; la del 30 de nov queda fuera)', async () => {
    const d = await datos('ventas', 'mes', 'dia');
    expect(d).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-31', total: 85000 });
    expect(d.serie).toHaveLength(31);
    expect(porClave(d)).toEqual(dias(1, 31, { 3: 15000, 10: 40000, 11: 30000 }));
    expect(porNombre(await datos('ventas', 'mes', 'persona'))).toEqual([['Memo', 55000], ['Toño', 30000]]);
    expect(porNombre(await datos('ventas', 'mes', 'servicio'))).toEqual([['Corte', 75000], ['Barba', 10000]]);
  });
});

describe('citas (no canceladas)', () => {
  it('hoy', async () => {
    const d = await datos('citas', 'hoy');
    expect(d).toMatchObject({ unidad: 'cantidad', total: 4 });
    expect(d.frase_resumen).toBe('Hoy hay 4 citas.');
    expect(porClave(await datos('citas', 'hoy', 'dia'))).toEqual([['2026-12-11', 4]]);
    expect(porNombre(await datos('citas', 'hoy', 'persona'))).toEqual([['Memo', 2], ['Toño', 2]]);
    expect(porNombre(await datos('citas', 'hoy', 'servicio'))).toEqual([['Corte', 4]]);
  });
  it('semana: el domingo 23:00 entra y el lunes 00:00 no', async () => {
    const d = await datos('citas', 'semana', 'dia');
    expect(d.total).toBe(10);
    expect(porClave(d)).toEqual(dias(7, 13, { 10: 4, 11: 4, 12: 1, 13: 1 }));
    expect(porNombre(await datos('citas', 'semana', 'persona'))).toEqual([['Memo', 5], ['Toño', 5]]);
    expect(porNombre(await datos('citas', 'semana', 'servicio'))).toEqual([['Corte', 9], ['Barba', 1]]);
  });
  it('mes', async () => {
    const d = await datos('citas', 'mes', 'dia');
    expect(d.total).toBe(12);
    expect(porClave(d)).toEqual(dias(1, 31, { 3: 1, 10: 4, 11: 4, 12: 1, 13: 1, 14: 1 }));
    expect(porNombre(await datos('citas', 'mes', 'persona'))).toEqual([['Memo', 6], ['Toño', 6]]);
    expect(porNombre(await datos('citas', 'mes', 'servicio'))).toEqual([['Corte', 11], ['Barba', 1]]);
  });
});

describe('cancelaciones', () => {
  it('hoy y semana: la de hoy (Memo, Barba)', async () => {
    for (const p of ['hoy', 'semana'] as const) {
      const d = await datos('cancelaciones', p);
      expect(d.total).toBe(1);
      expect(porNombre(await datos('cancelaciones', p, 'persona'))).toEqual([['Memo', 1]]);
      expect(porNombre(await datos('cancelaciones', p, 'servicio'))).toEqual([['Barba', 1]]);
      expect((await datos('cancelaciones', p, 'dia')).serie.filter((s) => s.valor).map((s) => s.clave)).toEqual(['2026-12-11']);
    }
    expect((await datos('cancelaciones', 'hoy')).frase_resumen).toBe('Hoy hubo 1 cancelación.');
  });
  it('mes: también la del sábado 5', async () => {
    const d = await datos('cancelaciones', 'mes', 'dia');
    expect(d.total).toBe(2);
    expect(d.serie.filter((s) => s.valor).map((s) => [s.clave, s.valor])).toEqual([['2026-12-05', 1], ['2026-12-11', 1]]);
    expect(porNombre(await datos('cancelaciones', 'mes', 'persona'))).toEqual([['Memo', 1], ['Toño', 1]]);
    expect(porNombre(await datos('cancelaciones', 'mes', 'servicio'))).toEqual([['Barba', 1], ['Corte', 1]]);
  });
});

describe('clientes nuevos (por fecha de alta, en la zona del negocio)', () => {
  it('hoy: Rafa (alta hoy 08:00)', async () => {
    const d = await datos('clientes_nuevos', 'hoy');
    expect(d.total).toBe(1);
    expect(d.frase_resumen).toBe('Hoy llegó 1 cliente nuevo.');
    expect(porNombre(await datos('clientes_nuevos', 'hoy', 'persona'))).toEqual([['Toño', 1]]);
    expect(porNombre(await datos('clientes_nuevos', 'hoy', 'servicio'))).toEqual([['Corte', 1]]);
  });
  it('semana: Luis, Rafa y Nuevo Domingo (alta el domingo 23:00; sin cita)', async () => {
    const d = await datos('clientes_nuevos', 'semana', 'dia');
    expect(d.total).toBe(3);
    expect(porClave(d)).toEqual(dias(7, 13, { 8: 1, 11: 1, 13: 1 }));
    expect(porNombre(await datos('clientes_nuevos', 'semana', 'persona'))).toEqual([['Toño', 2], ['Sin cita', 1]]);
    expect(porNombre(await datos('clientes_nuevos', 'semana', 'servicio'))).toEqual([['Corte', 2], ['Sin cita', 1]]);
  });
  it('mes: cuatro (Viejo Noviembre queda fuera)', async () => {
    const d = await datos('clientes_nuevos', 'mes', 'dia');
    expect(d.total).toBe(4);
    expect(d.serie.filter((s) => s.valor).map((s) => s.clave)).toEqual(['2026-12-02', '2026-12-08', '2026-12-11', '2026-12-13']);
    expect(porNombre(await datos('clientes_nuevos', 'mes', 'persona'))).toEqual([['Toño', 2], ['Memo', 1], ['Sin cita', 1]]);
    expect(porNombre(await datos('clientes_nuevos', 'mes', 'servicio'))).toEqual([['Corte', 3], ['Sin cita', 1]]);
  });
});

describe('ocupacion (minutos agendados / minutos de horario, en %)', () => {
  it('hoy: 120 de 1200 min', async () => {
    const d = await datos('ocupacion', 'hoy');
    expect(d).toMatchObject({ unidad: 'porcentaje', total: 10, ocupados_min: 120, disponibles_min: 1200 });
    expect(d.frase_resumen).toBe('Hoy la ocupación va en 10%.');
    expect(await datos('ocupacion', 'hoy', 'dia').then(porClave)).toEqual([['2026-12-11', 10]]);
    expect(porNombre(await datos('ocupacion', 'hoy', 'persona'))).toEqual([['Memo', 10], ['Toño', 10]]);
    expect(porNombre(await datos('ocupacion', 'hoy', 'servicio'))).toEqual([['Corte', 10]]); // la Barba de hoy está cancelada
  });
  it('semana: 290 de 7200 min (seis días de 1200; el domingo no hay horario)', async () => {
    const d = await datos('ocupacion', 'semana', 'dia');
    expect(d).toMatchObject({ total: 4, ocupados_min: 290, disponibles_min: 7200 });
    expect(d.serie.map((s) => [s.clave, s.ocupados_min, s.disponibles_min])).toEqual([
      ['2026-12-07', 0, 1200], ['2026-12-08', 0, 1200], ['2026-12-09', 0, 1200], ['2026-12-10', 110, 1200],
      ['2026-12-11', 120, 1200], ['2026-12-12', 30, 1200], ['2026-12-13', 30, 0],
    ]);
    expect(d.serie.find((s) => s.clave === '2026-12-10')!.valor).toBe(9);
    expect(d.serie.find((s) => s.clave === '2026-12-13')!.valor).toBe(0); // sin horario no hay % (nunca divide entre 0)
    const p = await datos('ocupacion', 'semana', 'persona');
    expect(p.serie.map((s) => [s.etiqueta, s.ocupados_min, s.disponibles_min, s.valor])).toEqual([['Memo', 140, 3600, 4], ['Toño', 150, 3600, 4]]);
    const s = await datos('ocupacion', 'semana', 'servicio');
    expect(s.serie.map((x) => [x.etiqueta, x.ocupados_min, x.disponibles_min, x.valor])).toEqual([['Corte', 270, 7200, 4], ['Barba', 20, 7200, 0]]);
  });
  it('mes: 350 de 32400 min (27 días con horario)', async () => {
    const d = await datos('ocupacion', 'mes', 'persona');
    expect(d).toMatchObject({ total: 1, ocupados_min: 350, disponibles_min: 32400 });
    // los dos valen 1 %: empate, orden por nombre
    expect(d.serie.map((s) => [s.etiqueta, s.ocupados_min, s.disponibles_min])).toEqual([['Memo', 170, 16200], ['Toño', 180, 16200]]);
    expect((await datos('ocupacion', 'mes', 'dia')).serie).toHaveLength(31);
  });
  it('un negocio sin horarios: 0% y sin dividir entre cero', async () => {
    const d = await datos('ocupacion', 'semana', undefined, B);
    expect(d).toMatchObject({ total: 0, disponibles_min: 0 });
  });
});

describe('las 45 combinaciones', () => {
  it('todas responden con la forma del contrato y los grupos suman el total', async () => {
    let n = 0;
    for (const consulta of CONSULTAS_PANEL) {
      for (const periodo of PERIODOS_PANEL) {
        for (const agrupar of AGRUPAR_POR_PANEL) {
          const d = await datos(consulta, periodo, agrupar);
          expect(d).toMatchObject({ consulta, periodo, agrupar_por: agrupar, zona_horaria: 'America/Mexico_City' });
          if (consulta === 'ocupacion') {
            // por servicio cada servicio se mide contra la capacidad total: los minutos agendados sí suman
            expect(d.serie.reduce((s, x) => s + (x.ocupados_min ?? 0), 0)).toBe(d.ocupados_min);
          } else {
            expect(d.serie.reduce((s, x) => s + x.valor, 0)).toBe(d.total);
          }
          n++;
        }
      }
    }
    expect(n).toBe(45);
  });
  it('el esquema de la herramienta y el de la ruta dicen lo mismo', () => {
    const { consulta, periodo, agrupar_por } = HERRAMIENTAS_PANEL.responder_en_pantalla.parametros.shape;
    expect(consulta.options).toEqual([...CONSULTAS_PANEL]);
    expect(periodo.options).toEqual([...PERIODOS_PANEL]);
    expect(agrupar_por.unwrap().options).toEqual([...AGRUPAR_POR_PANEL]);
  });
  it('parámetros malos → 400', async () => {
    for (const q of ['consulta=ventas', 'periodo=hoy', 'consulta=sueldos&periodo=hoy', 'consulta=ventas&periodo=anio', 'consulta=ventas&periodo=hoy&agrupar_por=cliente']) {
      const r = await get(m, `/panel/datos?${q}`);
      expect(r.status).toBe(400);
      expect(ErrorApiEsquema.parse(await r.json()).error.codigo).toBe('DATOS_INVALIDOS');
    }
  });
});

describe('contra la semilla (El Güero) con un oráculo SQL independiente', () => {
  it('citas, ventas y ocupación de hoy salen igual que contando directo en la base', async () => {
    const reloj = new RelojFijo(new Date());
    const app = crearApp(crearPuertosSimulados({ sql: m.b.sql, reloj }));
    const ec = new SegundoPlanoSimulado();
    app.post('/prueba/sesion/:id', async (c) => { const { abrirSesion } = await import('../../src/base'); await abrirSesion(c, c.req.param('id')); return c.json({}); });
    const s = await app.request(`/prueba/sesion/${GUERO}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN } }, ENV, ec);
    const cookie = (s.headers.get('set-cookie') ?? '').split(';')[0]!;
    const pedir = async (consulta: string) =>
      PanelDatosEsquema.parse(await (await app.request(`/panel/datos?consulta=${consulta}&periodo=hoy&agrupar_por=persona`, { headers: { cookie } }, ENV, ec)).json());

    const [o] = await m.comoDueno<{ citas: number; ventas: string; min: string }>(`
      SELECT count(*) FILTER (WHERE c.estado <> 'cancelada')::int AS citas,
             coalesce(sum(c.precio_centavos) FILTER (WHERE c.estado = 'atendida'), 0)::text AS ventas,
             coalesce(sum(extract(epoch FROM c.fin - c.inicio) / 60) FILTER (WHERE c.estado <> 'cancelada'), 0)::int::text AS min
        FROM cita c JOIN negocio n ON n.id = c.negocio_id
       WHERE c.negocio_id = '${GUERO}' AND (c.inicio AT TIME ZONE n.zona_horaria)::date = (now() AT TIME ZONE n.zona_horaria)::date`);
    const citas = await pedir('citas');
    expect(citas.total).toBe(o!.citas);
    expect(citas.total).toBeGreaterThan(0); // la semilla trae citas de hoy
    expect(citas.serie.reduce((a, x) => a + x.valor, 0)).toBe(o!.citas);
    expect((await pedir('ventas')).total).toBe(Number(o!.ventas));
    expect((await pedir('ocupacion')).ocupados_min).toBe(Number(o!.min));
  });
});
