// T-020 · API de reservas con app.request() + base local PGlite (RLS real, sin red), por la crearApp de main.
// Las horas usan el "ahora" real porque las funciones SQL comparan con now().
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AgendaEsquema, CitaCanceladaEsquema, CitaCreadaEsquema, DisponibilidadEsquema, ErrorApiEsquema,
} from '@deskathon/shared';
import { crearApp } from '../../src/index';
import { abrirSesion, type EventoInterno } from '../../src/base';
import {
  crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal, type PuertosSimulados,
} from '../../src/base/simulados';
import { entorno, GUERO, LUPITA, pasaContrato } from '../apoyo';

const ZONA = 'America/Mexico_City';
const G = 'el-guero-barberia';
const SC = '40000000-0000-4000-8000-000000000001'; // Corte 30 min $150
const SB = '40000000-0000-4000-8000-000000000002'; // Barba (Toño no la hace)
const BETO = '20000000-0000-4000-8000-000000000001';
const TONO = '20000000-0000-4000-8000-000000000002';
const MEMO = '20000000-0000-4000-8000-000000000003';
const L_PERSONA = '20000000-0000-4000-8000-000000000201';
const L_SERVICIO = '40000000-0000-4000-8000-000000000201';
const L_CITA = 'cccccccc-0000-4000-8000-0000000000b1';
const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });

let b: BaseLocal;
let app: ReturnType<typeof crearApp>;
let puertos: PuertosSimulados;
let ec = new SegundoPlanoSimulado();

/** Día local del negocio dentro de n días, 'AAAA-MM-DD'. */
const dia = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(Date.now() + n * 864e5));
const esDomingo = (n: number) => new Date(`${dia(n)}T12:00:00Z`).getUTCDay() === 0;
/** Instante ISO de ese día a las HH:MM locales (Ciudad de México = UTC-6 todo el año). */
const a = (n: number, hhmm: string) => new Date(`${dia(n)}T${hhmm}:00-06:00`).toISOString();
// Día de prueba a 8 días; si cae domingo (cerrado), el siguiente.
const D = esDomingo(8) ? 9 : 8;

const pedir = (ruta: string, init: RequestInit = {}) => app.request(ruta, init, ENV, ec);
const post = (cuerpo?: unknown, cookie?: string): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGEN, ...(cookie ? { cookie } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});
const reservar = (cuerpo: Record<string, unknown>, slug = G) =>
  pedir(`/negocios/${slug}/citas`, post({ servicio_id: SC, nombre: 'Ana', telefono: '3398765432', ...cuerpo }));
