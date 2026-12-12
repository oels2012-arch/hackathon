// T-040 · Llenahuecos de punta a punta: app.request() + base local PGlite (RLS real, sin red, sin IA).
// Todo pasa en un día futuro FIJO (D) para no depender de la hora real; el reloj de la app vive ese día a las 9 am.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AgendaEsquema, AnotadoEsquema, AvisosHuecosEsquema, CitaCreadaEsquema, ErrorApiEsquema, ListaEsperaEsquema,
  OfertaPublicaEsquema, OfertaRespondidaEsquema, RespuestaAccionAvisoEsquema, type AvisoHueco,
} from '@deskathon/shared';
import { crearApp } from '../../src/index';
import { abrirSesion } from '../../src/base';
import {
  crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal, type PuertosSimulados,
} from '../../src/base/simulados';
import { alCancelar, type CitaCanceladaEvento } from '../../src/reservas/eventos';
import { entorno, GUERO, LUPITA, pasaContrato } from '../apoyo';

const G = 'el-guero-barberia';
const SC = '40000000-0000-4000-8000-000000000001'; // Corte 30 min $150
const TONO = '20000000-0000-4000-8000-000000000002';
const LUIS = '60000000-0000-4000-8000-000000000004';
const TEL_LUIS = '+52 55 5501 0004';
const L_PERSONA = '20000000-0000-4000-8000-000000000201'; // Lupita
const L_SERVICIO = '40000000-0000-4000-8000-000000000201'; // Manicure 45
const L_CLIENTE = '60000000-0000-4000-8000-000000000202'; // Valeria
const L_CITA = 'cccccccc-0000-4000-8000-0000000004b1';
const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });

// Día fijo: miércoles 17 de marzo de 2027 (Ciudad de México = UTC-6 todo el año).
const D = '2027-03-17';
const DOW = new Date(`${D}T12:00:00Z`).getUTCDay(); // 3
const a = (hhmm: string, dia = D) => new Date(`${dia}T${hhmm}:00-06:00`).toISOString();

let b: BaseLocal;
let app: ReturnType<typeof crearApp>;
let puertos: PuertosSimulados;
let reloj: RelojFijo;
let ec = new SegundoPlanoSimulado();
let A = '', B = ''; // cookies: El Güero, Uñas Lupita

