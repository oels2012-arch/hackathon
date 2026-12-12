// T-030 · Montaje común de pruebas del panel: dos negocios (A y B) con datos fijos que no dependen del día en que se
// corre, reloj fijo y la base local (PGlite con RLS real). La semilla de main (El Güero, Lupita) queda en la base pero
// no se mezcla con A y B. Los POST llevan Origin y Content-Type (candado CSRF de main).
import { vi } from 'vitest';
import { crearApp } from '../../src/index';
import { abrirSesion } from '../../src/base';
import { crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal, type PuertosSimulados } from '../../src/base/simulados';
import { entorno } from '../apoyo';

export const ORIGEN = 'http://localhost:5173';
export const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });
/** Viernes 11 dic 2026, 12:00 en Ciudad de México (UTC-6). */
export const AHORA = new Date('2026-12-11T18:00:00Z');
export const HOY = '2026-12-11';
export const AYER = '2026-12-10';
export const MANANA = '2026-12-12';

export const A = '10050000-0000-4000-8000-00000000000a';
export const B = '10050000-0000-4000-8000-00000000000b';
export const TONO = '20050000-0000-4000-8000-0000000000a1';
export const MEMO = '20050000-0000-4000-8000-0000000000a2';
export const CORTE = '40050000-0000-4000-8000-0000000000a1';
export const BARBA = '40050000-0000-4000-8000-0000000000a2';
export const CARLOS = '60050000-0000-4000-8000-0000000000a1';
export const LUIS = '60050000-0000-4000-8000-0000000000a2';
export const RAFA = '60050000-0000-4000-8000-0000000000a3';
export const NUEVO = '60050000-0000-4000-8000-0000000000a4';
export const VIEJO = '60050000-0000-4000-8000-0000000000a5';
export const B_PERSONA = '20050000-0000-4000-8000-0000000000b1';
export const B_SERVICIO = '40050000-0000-4000-8000-0000000000b1';
export const B_CLIENTE = '60050000-0000-4000-8000-0000000000b1';
export const B_CITA = 'c0050000-0000-4000-8000-0000000000b1';
/** Un tercer negocio en Tokio (UTC+9) para probar que "hoy" y la semana siguen la zona del negocio. */
export const T = '10050000-0000-4000-8000-00000000000c';
export const T_PERSONA = '20050000-0000-4000-8000-0000000000c1';
export const T_SERVICIO = '40050000-0000-4000-8000-0000000000c1';
export const T_CLIENTE = '60050000-0000-4000-8000-0000000000c1';

/** Citas de A (hora local de CDMX, -06:00). Duración en minutos entre paréntesis. */
export const CITA = {
  hoyPorMarcar: 'c0050000-0000-4000-8000-000000000001', //  hoy 10:00 Toño Corte Carlos, confirmada, ya pasó (30)
  hoyFutura: 'c0050000-0000-4000-8000-000000000002', //     hoy 16:00 Toño Corte Luis, confirmada (30)
  ayerMemo: 'c0050000-0000-4000-8000-000000000003', //      ayer 11:00 Memo Barba Carlos, atendida $100 (20)
  ayerTono: 'c0050000-0000-4000-8000-000000000004', //      ayer 12:00 Toño Corte Rafa, atendida $150 (30)
  ayerNoVino: 'c0050000-0000-4000-8000-000000000005', //    ayer 13:00 Toño Corte Luis, no_vino $150 (30)
  hoyAtendida: 'c0050000-0000-4000-8000-000000000006', //   hoy 09:00 Memo Corte Rafa, atendida $150 (30)
  hoyCancelada: 'c0050000-0000-4000-8000-000000000007', //  hoy 11:00 Memo Barba Luis, cancelada $100 (20)
  mananaCarlos: 'c0050000-0000-4000-8000-000000000008', //  mañana 10:00 Toño Corte Carlos, confirmada (30)
  ayer2330: 'c0050000-0000-4000-8000-000000000009', //      ayer 23:30 Memo Corte Rafa, atendida $150 (30) — cuenta ayer
  hoy0000: 'c0050000-0000-4000-8000-000000000010', //       hoy 00:00 Memo Corte Rafa, atendida $150 (30) — cuenta hoy
  domingoNoche: 'c0050000-0000-4000-8000-000000000011', //  dom 13 dic 23:00 Memo Corte Rafa, confirmada (30) — última hora de la semana
  lunes0000: 'c0050000-0000-4000-8000-000000000012', //     lun 14 dic 00:00 Memo Corte Carlos, confirmada (30) — ya es otra semana
  dic3: 'c0050000-0000-4000-8000-000000000013', //          jue 3 dic 11:00 Toño Corte Luis, atendida $150 (30) — solo mes
  dic5: 'c0050000-0000-4000-8000-000000000014', //          sáb 5 dic 12:00 Toño Corte Rafa, cancelada $150 (30) — solo mes
  nov30: 'c0050000-0000-4000-8000-000000000015', //         lun 30 nov 20:00 Memo Corte Carlos, atendida $150 (30) — fuera del mes
};

