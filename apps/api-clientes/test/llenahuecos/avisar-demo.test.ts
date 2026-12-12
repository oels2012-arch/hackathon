// "Sí, avísale" con los puertos de PRODUCCIÓN para mensajes (sin WhatsApp real): antes daba 500 porque el puerto
// estaba sin conectar y `avisar` deshacía el cambio. Ahora va el envío de demo: no manda nada, lo anota en el log SIN
// datos personales, responde 200 y la oferta queda 'enviada'. Punta a punta con PGlite (RLS real, sin red).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AnotadoEsquema, AvisosHuecosEsquema, RespuestaAccionAvisoEsquema } from '@deskathon/shared';
import { crearApp } from '../../src/index';
import { abrirSesion } from '../../src/base';
import { mensajesDemo, PUERTOS_POR_DEFECTO } from '../../src/base/puertos';
import { crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal } from '../../src/base/simulados';
import { entorno, GUERO } from '../apoyo';

const G = 'el-guero-barberia';
const SC = '40000000-0000-4000-8000-000000000001';
const TONO = '20000000-0000-4000-8000-000000000002';
const TEL_LUIS = '+52 55 5501 0004';
const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });
const D = '2027-03-17';
const DOW = new Date(`${D}T12:00:00Z`).getUTCDay();
const a = (hhmm: string) => new Date(`${D}T${hhmm}:00-06:00`).toISOString();

let b: BaseLocal;
let app: ReturnType<typeof crearApp>;
let ec = new SegundoPlanoSimulado();
let cookie = '';
const logs: string[] = [];
const pedir = (ruta: string, init: RequestInit = {}) => app.request(ruta, init, ENV, ec);
const post = (ruta: string, cuerpo?: unknown) => pedir(ruta, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGEN, ...(cookie ? { cookie } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});

beforeAll(async () => {
  for (const f of ['log', 'warn', 'error'] as const) vi.spyOn(console, f).mockImplementation((l: unknown) => { logs.push(String(l)); });
  b = await crearBaseLocal();
  await b.pg.query(`UPDATE cita SET inicio = $1, fin = $2 WHERE token_cancelar = 'demo-carlos-corte-4pm'`, [a('16:00'), a('16:30')]);
  // Puertos simulados para todo MENOS mensajes: ese queda el de producción (PUERTOS_POR_DEFECTO).
  const { mensajes: _sinInyectar, ...resto } = crearPuertosSimulados({ sql: b.sql, reloj: new RelojFijo(new Date(a('09:00'))) });
  app = crearApp(resto);
  app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
  cookie = ((await post(`/prueba/sesion/${GUERO}`)).headers.get('set-cookie') ?? '').split(';')[0]!;
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

describe('envío de demo en producción', () => {
  it('es el puerto de mensajes por defecto', () => {
    expect(PUERTOS_POR_DEFECTO.mensajes).toBe(mensajesDemo);
  });

  it('cancelar → aviso → "sí, avísale" responde 200, la oferta queda enviada y el log no lleva datos personales', async () => {
    const r0 = await post(`/negocios/${G}/lista-espera`, {
      servicio_id: SC, persona_id: TONO, dias_semana: [DOW], hora_desde: '15:00', hora_hasta: '18:00', nombre: 'Luis Fernando Gómez', telefono: TEL_LUIS,
    });
    expect(r0.status).toBe(201);
    AnotadoEsquema.parse(await r0.json());

    ec = new SegundoPlanoSimulado();
    expect((await post('/citas/cancelar/demo-carlos-corte-4pm')).status).toBe(200);
    await ec.esperar();
    const lista = AvisosHuecosEsquema.parse(await (await pedir('/llenahuecos/avisos', { headers: { cookie } })).json()).avisos
      .filter((x) => x.hueco.inicio === a('16:00'));
    expect(lista).toHaveLength(1);
    expect(lista[0]!.estado).toBe('propuesta');

    logs.length = 0;
    const r = await post(`/llenahuecos/ofertas/${lista[0]!.id}/avisar`);
    expect(r.status).toBe(200);
    const j = RespuestaAccionAvisoEsquema.parse(await r.json());
    expect(j.aviso.estado).toBe('enviada');
    expect(j.aviso.liga_demo).toMatch(/^\/oferta\/[a-f0-9]{64}$/);
    const fila = (await b.pg.query<{ estado: string; token: string | null }>('SELECT estado, token FROM oferta WHERE id = $1', [lista[0]!.id])).rows[0]!;
    expect(fila.estado).toBe('enviada');
    expect(fila.token).toMatch(/^[a-f0-9]{64}$/);

    const demo = logs.filter((l) => l.includes('mensaje_demo_no_enviado'));
    expect(demo).toHaveLength(1);
    expect(JSON.parse(demo[0]!)).toMatchObject({ canal: 'whatsapp', id: expect.stringMatching(/^demo-/) });
    const todo = logs.join('\n');
    for (const privado of ['5501', '0004', 'Luis', 'Gómez', fila.token!]) expect(todo).not.toContain(privado);
  });
});