const disponibles = async (q: string, slug = G) => {
  const r = await pedir(`/negocios/${slug}/disponibilidad?${q}`);
  expect(r.status).toBe(200);
  return DisponibilidadEsquema.parse(await r.json());
};
async function sesion(id: string): Promise<string> {
  const r = await pedir(`/prueba/sesion/${id}`, post());
  return (r.headers.get('set-cookie') ?? '').split(';')[0]!;
}
async function error(r: Response, estado: number, codigo: string) {
  expect(r.status).toBe(estado);
  const j = ErrorApiEsquema.parse(await r.json());
  expect(j.error.codigo).toBe(codigo);
  return j.error;
}

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  b = await crearBaseLocal();
  // Una cita de Uñas Lupita (segundo negocio) para probar aislamiento.
  await b.pg.query(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
    VALUES ($1, $2, $3, $4, '60000000-0000-4000-8000-000000000201', now() + interval '2 days', now() + interval '2 days 1 hour')`,
    [L_CITA, LUPITA, L_PERSONA, L_SERVICIO]);
  puertos = crearPuertosSimulados({ sql: b.sql, reloj: new RelojFijo(new Date()) });
  app = crearApp(puertos);
  app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

describe('disponibilidad (R1–R6)', () => {
  it('horas por persona, sin sesión; "quien sea" junta a todos en orden de asignación', async () => {
    const d = await disponibles(`servicio=${SC}&fecha=${dia(D)}`);
    expect(d.fecha).toBe(dia(D));
    expect(d.zona_horaria).toBe(ZONA);
    expect(d.horas.find((h) => h.inicio === a(D, '10:00'))?.personas).toEqual([BETO, MEMO, TONO]);
    expect(d.horas.some((h) => h.inicio === a(D, '10:15'))).toBe(true); // pasos de 15 min
    expect(d.horas.some((h) => h.inicio === a(D, '19:45'))).toBe(false); // no cabe antes de las 20:00
  });
  it('solo horas: no trae datos de clientes (R6)', async () => {
    const r = await pedir(`/negocios/${G}/disponibilidad?servicio=${SC}&fecha=${dia(0)}`);
    expect(await r.text()).not.toMatch(/Carlos|5501|token/i);
  });
  it('con persona elegida solo esa persona', async () => {
    const d = await disponibles(`servicio=${SC}&fecha=${dia(D)}&persona=${TONO}`);
    expect(d.horas.length).toBeGreaterThan(0);
    expect(d.horas.every((h) => h.personas.length === 1 && h.personas[0] === TONO)).toBe(true);
  });
  it('persona que no hace el servicio: sin horas (R3)', async () => {
    expect((await disponibles(`servicio=${SB}&fecha=${dia(D)}&persona=${TONO}`)).horas).toEqual([]);
  });
  it('día que ya pasó: nada (R4)', async () => {
    expect((await disponibles(`servicio=${SC}&fecha=${dia(-1)}`)).horas).toEqual([]);
  });
  it('las citas de la semilla quitan esa hora (mañana 10:00 Toño ocupado)', async () => {
    const d = await disponibles(`servicio=${SC}&fecha=${dia(1)}&persona=${TONO}`);
    expect(d.horas.some((h) => h.inicio === a(1, '10:00'))).toBe(false);
    if (!esDomingo(1)) expect(d.horas.some((h) => h.inicio === a(1, '11:00'))).toBe(true);
  });
  it('errores: negocio no existe 404; servicio ajeno, fecha mala o servicio no-id 400', async () => {
    await error(await pedir(`/negocios/nada/disponibilidad?servicio=${SC}&fecha=${dia(D)}`), 404, 'NO_ENCONTRADO');
    await error(await pedir(`/negocios/${G}/disponibilidad?servicio=${L_SERVICIO}&fecha=${dia(D)}`), 400, 'DATOS_INVALIDOS');
    const e = await error(await pedir(`/negocios/${G}/disponibilidad?servicio=${SC}&fecha=mañana`), 400, 'DATOS_INVALIDOS');
    expect(e.campos?.[0]?.campo).toBe('fecha');
  });
});

describe('crear cita (R7–R11)', () => {
  it('crea y responde resumen + liga; la hora deja de ofrecerse', async () => {
    const r = await reservar({ persona_id: TONO, inicio: a(D, '11:00') });
    expect(r.status).toBe(201);
    const c = CitaCreadaEsquema.parse(await r.json());
    expect(c.cita.persona).toEqual({ id: TONO, nombre: 'Toño' });
    expect(c.cita.servicio.nombre).toBe('Corte');
    expect(c.cita.fin).toBe(a(D, '11:30'));
    expect(c.cita.precio_centavos).toBe(15000);
    // T-090: interno se entera de la cita nueva (sin datos personales; el día es el de hoy en la zona del negocio).
    await ec.esperar();
    const ev = puertos.avisoInterno.eventos.find((e) => e.tipo === 'cita_creada' && e.datos.cita_id === c.cita.id);
    expect(ev).toEqual({ tipo: 'cita_creada', negocio_id: GUERO, datos: {
      cita_id: c.cita.id, servicio_id: SC, monto_centavos: 15000, moneda: 'MXN', ocurrio_en: expect.any(String), dia: dia(0),
    } });
    expect(await pasaContrato(ev!)).toBe(true);
    const d = await disponibles(`servicio=${SC}&fecha=${dia(D)}&persona=${TONO}`);
    expect(d.horas.some((h) => h.inicio === a(D, '11:00'))).toBe(false);
    expect(d.horas.some((h) => h.inicio === a(D, '10:45'))).toBe(false); // se enciman 15 min
    expect(d.horas.some((h) => h.inicio === a(D, '11:30'))).toBe(true);
  });
  it('R9: dos reservas a la vez a la misma persona y hora → una 201, otra 409', async () => {
    const [x, y] = await Promise.all([
      reservar({ persona_id: TONO, inicio: a(D, '12:00'), telefono: '3300000091' }),
      reservar({ persona_id: TONO, inicio: a(D, '12:00'), telefono: '3300000092' }),
    ]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
    const e = await error(x.status === 409 ? x : y, 409, 'CONFLICTO');
    expect(e.mensaje).toMatch(/ocup/);
  });
  it('"con quien sea": asigna a la primera libre y, si no queda nadie, 409 (R5, R10)', async () => {
    const t = a(D, '10:00');
    const ids: string[] = [];
    for (const [tel, persona] of [['3300000071', undefined], ['3300000072', 'cualquiera'], ['3300000073', null]] as const) {
      ids.push(CitaCreadaEsquema.parse(await (await reservar({ inicio: t, telefono: tel, persona_id: persona })).json()).cita.persona.id);
    }
    expect(ids).toEqual([BETO, MEMO, TONO]);
    await error(await reservar({ inicio: t, telefono: '3300000074' }), 409, 'CONFLICTO');
  });
  it('hora pasada o muy pronto (menos de 30 min) → 400 (R4/R11)', async () => {
    expect((await error(await reservar({ persona_id: TONO, inicio: a(-1, '12:00') }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/pas/);
    const pronto = new Date(Date.now() + 10 * 60_000).toISOString();
    expect((await error(await reservar({ persona_id: TONO, inicio: pronto }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/pronto/);
  });
  it('fuera de horario, persona que no hace el servicio, servicio ajeno → 400 en español', async () => {
    expect((await error(await reservar({ persona_id: TONO, inicio: a(D, '22:00') }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/horario/);
    expect((await error(await reservar({ servicio_id: SB, persona_id: TONO, inicio: a(D, '13:00') }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/no hace/);
    expect((await error(await reservar({ servicio_id: L_SERVICIO, inicio: a(D, '13:00') }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/servicio/i);
  });
  it('contrato: teléfono corto o cuerpo raro → 400 con campos; negocio inexistente → 404', async () => {
    const e = await error(await reservar({ inicio: a(D, '13:00'), telefono: '123' }), 400, 'DATOS_INVALIDOS');
    expect(e.campos?.[0]?.campo).toBe('telefono');
    await error(await pedir(`/negocios/${G}/citas`, { ...post(), body: 'no-json' }), 400, 'DATOS_INVALIDOS');
    await error(await reservar({ inicio: a(D, '13:00') }, 'nada'), 404, 'NO_ENCONTRADO');
  });
  it('candado CSRF de main: sin Origin de la lista → 403', async () => {
    const r = await pedir(`/negocios/${G}/citas`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    await error(r, 403, 'PROHIBIDO');
  });
  it('mismo teléfono reutiliza al cliente (R8), también con el formato de la semilla', async () => {
    await reservar({ persona_id: MEMO, inicio: a(D, '16:00'), telefono: '3300000081', nombre: 'Rita' });
    await reservar({ persona_id: MEMO, inicio: a(D, '16:30'), telefono: '33 0000 0081', nombre: 'Rita' });
    const n = (await b.pg.query<{ n: number }>(`SELECT count(*)::int n FROM cliente WHERE negocio_id = $1 AND telefono = '3300000081'`, [GUERO])).rows[0]!.n;
    expect(n).toBe(1);
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: BETO, inicio: a(D, '17:00'), telefono: '+52 55 5501 0001', nombre: 'José Luis Hernández' })).json());
    const [f] = (await b.pg.query<{ cliente_id: string }>(`SELECT cliente_id FROM cita WHERE id = $1`, [c.cita.id])).rows;
    expect(f!.cliente_id).toBe('60000000-0000-4000-8000-000000000001');
  });
  it('negocio sin publicar (en alta): no muestra horas ni acepta reservas → 404', async () => {
    await b.pg.query(`UPDATE negocio SET publicado_en = NULL WHERE id = $1`, [LUPITA]);
    await error(await pedir(`/negocios/unas-lupita/disponibilidad?servicio=${L_SERVICIO}&fecha=${dia(D)}`), 404, 'NO_ENCONTRADO');
    await error(await reservar({ servicio_id: L_SERVICIO, inicio: a(D, '13:00') }, 'unas-lupita'), 404, 'NO_ENCONTRADO');
    await b.pg.query(`UPDATE negocio SET publicado_en = now() WHERE id = $1`, [LUPITA]);
  });
});

describe('llave de intento (reintentar no aparta dos citas)', () => {
  // Otro día distinto de D (y no domingo) para no chocar con las pruebas de arriba.
  const D2 = esDomingo(D + 1) ? D + 2 : D + 1;
  const citasA = async (inicio: string) =>
    (await b.pg.query<{ n: number }>(`SELECT count(*)::int n FROM cita WHERE negocio_id = $1 AND inicio = $2 AND estado = 'confirmada'`, [GUERO, inicio])).rows[0]!.n;

  it('misma llave 2 veces seguidas: 1 sola cita, misma respuesta (201) y la liga sigue sirviendo', async () => {
    const llave_intento = crypto.randomUUID();
    const t = a(D2, '10:00');
    const r1 = await reservar({ persona_id: TONO, inicio: t, telefono: '3300000301', llave_intento });
    const r2 = await reservar({ persona_id: TONO, inicio: t, telefono: '3300000301', llave_intento });
    expect([r1.status, r2.status]).toEqual([201, 201]);
    const j1 = await r1.json() as Record<string, unknown>;
    const j2 = await r2.json() as Record<string, unknown>;
    expect(j1).not.toHaveProperty('repetida'); // la primera respuesta queda igual que antes
    expect(j2.repetida).toBe(true);
    const c1 = CitaCreadaEsquema.parse(j1), c2 = CitaCreadaEsquema.parse(j2);
    expect(c2.cita).toEqual(c1.cita);
    expect(c2.token_cancelar).toBe(c1.token_cancelar);
    expect(await citasA(t)).toBe(1);
    // La liga del reintento cancela la cita.
    const can = await pedir(`/citas/cancelar/${c2.token_cancelar}`, post());
    expect(can.status).toBe(200);
  });
  it('misma llave 2 veces a la vez: 1 sola cita', async () => {
    const llave_intento = crypto.randomUUID();
    const t = a(D2, '11:00');
    const [x, y] = await Promise.all([
      reservar({ inicio: t, telefono: '3300000302', llave_intento }),
      reservar({ inicio: t, telefono: '3300000302', llave_intento }),
    ]);
    expect([x.status, y.status]).toEqual([201, 201]);
    const [cx, cy] = [CitaCreadaEsquema.parse(await x.json()), CitaCreadaEsquema.parse(await y.json())];
    expect(cx.cita.id).toBe(cy.cita.id);
    expect(cx.token_cancelar).toBe(cy.token_cancelar);
    expect(await citasA(t)).toBe(1);
  });
  it('"con quien sea" reintentado con la misma llave no aparta con otro barbero', async () => {
    const llave_intento = crypto.randomUUID();
    const t = a(D2, '12:00');
    const c1 = CitaCreadaEsquema.parse(await (await reservar({ inicio: t, persona_id: 'cualquiera', telefono: '3300000303', llave_intento })).json());
    const c2 = CitaCreadaEsquema.parse(await (await reservar({ inicio: t, persona_id: 'cualquiera', telefono: '3300000303', llave_intento })).json());
    expect(c1.cita.persona.id).toBe(BETO);
    expect(c2.cita.persona.id).toBe(BETO);
    expect(c2.cita.id).toBe(c1.cita.id);
    expect(c2.repetida).toBe(true);
    expect(await citasA(t)).toBe(1);
  });
  it('llaves distintas a la misma hora y persona siguen dando 409', async () => {
    const t = a(D2, '13:00');
    expect((await reservar({ persona_id: MEMO, inicio: t, telefono: '3300000304', llave_intento: crypto.randomUUID() })).status).toBe(201);
    await error(await reservar({ persona_id: MEMO, inicio: t, telefono: '3300000305', llave_intento: crypto.randomUUID() }), 409, 'CONFLICTO');
  });
  it('la misma llave en otro negocio no choca', async () => {
    const llave_intento = crypto.randomUUID();
    // Lupita abre de martes a sábado: un día después de D2 que caiga ahí.
    let DL = D2 + 1;
    while (![2, 3, 4, 5, 6].includes(new Date(`${dia(DL)}T12:00:00Z`).getUTCDay())) DL++;
    const g = await reservar({ persona_id: TONO, inicio: a(DL, '14:00'), telefono: '3300000306', llave_intento });
    const l = await reservar({ servicio_id: L_SERVICIO, inicio: a(DL, '14:00'), telefono: '3300000306', llave_intento }, 'unas-lupita');
    expect([g.status, l.status]).toEqual([201, 201]);
    const [cg, cl] = [CitaCreadaEsquema.parse(await g.json()), CitaCreadaEsquema.parse(await l.json())];
    expect(cl.cita.id).not.toBe(cg.cita.id);
    expect(cl.repetida).toBeUndefined();
  });
  it('sin llave: como hoy (la segunda a la misma hora y persona da 409)', async () => {
    const t = a(D2, '15:00');
    const r = await reservar({ persona_id: TONO, inicio: t, telefono: '3300000307' });
    expect(r.status).toBe(201);
    expect(await r.json()).not.toHaveProperty('repetida');
    await error(await reservar({ persona_id: TONO, inicio: t, telefono: '3300000307' }), 409, 'CONFLICTO');
  });
  it('la llave usada para otra hora → 409; llave que no es UUID → 400 con campo', async () => {
    const llave_intento = crypto.randomUUID();
    expect((await reservar({ persona_id: MEMO, inicio: a(D2, '16:00'), telefono: '3300000308', llave_intento })).status).toBe(201);
    const e = await error(await reservar({ persona_id: MEMO, inicio: a(D2, '17:00'), telefono: '3300000308', llave_intento }), 409, 'CONFLICTO');
    expect(e.mensaje).toMatch(/intento/);
    const m = await error(await reservar({ persona_id: MEMO, inicio: a(D2, '18:00'), llave_intento: 'abc' }), 400, 'DATOS_INVALIDOS');
    expect(m.campos?.[0]?.campo).toBe('llave_intento');
  });
});

describe('cancelar con la liga (R13, R15, R16)', () => {
  let token: string;
  let citaId: string;

  it('cancela, libera la hora y avisa en segundo plano con rastreo', async () => {
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: TONO, inicio: a(D, '14:00'), telefono: '3300000061' })).json());
    token = c.token_cancelar;
    citaId = c.cita.id;
    ec = new SegundoPlanoSimulado();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    log.mockClear();
    const r = await pedir(`/citas/cancelar/${token}`, { ...post(), headers: { ...post().headers, 'x-rastreo': 'rastreo-cancelar-001' } });
    expect(r.status).toBe(200);
    expect(CitaCanceladaEsquema.parse(await r.json())).toEqual({ ok: true, estado: 'cancelada' });
    await ec.esperar();
    const linea = log.mock.calls.map((x) => JSON.parse(String(x[0]))).find((l) => l.evento === 'cita_cancelada');
    expect(linea).toMatchObject({ rastreo: 'rastreo-cancelar-001', cita_id: citaId, cancelada_por: 'cliente' });
    const ev = puertos.avisoInterno.eventos.find((e) => e.tipo === 'cita_cancelada' && e.datos.cita_id === citaId);
    // T-090: al puerto solo va lo del contrato (persona, horas, quién canceló y rastreo se quedan en el log de arriba).
    expect(ev).toEqual({ tipo: 'cita_cancelada', negocio_id: GUERO, datos: { cita_id: citaId, servicio_id: SC, ocurrio_en: expect.any(String), dia: dia(0) } });
    expect(await pasaContrato(ev!)).toBe(true);
    const d = await disponibles(`servicio=${SC}&fecha=${dia(D)}&persona=${TONO}`);
    expect(d.horas.some((h) => h.inicio === a(D, '14:00'))).toBe(true);
  });
  it('otra vez: ya estaba cancelada (409), sin revelar datos', async () => {
    const e = await error(await pedir(`/citas/cancelar/${token}`, post()), 409, 'CONFLICTO');
    expect(e.mensaje).toMatch(/ya estaba cancelada/);
    expect(JSON.stringify(e)).not.toMatch(/Toño|3300000061/);
  });
  it('liga inválida → 404 (también con caracteres raros)', async () => {
    await error(await pedir('/citas/cancelar/zzz', post()), 404, 'NO_ENCONTRADO');
    await error(await pedir(`/citas/cancelar/${encodeURIComponent("x' OR 1=1 --")}`, post()), 404, 'NO_ENCONTRADO');
  });
  it('cita que ya pasó → 409 (se mueve 3 días atrás para no chocar con las citas de hoy)', async () => {
    await b.pg.query(`UPDATE cita SET inicio = now() - interval '72 hours', fin = now() - interval '71 hours' WHERE token_cancelar = 'demo-man-alejandro'`);
    const e = await error(await pedir('/citas/cancelar/demo-man-alejandro', post()), 409, 'CONFLICTO');
    expect(e.mensaje).toMatch(/ya pasó/);
  });
  it('responder no espera al aviso (R12): el gancho puede tardar', async () => {
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: MEMO, inicio: a(D, '17:00'), telefono: '3300000062' })).json());
    let soltar!: () => void;
    const lento = new Promise<void>((r) => { soltar = r; });
    const original = puertos.avisoInterno.avisar.bind(puertos.avisoInterno);
    const espia = vi.spyOn(puertos.avisoInterno, 'avisar').mockImplementation(async (e: EventoInterno) => { await lento; await original(e); });
    ec = new SegundoPlanoSimulado();
    const r = await pedir(`/citas/cancelar/${c.token_cancelar}`, post());
    expect(r.status).toBe(200);
    expect(ec.pendientes).toBe(1);
    soltar();
    await ec.esperar();
    espia.mockRestore();
    expect(puertos.avisoInterno.eventos.some((e) => e.datos.cita_id === c.cita.id)).toBe(true);
  });
  it('si el gancho falla, se registra el error y la cancelación ya quedó', async () => {
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: MEMO, inicio: a(D, '17:30'), telefono: '3300000063' })).json());
    const espia = vi.spyOn(puertos.avisoInterno, 'avisar').mockRejectedValue(new Error('api-interna caída'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    ec = new SegundoPlanoSimulado();
    const r = await pedir(`/citas/cancelar/${c.token_cancelar}`, post());
    expect(r.status).toBe(200);
    await ec.esperar();
    expect(err.mock.calls.map((x) => String(x[0])).some((l) => l.includes('segundo_plano_falla'))).toBe(true);
    espia.mockRestore();
    err.mockRestore();
  });
});

describe('dueño: agenda, cancelar y crear a mano (R14, R17, R18)', () => {
  const rango = () => `desde=${encodeURIComponent(a(-1, '00:00'))}&hasta=${encodeURIComponent(a(D + 1, '00:00'))}`;

  it('sin sesión → 401', async () => {
    await error(await pedir(`/citas?${rango()}`), 401, 'NO_AUTORIZADO');
    await error(await pedir('/citas', post({ servicio_id: SC, inicio: a(D, '18:00'), nombre: 'X', telefono: '3300000000' })), 401, 'NO_AUTORIZADO');
    await error(await pedir(`/citas/${L_CITA}/cancelar`, post()), 401, 'NO_AUTORIZADO');
  });
  it('R17: A ve solo sus citas (con cliente, persona y servicio); B solo las suyas', async () => {
    const ga = AgendaEsquema.parse(await (await pedir(`/citas?${rango()}`, { headers: { cookie: await sesion(GUERO) } })).json());
    expect(ga.citas.length).toBeGreaterThanOrEqual(6);
    expect(ga.citas.some((c) => c.id === L_CITA)).toBe(false);
    expect(ga.citas.find((c) => c.cliente.nombre === 'Juan Carlos Ramírez' && c.persona.nombre === 'Toño' && c.servicio.nombre === 'Corte')).toBeDefined();
    expect(ga.citas.map((c) => c.inicio)).toEqual([...ga.citas.map((c) => c.inicio)].sort());

    const gb = AgendaEsquema.parse(await (await pedir(`/citas?${rango()}`, { headers: { cookie: await sesion(LUPITA) } })).json());
    expect(gb.citas.map((c) => c.id)).toEqual([L_CITA]);
    expect(gb.citas[0]!.cliente.nombre).toBe('Daniela Ortiz');
  });
  it('la sesión de demostración no recibe teléfonos de clientes; fuera de la demo sí', async () => {
    const demo = AgendaEsquema.parse(await (await pedir(`/citas?${rango()}`, { headers: { cookie: await sesion(GUERO) } })).json());
    expect(demo.citas.length).toBeGreaterThan(0);
    expect(demo.citas.every((c) => c.cliente.telefono === null)).toBe(true);
    const sinDemo = entorno({ DEMO: '0', ORIGENES: ORIGEN });
    const real = AgendaEsquema.parse(await (await app.request(`/citas?${rango()}`, { headers: { cookie: await sesion(GUERO) } }, sinDemo, ec)).json());
    expect(real.citas.some((c) => c.cliente.telefono !== null)).toBe(true);
    const lupita = AgendaEsquema.parse(await (await pedir(`/citas?${rango()}`, { headers: { cookie: await sesion(LUPITA) } })).json());
    expect(lupita.citas[0]!.cliente.telefono).not.toBeNull();
  });
  it('agenda: rango inválido → 400', async () => {
    const cookie = await sesion(GUERO);
    await error(await pedir(`/citas?desde=${encodeURIComponent(a(2, '00:00'))}&hasta=${encodeURIComponent(a(1, '00:00'))}`, { headers: { cookie } }), 400, 'DATOS_INVALIDOS');
    await error(await pedir('/citas', { headers: { cookie } }), 400, 'DATOS_INVALIDOS');
  });
  it('R14: B no puede cancelar una cita de A (404); A sí, y avisa en segundo plano', async () => {
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: TONO, inicio: a(D, '15:00'), telefono: '3300000051' })).json());
    await error(await pedir(`/citas/${c.cita.id}/cancelar`, post(undefined, await sesion(LUPITA))), 404, 'NO_ENCONTRADO');
    await error(await pedir('/citas/no-es-uuid/cancelar', post(undefined, await sesion(LUPITA))), 404, 'NO_ENCONTRADO');

    ec = new SegundoPlanoSimulado();
    const cookie = await sesion(GUERO);
    const r = await pedir(`/citas/${c.cita.id}/cancelar`, post(undefined, cookie));
    expect(r.status).toBe(200);
    expect(CitaCanceladaEsquema.parse(await r.json()).estado).toBe('cancelada');
    await ec.esperar();
    const ev = puertos.avisoInterno.eventos.find((e) => e.tipo === 'cita_cancelada' && e.datos.cita_id === c.cita.id);
    expect(ev?.negocio_id).toBe(GUERO);
    expect(await pasaContrato(ev!)).toBe(true);
    await error(await pedir(`/citas/${c.cita.id}/cancelar`, post(undefined, cookie)), 409, 'CONFLICTO');
    const d = await disponibles(`servicio=${SC}&fecha=${dia(D)}&persona=${TONO}`);
    expect(d.horas.some((h) => h.inicio === a(D, '15:00'))).toBe(true);
  });
  it('R18: el dueño crea a mano con las mismas reglas; queda con origen panel', async () => {
    const cookie = await sesion(GUERO);
    const r = await pedir('/citas', post({ servicio_id: SC, persona_id: MEMO, inicio: a(D, '18:00'), nombre: 'Walk-in', telefono: '3300000041' }, cookie));
    expect(r.status).toBe(201);
    const c = CitaCreadaEsquema.parse(await r.json());
    expect(c.cita.persona.nombre).toBe('Memo');
    expect(c.cita.servicio.nombre).toBe('Corte');
    const ga = AgendaEsquema.parse(await (await pedir(`/citas?${rango()}`, { headers: { cookie } })).json());
    expect(ga.citas.find((x) => x.id === c.cita.id)?.origen).toBe('panel');
    await ec.esperar();
    const ev = puertos.avisoInterno.eventos.find((e) => e.tipo === 'cita_creada' && e.datos.cita_id === c.cita.id);
    expect(ev?.datos).toMatchObject({ servicio_id: SC, monto_centavos: 15000, moneda: 'MXN' });
    expect(await pasaContrato(ev!)).toBe(true);
    await error(await pedir('/citas', post({ servicio_id: SC, persona_id: MEMO, inicio: a(D, '18:15'), nombre: 'Otro', telefono: '3300000042' }, cookie)), 409, 'CONFLICTO');
    await error(await pedir('/citas', post({ servicio_id: L_SERVICIO, inicio: a(D, '18:00'), nombre: 'X', telefono: '3300000043' }, cookie)), 400, 'DATOS_INVALIDOS');
  });
  it('tras crear a mano, la sesión sigue aislada (las funciones restauraron el negocio)', async () => {
    const gb = AgendaEsquema.parse(await (await pedir(`/citas?${rango()}`, { headers: { cookie: await sesion(LUPITA) } })).json());
    expect(gb.citas.map((c) => c.id)).toEqual([L_CITA]);
  });
});