const mx = (dia: string, hhmm: string) => `${dia}T${hhmm}:00-06:00`;

const DATOS = `
  INSERT INTO negocio (id, slug, nombre, giro) VALUES ('${A}', 'panel-a', 'Barbería A', 'barbería'), ('${B}', 'panel-b', 'Spa B', 'spa');
  INSERT INTO negocio (id, slug, nombre, giro, zona_horaria) VALUES ('${T}', 'panel-tokio', 'Tokio', 'spa', 'Asia/Tokyo');
  INSERT INTO persona (id, negocio_id, nombre) VALUES ('${TONO}', '${A}', 'Toño'), ('${MEMO}', '${A}', 'Memo');
  INSERT INTO servicio (id, negocio_id, nombre, duracion_min, precio_centavos) VALUES
    ('${CORTE}', '${A}', 'Corte', 30, 15000), ('${BARBA}', '${A}', 'Barba', 20, 10000);
  -- Lunes a sábado de 10 a 20 h para los dos (600 min cada uno por día).
  INSERT INTO horario (negocio_id, persona_id, dia_semana, abre, cierra)
    SELECT '${A}', p, d, '10:00', '20:00' FROM unnest(ARRAY['${TONO}', '${MEMO}']::uuid[]) p, generate_series(1, 6) d;
  INSERT INTO cliente (id, negocio_id, nombre, telefono, creado) VALUES
    ('${CARLOS}', '${A}', 'Carlos Mendoza', '3312345601', '${mx('2026-12-02', '10:00')}'),
    ('${LUIS}', '${A}', 'Luis Ortega', '3312345602', '${mx('2026-12-08', '10:00')}'),
    ('${RAFA}', '${A}', 'Rafa Núñez', '3312345603', '${mx(HOY, '08:00')}'),
    ('${NUEVO}', '${A}', 'Nuevo Domingo', '3312345604', '${mx('2026-12-13', '23:00')}'),
    ('${VIEJO}', '${A}', 'Viejo Noviembre', '3312345605', '${mx('2026-11-30', '20:00')}');
  INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, precio_centavos) VALUES
    ('${CITA.hoyPorMarcar}', '${A}', '${TONO}', '${CORTE}', '${CARLOS}', '${mx(HOY, '10:00')}', '${mx(HOY, '10:30')}', 'confirmada', 15000),
    ('${CITA.hoyFutura}',    '${A}', '${TONO}', '${CORTE}', '${LUIS}',   '${mx(HOY, '16:00')}', '${mx(HOY, '16:30')}', 'confirmada', 15000),
    ('${CITA.ayerMemo}',     '${A}', '${MEMO}', '${BARBA}', '${CARLOS}', '${mx(AYER, '11:00')}', '${mx(AYER, '11:20')}', 'atendida', 10000),
    ('${CITA.ayerTono}',     '${A}', '${TONO}', '${CORTE}', '${RAFA}',   '${mx(AYER, '12:00')}', '${mx(AYER, '12:30')}', 'atendida', 15000),
    ('${CITA.ayerNoVino}',   '${A}', '${TONO}', '${CORTE}', '${LUIS}',   '${mx(AYER, '13:00')}', '${mx(AYER, '13:30')}', 'no_vino', 15000),
    ('${CITA.hoyAtendida}',  '${A}', '${MEMO}', '${CORTE}', '${RAFA}',   '${mx(HOY, '09:00')}', '${mx(HOY, '09:30')}', 'atendida', 15000),
    ('${CITA.hoyCancelada}', '${A}', '${MEMO}', '${BARBA}', '${LUIS}',   '${mx(HOY, '11:00')}', '${mx(HOY, '11:20')}', 'cancelada', 10000),
    ('${CITA.mananaCarlos}', '${A}', '${TONO}', '${CORTE}', '${CARLOS}', '${mx(MANANA, '10:00')}', '${mx(MANANA, '10:30')}', 'confirmada', 15000),
    ('${CITA.ayer2330}',     '${A}', '${MEMO}', '${CORTE}', '${RAFA}',   '${mx(AYER, '23:30')}', '${mx(HOY, '00:00')}', 'atendida', 15000),
    ('${CITA.hoy0000}',      '${A}', '${MEMO}', '${CORTE}', '${RAFA}',   '${mx(HOY, '00:00')}', '${mx(HOY, '00:30')}', 'atendida', 15000),
    ('${CITA.domingoNoche}', '${A}', '${MEMO}', '${CORTE}', '${RAFA}',   '${mx('2026-12-13', '23:00')}', '${mx('2026-12-13', '23:30')}', 'confirmada', 15000),
    ('${CITA.lunes0000}',    '${A}', '${MEMO}', '${CORTE}', '${CARLOS}', '${mx('2026-12-14', '00:00')}', '${mx('2026-12-14', '00:30')}', 'confirmada', 15000),
    ('${CITA.dic3}',         '${A}', '${TONO}', '${CORTE}', '${LUIS}',   '${mx('2026-12-03', '11:00')}', '${mx('2026-12-03', '11:30')}', 'atendida', 15000),
    ('${CITA.dic5}',         '${A}', '${TONO}', '${CORTE}', '${RAFA}',   '${mx('2026-12-05', '12:00')}', '${mx('2026-12-05', '12:30')}', 'cancelada', 15000),
    ('${CITA.nov30}',        '${A}', '${MEMO}', '${CORTE}', '${CARLOS}', '${mx('2026-11-30', '20:00')}', '${mx('2026-11-30', '20:30')}', 'atendida', 15000);
  INSERT INTO nota_cliente (id, negocio_id, cliente_id, texto, creado) VALUES
    ('e0050000-0000-4000-8000-0000000000a1', '${A}', '${CARLOS}', 'prefiere navaja', '${mx(AYER, '11:30')}');
  INSERT INTO persona (id, negocio_id, nombre) VALUES ('${B_PERSONA}', '${B}', 'Otra');
  INSERT INTO servicio (id, negocio_id, nombre, duracion_min, precio_centavos) VALUES ('${B_SERVICIO}', '${B}', 'Masaje', 60, 50000);
  INSERT INTO cliente (id, negocio_id, nombre, telefono, creado) VALUES ('${B_CLIENTE}', '${B}', 'Cliente Secreto', '5500000001', '${mx(HOY, '08:00')}');
  INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, precio_centavos) VALUES
    ('${B_CITA}', '${B}', '${B_PERSONA}', '${B_SERVICIO}', '${B_CLIENTE}', '${mx(HOY, '09:00')}', '${mx(HOY, '10:00')}', 'confirmada', 50000),
    ('c0050000-0000-4000-8000-0000000000b2', '${B}', '${B_PERSONA}', '${B_SERVICIO}', '${B_CLIENTE}', '${mx(AYER, '09:00')}', '${mx(AYER, '10:00')}', 'atendida', 50000);
  INSERT INTO nota_cliente (negocio_id, cliente_id, texto) VALUES ('${B}', '${B_CLIENTE}', 'nota secreta de B');
  INSERT INTO persona (id, negocio_id, nombre) VALUES ('${T_PERSONA}', '${T}', 'Aiko');
  INSERT INTO servicio (id, negocio_id, nombre, duracion_min, precio_centavos) VALUES ('${T_SERVICIO}', '${T}', 'Masaje', 60, 80000);
  INSERT INTO cliente (id, negocio_id, nombre, telefono) VALUES ('${T_CLIENTE}', '${T}', 'Cliente Tokio', '8100000001');
`;