const pedir = (ruta: string, init: RequestInit = {}) => app.request(ruta, init, ENV, ec);
const conCuerpo = (metodo: string, cuerpo?: unknown, cookie?: string): RequestInit => ({
  method: metodo,
  headers: { 'content-type': 'application/json', origin: ORIGEN, ...(cookie ? { cookie } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});
const post = (ruta: string, cuerpo?: unknown, cookie?: string) => pedir(ruta, conCuerpo('POST', cuerpo, cookie));
const ver = (ruta: string, cookie = A) => pedir(ruta, { headers: { cookie } });
async function error(r: Response, estado: number, codigo: string) {
  expect(r.status).toBe(estado);
  const j = ErrorApiEsquema.parse(await r.json());
  expect(j.error.codigo).toBe(codigo);
  return j.error;
}
async function avisos(cookie = A): Promise<AvisoHueco[]> {
  const r = await ver('/llenahuecos/avisos', cookie);
  expect(r.status).toBe(200);
  return AvisosHuecosEsquema.parse(await r.json()).avisos;
}
const delHueco = async (inicio: string, cookie = A) => (await avisos(cookie)).filter((x) => x.hueco.inicio === inicio);
const accion = (id: string, que: 'avisar' | 'otro' | 'dejar-libre', cookie = A) => post(`/llenahuecos/ofertas/${id}/${que}`, undefined, cookie);
const tokenDe = (x: AvisoHueco) => x.liga_demo!.split('/').pop()!;
const hh = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Anota a alguien (página pública) para Toño el día D, con franja centrada en hhmm. */
async function anotar(nombre: string, telefono: string, hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const centro = h! * 60 + m!;
  const r = await post(`/negocios/${G}/lista-espera`, {
    servicio_id: SC, persona_id: TONO, dias_semana: [DOW], hora_desde: hh(centro - 15), hora_hasta: hh(centro + 15), nombre, telefono,
  });
  expect(r.status).toBe(201);
  return AnotadoEsquema.parse(await r.json()).id;
}
/** Reserva con Toño a las hhmm de D y la cancela con la liga; espera el segundo plano. Devuelve el inicio ISO. */
async function huecoEn(hhmm: string, tel: string): Promise<string> {
  const r = await post(`/negocios/${G}/citas`, { servicio_id: SC, persona_id: TONO, inicio: a(hhmm), nombre: 'Quien cancela', telefono: tel });
  expect(r.status).toBe(201);
  const c = CitaCreadaEsquema.parse(await r.json());
  ec = new SegundoPlanoSimulado();
  expect((await post(`/citas/cancelar/${c.token_cancelar}`)).status).toBe(200);
  await ec.esperar();
  return a(hhmm);
}
async function contar(citaId: string) {
  const r = await b.pg.query<{ h: number; o: number }>(
    `SELECT (SELECT count(*)::int FROM hueco WHERE cita_cancelada_id = $1) h,
            (SELECT count(*)::int FROM oferta o JOIN hueco h ON h.id = o.hueco_id WHERE h.cita_cancelada_id = $1) o`, [citaId]);
  return r.rows[0]!;
}

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  b = await crearBaseLocal();
  // La cita del video (Carlos, 4 pm con Toño) se mueve al día D. Uñas Lupita: su propia lista y una cita en D.
  await b.pg.query(`UPDATE cita SET inicio = $1, fin = $2 WHERE token_cancelar = 'demo-carlos-corte-4pm'`, [a('16:00'), a('16:30')]);
  await b.pg.query(`INSERT INTO lista_espera (negocio_id, cliente_id, servicio_id, persona_id, dias_semana, hora_desde, hora_hasta)
    VALUES ($1, $2, $3, NULL, '{0,1,2,3,4,5,6}', '11:00', '14:00')`, [LUPITA, L_CLIENTE, L_SERVICIO]);
  await b.pg.query(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
    VALUES ($1, $2, $3, $4, '60000000-0000-4000-8000-000000000201', $5, $6)`, [L_CITA, LUPITA, L_PERSONA, L_SERVICIO, a('12:00'), a('12:45')]);
  // Lista de espera automática = Pro, Negocio o Prueba (T-111). Los dos negocios arrancan con plan de paga; el
  // bloque "plan Gratis" (al final) baja a Uñas Lupita.
  await b.pg.query(`INSERT INTO plan_negocio (negocio_id, plan) VALUES ($1, 'pro'), ($2, 'negocio') ON CONFLICT (negocio_id) DO UPDATE SET plan = excluded.plan`, [GUERO, LUPITA]);
  reloj = new RelojFijo(new Date(a('09:00')));
  puertos = crearPuertosSimulados({ sql: b.sql, reloj });
  app = crearApp(puertos);
  app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
  app.post('/prueba/al-cancelar', async (c) => {
    const ev = await c.req.json<CitaCanceladaEvento>();
    await Promise.all([alCancelar(c, ev), alCancelar(c, ev)]); // el mismo aviso dos veces a la vez
    return c.json({ ok: true });
  });
  const sesion = async (id: string) => ((await post(`/prueba/sesion/${id}`)).headers.get('set-cookie') ?? '').split(';')[0]!;
  A = await sesion(GUERO);
  B = await sesion(LUPITA);
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

describe('demo: Carlos cancela 4 pm → "Luis puede a las 4 pm, ¿le aviso?" → avisar → Luis acepta → agenda', () => {
  let aviso: AvisoHueco;
  let token = '';

  it('Luis se anota (página pública) para el día D con Toño entre 3 y 6', async () => {
    const r = await post(`/negocios/${G}/lista-espera`, {
      servicio_id: SC, persona_id: TONO, dias_semana: [DOW], hora_desde: '15:00', hora_hasta: '18:00', nombre: 'Luis Fernando Gómez', telefono: TEL_LUIS,
    });
    expect(r.status).toBe(201);
    // Ya estaba activo para Corte con Toño (semilla): se actualiza su franja, no se duplica.
    expect(AnotadoEsquema.parse(await r.json()).id).toBe('e0401000-0000-4000-8000-000000000001');
  });

  it('Carlos cancela: aparece el aviso con Luis primero y NO se le escribe a nadie', async () => {
    ec = new SegundoPlanoSimulado();
    expect((await post('/citas/cancelar/demo-carlos-corte-4pm')).status).toBe(200);
    await ec.esperar();
    expect(puertos.mensajes.enviados).toEqual([]); // ningún mensaje antes de "avisar"
    const lista = await delHueco(a('16:00'));
    expect(lista).toHaveLength(1);
    aviso = lista[0]!;
    expect(aviso.texto).toBe('Luis puede a las 4 pm, ¿le aviso?');
    expect(aviso).toMatchObject({
      estado: 'propuesta', acciones: ['avisar', 'otro', 'dejar-libre'],
      candidato: { nombre: 'Luis Fernando Gómez', servicio: 'Corte' },
      hueco: { inicio: a('16:00'), fin: a('16:30'), persona: 'Toño' },
      razon: 'pidió a Toño entre 3 y 6',
    });
    expect(aviso.liga_demo).toBeUndefined();
  });

  it('avisar: oferta enviada, liga de demo y UN mensaje a Luis por el puerto simulado', async () => {
    const r = await accion(aviso.id, 'avisar');
    expect(r.status).toBe(200);
    const j = RespuestaAccionAvisoEsquema.parse(await r.json());
    expect(j.aviso.estado).toBe('enviada');
    expect(j.aviso.acciones).toEqual([]);
    expect(j.aviso.liga_demo).toMatch(/^\/oferta\/[a-f0-9]{64}$/);
    token = tokenDe(j.aviso);
    expect(puertos.mensajes.enviados).toHaveLength(1);
    expect(puertos.mensajes.enviados[0]).toMatchObject({ a: TEL_LUIS, canal: 'whatsapp' });
    expect(puertos.mensajes.enviados[0]!.texto).toContain('se liberó un lugar a las 4 pm en El Güero Barbería');
    expect(puertos.mensajes.enviados[0]!.texto).toContain(`/oferta/${token}`);
  });

  it('doble clic en avisar: 409 y no sale un segundo mensaje', async () => {
    await error(await accion(aviso.id, 'avisar'), 409, 'CONFLICTO');
    expect(puertos.mensajes.enviados).toHaveLength(1);
  });

  it('Luis abre su liga: solo su oferta (hora, servicio, negocio), sin datos de otros', async () => {
    const r = await pedir(`/ofertas/${token}`);
    expect(r.status).toBe(200);
    const o = OfertaPublicaEsquema.parse(await r.json());
    expect(o).toMatchObject({ estado: 'enviada', inicio: a('16:00'), servicio: { nombre: 'Corte' }, persona: { nombre: 'Toño' } });
    expect(o.negocio.nombre).toBe('El Güero Barbería');
    expect(JSON.stringify(o)).not.toMatch(/Carlos|5501 000/);
  });

  it('Luis acepta: su cita aparece en la agenda (origen llenahuecos) y se avisa hueco_llenado a interno', async () => {
    ec = new SegundoPlanoSimulado();
    const r = await post(`/ofertas/${token}`, { acepta: true });
    expect(r.status).toBe(200);
    expect(OfertaRespondidaEsquema.parse(await r.json())).toEqual({ ok: true, estado: 'aceptada' });
    await ec.esperar();
    const q = `desde=${encodeURIComponent(a('00:00'))}&hasta=${encodeURIComponent(a('23:59'))}`;
    const ag = AgendaEsquema.parse(await (await ver(`/citas?${q}`)).json());
    const luis = ag.citas.find((c) => c.cliente.id === LUIS && c.inicio === a('16:00'));
    expect(luis).toMatchObject({ estado: 'confirmada', origen: 'llenahuecos', persona: { nombre: 'Toño' }, servicio: { nombre: 'Corte' } });
    const ev = puertos.avisoInterno.eventos.find((e) => e.tipo === 'hueco_llenado');
    expect(ev).toMatchObject({ negocio_id: GUERO, datos: { cita_id: luis!.id, servicio_id: SC, monto_centavos: 15000, moneda: 'MXN', dia: D } });
    expect(await pasaContrato(ev!)).toBe(true); // T-090: el emisor real lo deja pasar (antes llevaba `rastreo` y se tiraba)
    // La cita de Luis también es una cita creada para interno (citas_creadas), con el mismo precio.
    const creada = puertos.avisoInterno.eventos.find((e) => e.tipo === 'cita_creada' && e.datos.cita_id === luis!.id);
    expect(creada?.datos).toMatchObject({ servicio_id: SC, monto_centavos: 15000, moneda: 'MXN' });
    expect(await pasaContrato(creada!)).toBe(true);
    expect((await delHueco(a('16:00')))[0]!.estado).toBe('aceptada');
    const le = ListaEsperaEsquema.parse(await (await ver('/lista-espera')).json());
    expect(le.lista.some((x) => x.cliente.id === LUIS)).toBe(false); // ya fue atendido
  });

  it('la liga ya respondida → 409', async () => {
    await error(await post(`/ofertas/${token}`, { acepta: true }), 409, 'CONFLICTO');
  });
});

describe('idempotencia', () => {
  it('el mismo aviso de cancelación dos veces (a la vez y después) = un hueco y una oferta', async () => {
    await anotar('Idem Uno', '3300004001', '11:00');
    const r = await post(`/negocios/${G}/citas`, { servicio_id: SC, persona_id: TONO, inicio: a('11:00'), nombre: 'X', telefono: '3300004002' });
    const c = CitaCreadaEsquema.parse(await r.json());
    await b.pg.query(`UPDATE cita SET estado = 'cancelada' WHERE id = $1`, [c.cita.id]);
    const ev = { cita_id: c.cita.id, negocio_id: GUERO, persona_id: TONO, servicio_id: SC, inicio: a('11:00'), fin: a('11:30'), cancelada_por: 'cliente' };
    expect((await post('/prueba/al-cancelar', ev)).status).toBe(200);
    expect((await post('/prueba/al-cancelar', ev)).status).toBe(200);
    expect(await contar(c.cita.id)).toEqual({ h: 1, o: 1 });
    expect((await delHueco(a('11:00'))).map((x) => x.candidato.nombre)).toEqual(['Idem Uno']);
  });

  it('si el aviso a interno falla, el hueco se abre igual (finally)', async () => {
    await anotar('Pese Fallo', '3300004101', '10:30');
    const original = puertos.avisoInterno;
    puertos.avisoInterno = Object.assign(Object.create(original), { avisar: async () => { throw new Error('interno caído'); } });
    try {
      expect((await delHueco(await huecoEn('10:30', '3300004109'))).map((x) => x.candidato.nombre)).toEqual(['Pese Fallo']);
    } finally {
      puertos.avisoInterno = original;
    }
  });

  it('una cita que NO está cancelada no abre hueco', async () => {
    const r = await post(`/negocios/${G}/citas`, { servicio_id: SC, persona_id: TONO, inicio: a('10:00'), nombre: 'Y', telefono: '3300004003' });
    const c = CitaCreadaEsquema.parse(await r.json());
    const ev = { cita_id: c.cita.id, negocio_id: GUERO, persona_id: TONO, servicio_id: SC, inicio: a('10:00'), fin: a('10:30'), cancelada_por: 'cliente' };
    expect((await post('/prueba/al-cancelar', ev)).status).toBe(200);
    expect(await contar(c.cita.id)).toEqual({ h: 0, o: 0 });
  });
});

describe('otro, dejar libre y estados', () => {
  it('otro: salta al siguiente; dejar libre cierra; acciones inválidas → 409; nadie recibe mensaje', async () => {
    const antes = puertos.mensajes.enviados.length;
    await anotar('Primero Pérez', '3300005001', '12:00');
    await anotar('Segundo Soto', '3300005002', '12:15');
    const inicio = await huecoEn('12:00', '3300005009');
    const [p] = await delHueco(inicio);
    expect(p!.candidato.nombre).toBe('Primero Pérez');
    const r = await accion(p!.id, 'otro');
    expect(r.status).toBe(200);
    const j = RespuestaAccionAvisoEsquema.parse(await r.json());
    expect(j.aviso.estado).toBe('saltada');
    expect(j.siguiente?.candidato.nombre).toBe('Segundo Soto');
    expect(j.siguiente?.estado).toBe('propuesta');
    expect((await delHueco(inicio)).map((x) => x.candidato.nombre)).toEqual(['Segundo Soto']);
    await error(await accion(p!.id, 'otro'), 409, 'CONFLICTO'); // doble clic en otro
    await error(await accion(p!.id, 'avisar'), 409, 'CONFLICTO'); // saltada → avisar no vale
    const d = await accion(j.siguiente!.id, 'dejar-libre');
    expect(d.status).toBe(200);
    expect(RespuestaAccionAvisoEsquema.parse(await d.json()).aviso.estado).toBe('descartada');
    expect(await delHueco(inicio)).toEqual([]);
    expect(puertos.mensajes.enviados.length).toBe(antes);
  });

  it('dos clics a la vez en avisar: uno 200, otro 409, un solo mensaje', async () => {
    await anotar('Doble Clic', '3300006001', '13:00');
    const inicio = await huecoEn('13:00', '3300006009');
    const [p] = await delHueco(inicio);
    const antes = puertos.mensajes.enviados.length;
    const [x, y] = await Promise.all([accion(p!.id, 'avisar'), accion(p!.id, 'avisar')]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect(puertos.mensajes.enviados.length).toBe(antes + 1);
    expect(puertos.mensajes.enviados.at(-1)!.a).toBe('3300006001');
  });

  it('id que no existe o acción desconocida → 404', async () => {
    await error(await accion('00000000-0000-4000-8000-000000000000', 'avisar'), 404, 'NO_ENCONTRADO');
    await error(await post('/llenahuecos/ofertas/00000000-0000-4000-8000-000000000000/borrar', undefined, A), 404, 'NO_ENCONTRADO');
  });
});

describe('el cliente responde', () => {
  it('aceptar con la hora ya ocupada → 409 y el aviso queda "perdida"', async () => {
    await anotar('Tarde Torres', '3300007001', '14:00');
    const inicio = await huecoEn('14:00', '3300007009');
    const [p] = await delHueco(inicio);
    const token = tokenDe(RespuestaAccionAvisoEsquema.parse(await (await accion(p!.id, 'avisar')).json()).aviso);
    // alguien más aparta esa hora con Toño
    expect((await post(`/negocios/${G}/citas`, { servicio_id: SC, persona_id: TONO, inicio, nombre: 'Ganón', telefono: '3300007002' })).status).toBe(201);
    const e = await error(await post(`/ofertas/${token}`, { acepta: true }), 409, 'CONFLICTO');
    expect(e.mensaje).toMatch(/ya se ocupó/);
    expect((await delHueco(inicio))[0]!.estado).toBe('perdida');
  });

  it('rechaza → se propone al siguiente (sin escribirle a nadie)', async () => {
    await anotar('Rechazo Ruiz', '3300008001', '17:00');
    await anotar('Siguiente Sosa', '3300008002', '17:15');
    const inicio = await huecoEn('17:00', '3300008009');
    const [p] = await delHueco(inicio);
    const token = tokenDe(RespuestaAccionAvisoEsquema.parse(await (await accion(p!.id, 'avisar')).json()).aviso);
    const antes = puertos.mensajes.enviados.length;
    ec = new SegundoPlanoSimulado();
    const r = await post(`/ofertas/${token}`, { acepta: false });
    expect(OfertaRespondidaEsquema.parse(await r.json()).estado).toBe('rechazada');
    await ec.esperar();
    const l = await delHueco(inicio);
    expect(l.map((x) => [x.candidato.nombre, x.estado])).toEqual([['Rechazo Ruiz', 'rechazada'], ['Siguiente Sosa', 'propuesta']]);
    expect(puertos.mensajes.enviados.length).toBe(antes);
  });

  it('liga inválida → 404; cuerpo malo → 400', async () => {
    await error(await pedir('/ofertas/no-existe'), 404, 'NO_ENCONTRADO');
    await error(await pedir(`/ofertas/${encodeURIComponent("x' OR 1=1")}`), 404, 'NO_ENCONTRADO');
    await error(await post('/ofertas/abc', { acepta: 'si' }), 400, 'DATOS_INVALIDOS');
    await error(await post('/ofertas/abc', { acepta: true }), 404, 'NO_ENCONTRADO');
  });
});

describe('lista de espera', () => {
  it('pública: datos malos → 400; negocio inexistente → 404; servicio de otro negocio → 400', async () => {
    await error(await post(`/negocios/${G}/lista-espera`, { servicio_id: SC, dias_semana: [], hora_desde: '10:00', hora_hasta: '09:00', nombre: '', telefono: '1' }), 400, 'DATOS_INVALIDOS');
    await error(await post('/negocios/nada-por-aqui/lista-espera', { servicio_id: SC, dias_semana: [1], hora_desde: '09:00', hora_hasta: '10:00', nombre: 'X', telefono: '3300000000' }), 404, 'NO_ENCONTRADO');
    await error(await post(`/negocios/${G}/lista-espera`, { servicio_id: L_SERVICIO, dias_semana: [1], hora_desde: '09:00', hora_hasta: '10:00', nombre: 'X', telefono: '3300000000' }), 400, 'DATOS_INVALIDOS');
  });

  it('dueño: ver, agregar y quitar', async () => {
    const r = await post('/lista-espera', { servicio_id: SC, persona_id: 'cualquiera', dias_semana: [1, 2], hora_desde: '09:00', hora_hasta: '11:00', nombre: 'Del Dueño', telefono: '33 0000 9901' }, A);
    expect(r.status).toBe(201);
    const { id } = AnotadoEsquema.parse(await r.json());
    let l = ListaEsperaEsquema.parse(await (await ver('/lista-espera')).json());
    // El Güero con DEMO=1 es la sesión de demostración: no recibe teléfonos (T-022; con DEMO=0 sí, ver test/demo-contacto.test.ts).
    expect(l.lista.find((x) => x.id === id)).toMatchObject({ cliente: { nombre: 'Del Dueño', telefono: null }, persona: null, hora_desde: '09:00', estado: 'activa' });
    const del = await pedir(`/lista-espera?id=${id}`, conCuerpo('DELETE', undefined, A));
    expect(del.status).toBe(200);
    l = ListaEsperaEsquema.parse(await (await ver('/lista-espera')).json());
    expect(l.lista.some((x) => x.id === id)).toBe(false);
    await error(await pedir(`/lista-espera?id=${id}`, conCuerpo('DELETE', undefined, A)), 409, 'CONFLICTO');
  });

  it('pasada su fecha límite sale de la lista activa (al leer)', async () => {
    const r = await post('/lista-espera', { servicio_id: SC, dias_semana: [1], hora_desde: '09:00', hora_hasta: '10:00', hasta_fecha: '2027-03-16', nombre: 'Vencido', telefono: '3300009902' }, A);
    const { id } = AnotadoEsquema.parse(await r.json());
    const l = ListaEsperaEsquema.parse(await (await ver('/lista-espera')).json());
    expect(l.lista.some((x) => x.id === id)).toBe(false);
  });

  it('sin sesión → 401', async () => {
    await error(await pedir('/lista-espera'), 401, 'NO_AUTORIZADO');
    await error(await pedir('/llenahuecos/avisos'), 401, 'NO_AUTORIZADO');
    await error(await accion('00000000-0000-4000-8000-000000000000', 'avisar', ''), 401, 'NO_AUTORIZADO');
  });
});

describe('aislamiento A/B', () => {
  it('Lupita cancela su cita: su hueco solo propone a SU lista, y El Güero no lo ve', async () => {
    ec = new SegundoPlanoSimulado();
    expect((await post(`/citas/${L_CITA}/cancelar`, undefined, B)).status).toBe(200);
    await ec.esperar();
    const deB = await avisos(B);
    expect(deB.map((x) => x.candidato.nombre)).toEqual(['Valeria Castillo']);
    expect((await avisos(A)).some((x) => x.candidato.nombre === 'Valeria Castillo')).toBe(false);
  });

  it('B no ve avisos ni lista de A, y no puede actuar sobre sus ofertas ni su lista', async () => {
    const deA = await avisos(A);
    expect(deA.length).toBeGreaterThan(0);
    const deB = await avisos(B);
    expect(deB.every((x) => !deA.some((y) => y.id === x.id))).toBe(true);
    const lb = ListaEsperaEsquema.parse(await (await ver('/lista-espera', B)).json());
    expect(lb.lista.map((x) => x.cliente.nombre)).toEqual(['Valeria Castillo']);
    const propuesta = deA.find((x) => x.estado === 'propuesta')!;
    await error(await accion(propuesta.id, 'avisar', B), 404, 'NO_ENCONTRADO');
    await error(await accion(propuesta.id, 'otro', B), 404, 'NO_ENCONTRADO');
    await error(await accion(propuesta.id, 'dejar-libre', B), 404, 'NO_ENCONTRADO');
    const idA = ListaEsperaEsquema.parse(await (await ver('/lista-espera')).json()).lista[0]!.id;
    await error(await pedir(`/lista-espera?id=${idA}`, conCuerpo('DELETE', undefined, B)), 404, 'NO_ENCONTRADO');
    expect((await avisos(A)).find((x) => x.id === propuesta.id)!.estado).toBe('propuesta');
  });
});

describe('plan Gratis: sin lista de espera automática (T-111)', () => {
  const L_SC2 = 'cccccccc-0000-4000-8000-0000000004b2';
  /** Cita de Lupita con Valeria en la lista (11 a 14, cualquier día): con plan de paga SÍ la propondría. */
  async function citaLupita(id: string, hhmm: string) {
    const fin = new Date(new Date(a(hhmm)).getTime() + 45 * 60_000).toISOString();
    await b.pg.query(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
      VALUES ($1, $2, $3, $4, '60000000-0000-4000-8000-000000000201', $5, $6)`, [id, LUPITA, L_PERSONA, L_SERVICIO, a(hhmm), fin]);
  }
  const cancelarB = async (id: string) => {
    ec = new SegundoPlanoSimulado();
    const r = await post(`/citas/${id}/cancelar`, undefined, B);
    await ec.esperar();
    return r;
  };
  const crudo = async (cookie: string) => {
    const r = await ver('/llenahuecos/avisos', cookie);
    expect(r.status).toBe(200);
    return AvisosHuecosEsquema.parse(await r.json());
  };
  const lineas = (espia: { mock: { calls: unknown[][] } }): string[] => espia.mock.calls.map((x) => String(x[0]));

  beforeAll(async () => {
    await b.pg.query(`UPDATE plan_negocio SET plan = 'gratis', desde = now() WHERE negocio_id = $1`, [LUPITA]);
  });

  it('Gratis cancela: la cancelación responde bien, sin candidatos, sin aviso y con registro "por plan"', async () => {
    await citaLupita(L_SC2, '13:00');
    const log = vi.mocked(console.log);
    log.mockClear();
    expect((await cancelarB(L_SC2)).status).toBe(200);
    expect(await contar(L_SC2)).toEqual({ h: 1, o: 0 }); // queda el hueco, sin oferta
    const h = await b.pg.query<{ estado: string }>(`SELECT estado FROM hueco WHERE cita_cancelada_id = $1`, [L_SC2]);
    expect(h.rows[0]!.estado).toBe('sin_candidatos');
    const j = await crudo(B);
    expect(j.avisos.some((x) => x.hueco.inicio === a('13:00'))).toBe(false);
    expect(j.no_ofrecido_por_plan).toEqual([{ inicio: a('13:00'), fin: a('13:45'), persona: 'Lupita' }]);
    const reg = lineas(log).find((l) => l.includes('"llenahuecos_no_ofrecido_por_plan"'));
    expect(reg).toBeDefined();
    expect(reg).not.toMatch(/Valeria|Uñas|Lupita|Toño|\+52|3300\d{6}/); // sin datos personales
  });

  it('el aviso viejo (de cuando pagaba) sigue visible y "avisar" a mano sigue funcionando', async () => {
    const vieja = (await avisos(B)).find((x) => x.candidato.nombre === 'Valeria Castillo' && x.estado === 'propuesta');
    expect(vieja).toBeDefined();
    const r = await accion(vieja!.id, 'avisar', B);
    expect(r.status).toBe(200);
  });

  it('Gratis: anotar a mano en la lista y reservar siguen igual', async () => {
    const r = await post('/lista-espera', { servicio_id: L_SERVICIO, dias_semana: [DOW], hora_desde: '15:00', hora_hasta: '16:00', nombre: 'Manual Gratis', telefono: '3300011001' }, B);
    expect(r.status).toBe(201);
    const l = ListaEsperaEsquema.parse(await (await ver('/lista-espera', B)).json());
    expect(l.lista.some((x) => x.cliente.nombre === 'Manual Gratis')).toBe(true);
  });

  it('aislamiento A/B: A (Pro) sí propone y no ve el registro de B; B no ve nada de A', async () => {
    await anotar('Pro Paga', '3300011101', '19:00');
    const inicio = await huecoEn('19:00', '3300011109');
    expect((await delHueco(inicio)).map((x) => x.candidato.nombre)).toEqual(['Pro Paga']);
    const deA = await crudo(A);
    expect(deA.no_ofrecido_por_plan).toBeUndefined(); // con plan de paga no hay candado
    const deB = await crudo(B);
    expect(deB.no_ofrecido_por_plan!.every((x) => x.persona === 'Lupita')).toBe(true);
    expect(deB.avisos.some((x) => x.candidato.nombre === 'Pro Paga')).toBe(false);
  });

  it('Negocio vuelve: todo igual que hoy (propone a su lista)', async () => {
    await b.pg.query(`UPDATE plan_negocio SET plan = 'negocio', desde = now() WHERE negocio_id = $1`, [LUPITA]);
    try {
      const id = 'cccccccc-0000-4000-8000-0000000004b4';
      await citaLupita(id, '11:00');
      expect((await cancelarB(id)).status).toBe(200);
      expect(await contar(id)).toEqual({ h: 1, o: 1 });
      expect((await crudo(B)).no_ofrecido_por_plan).toBeUndefined();
    } finally {
      await b.pg.query(`UPDATE plan_negocio SET plan = 'gratis', desde = now() WHERE negocio_id = $1`, [LUPITA]);
    }
  });

  it('Prueba Pro vigente propone; Prueba Pro vencida sin cobro cuenta como Gratis (misma regla que plan/almacen)', async () => {
    const poner = (hasta: string) => b.pg.query(`UPDATE plan_negocio SET plan = 'pro', estado = 'prueba', prueba_hasta = ${hasta}, prueba_usada_en = coalesce(prueba_usada_en, now()), desde = now() WHERE negocio_id = $1`, [LUPITA]);
    try {
      await poner(`now() + interval '7 days'`);
      const vigente = 'cccccccc-0000-4000-8000-0000000004b6';
      await citaLupita(vigente, '12:00');
      expect((await cancelarB(vigente)).status).toBe(200);
      expect(await contar(vigente)).toEqual({ h: 1, o: 1 });

      await poner(`now() - interval '1 day'`);
      const vencida = 'cccccccc-0000-4000-8000-0000000004b7';
      await citaLupita(vencida, '12:30');
      expect((await cancelarB(vencida)).status).toBe(200);
      expect(await contar(vencida)).toEqual({ h: 1, o: 0 });
    } finally {
      await b.pg.query(`UPDATE plan_negocio SET plan = 'gratis', estado = 'activa', prueba_hasta = NULL, desde = now() WHERE negocio_id = $1`, [LUPITA]);
    }
  });

  it('sin fila de plan = Gratis', async () => {
    await b.pg.query(`DELETE FROM plan_negocio WHERE negocio_id = $1`, [LUPITA]);
    try {
      const id = 'cccccccc-0000-4000-8000-0000000004b5';
      await citaLupita(id, '11:30');
      expect((await cancelarB(id)).status).toBe(200);
      expect(await contar(id)).toEqual({ h: 1, o: 0 });
    } finally {
      await b.pg.query(`INSERT INTO plan_negocio (negocio_id, plan) VALUES ($1, 'gratis') ON CONFLICT (negocio_id) DO UPDATE SET plan = excluded.plan`, [LUPITA]);
    }
  });

  it('si el plan no se puede leer: la cancelación responde bien, se trata como Gratis y queda en el log sin datos personales', async () => {
    await b.pg.query(`REVOKE SELECT ON plan_negocio FROM app_clientes`);
    const aviso = vi.mocked(console.warn);
    aviso.mockClear();
    try {
      // Con plan de paga (A) pero ilegible → Gratis.
      await anotar('Ilegible Uno', '3300011201', '19:30');
      const r = await post(`/negocios/${G}/citas`, { servicio_id: SC, persona_id: TONO, inicio: a('19:30'), nombre: 'Cancela', telefono: '3300011209' });
      const c = CitaCreadaEsquema.parse(await r.json());
      ec = new SegundoPlanoSimulado();
      expect((await post(`/citas/cancelar/${c.token_cancelar}`)).status).toBe(200);
      await ec.esperar();
      expect(await contar(c.cita.id)).toEqual({ h: 1, o: 0 });
      const j = await crudo(A); // el panel sigue respondiendo
      expect(j.no_ofrecido_por_plan?.some((x) => x.inicio === a('19:30'))).toBe(true);
      const reg = lineas(aviso).find((l) => l.includes('"llenahuecos_plan_ilegible"'));
      expect(reg).toBeDefined();
      expect(reg).not.toMatch(/Ilegible|Cancela|330001/);
    } finally {
      await b.pg.query(`GRANT SELECT ON plan_negocio TO app_clientes`);
    }
  });
});

// Al final: mover el reloj vence todo lo de D que ya empezó.
describe('vencimiento al leer', () => {
  it('vencimiento al leer: si el hueco ya empezó, la propuesta pasa a vencida y no se puede avisar', async () => {
    await anotar('Tardío Vega', '3300010001', '18:30');
    const inicio = await huecoEn('18:30', '3300010009');
    const [p] = await delHueco(inicio);
    expect(p!.estado).toBe('propuesta');
    const salto = 10 * 3600 * 1000; // 9 am → 7 pm
    reloj.avanzar(salto);
    try {
      expect((await delHueco(inicio))[0]!.estado).toBe('vencida');
      await error(await accion(p!.id, 'avisar'), 409, 'CONFLICTO');
    } finally {
      reloj.avanzar(-salto);
    }
  });

});