export interface Montaje {
  b: BaseLocal;
  app: ReturnType<typeof crearApp>;
  puertos: PuertosSimulados;
  reloj: RelojFijo;
  /** ExecutionContext simulado: `await m.ec.esperar()` espera las tareas en segundo plano (avisos, llenahuecos). */
  ec: SegundoPlanoSimulado;
  /** Mueve el reloj a un instante exacto. */
  fijar: (instante: Date) => void;
  pedir: (ruta: string, init?: RequestInit) => Promise<Response>;
  sesion: (negocio: string) => Promise<string>;
  /** Como dueño de tablas (se salta el RLS): preparar o revisar datos. */
  comoDueno: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
}

export async function montar(): Promise<Montaje> {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const b = await crearBaseLocal();
  await b.pg.exec(DATOS);
  const reloj = new RelojFijo(AHORA);
  const puertos = crearPuertosSimulados({ sql: b.sql, reloj });
  const app = crearApp(puertos);
  app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
  const ec = new SegundoPlanoSimulado();
  const pedir = (ruta: string, init: RequestInit = {}) => Promise.resolve(app.request(ruta, init, ENV, ec));
  const sesiones = new Map<string, string>();
  const sesion = async (negocio: string) => {
    if (!sesiones.has(negocio)) {
      const r = await pedir(`/prueba/sesion/${negocio}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN } });
      sesiones.set(negocio, (r.headers.get('set-cookie') ?? '').split(';')[0]!);
    }
    return sesiones.get(negocio)!;
  };
  const comoDueno = async <T>(sql: string, params: unknown[] = []) =>
    (params.length ? (await b.pg.query<T>(sql, params)).rows : ((await b.pg.exec(sql)).at(-1)?.rows ?? [])) as T[];
  const fijar = (instante: Date) => reloj.avanzar(instante.getTime() - reloj.ahora().getTime());
  return { b, app, puertos, reloj, ec, fijar, pedir, sesion, comoDueno };
}

export const get = (m: Montaje, ruta: string, negocio = A) => m.sesion(negocio).then((cookie) => m.pedir(ruta, { headers: { cookie } }));
export const post = (m: Montaje, ruta: string, cuerpo: unknown = {}, negocio = A) =>
  m.sesion(negocio).then((cookie) => m.pedir(ruta, {
    method: 'POST', headers: { cookie, origin: ORIGEN, 'content-type': 'application/json' }, body: JSON.stringify(cuerpo),
  }));
