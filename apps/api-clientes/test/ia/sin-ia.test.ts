// T-012 tarea 7: "sin IA todo sigue" (R16, R17). Con el tope del mes en $0 y el puerto IA REAL (OpenRouter con
// fetch simulado), reservar, cancelar, llenahuecos y el aviso al cliente funcionan igual; el Lector no llama a
// OpenRouter, deja la foto como "no se pudo leer", el alta sigue y el Excel/CSV entra sin IA.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ArchivoSubidoEsquema, AvisosHuecosEsquema, CitaCreadaEsquema, RespuestaAccionAvisoEsquema } from '@deskathon/shared';
import { crearApp } from '../../src/index';
import { abrirSesion } from '../../src/base';
import { FRASES_SIN_IA, revisarTope } from '../../src/base/ia-gasto';
import { IAOpenRouter } from '../../src/base/openrouter';
import { crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal, type PuertosSimulados } from '../../src/base/simulados';
import { MENSAJE_SIN_IA } from '../../src/lector';
import { entorno, GUERO } from '../apoyo';
import { Dueno, fotoJpg, type Mundo } from '../alta/mundo';
import { bitacora, OpenRouterSimulado, respuestaOk } from './apoyo-ia';

const G = 'el-guero-barberia';
const SC = '40000000-0000-4000-8000-000000000001'; // Corte 30 min
const TONO = '20000000-0000-4000-8000-000000000002';
const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });
const D = '2027-03-17'; // día fijo futuro (miércoles), igual que las pruebas del llenahuecos
const DOW = new Date(`${D}T12:00:00Z`).getUTCDay();
const a = (hhmm: string) => new Date(`${D}T${hhmm}:00-06:00`).toISOString();

let b: BaseLocal;
let app: ReturnType<typeof crearApp>;
let puertos: PuertosSimulados;
let ec = new SegundoPlanoSimulado();
let A = '';
const or = new OpenRouterSimulado().programar({ json: respuestaOk('{"servicios":[]}') });
const iaPendientes: Promise<void>[] = [];

const pedir = (ruta: string, init: RequestInit = {}) => app.request(ruta, init, ENV, ec);
const post = (ruta: string, cuerpo?: unknown, cookie?: string) => pedir(ruta, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGEN, ...(cookie ? { cookie } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});

beforeAll(async () => {
  for (const f of ['log', 'warn', 'error'] as const) vi.spyOn(console, f).mockImplementation(() => {});
  b = await crearBaseLocal();
  await b.pg.exec(`update ia_tope set limite_usd_mes = 0`); // IA apagada por tope para los dos productos
  // La lista de espera automática es de Pro (T-111): sin plan de paga el llenahuecos no propone a nadie.
  await b.pg.query(`INSERT INTO plan_negocio (negocio_id, plan) VALUES ($1, 'pro') ON CONFLICT (negocio_id) DO NOTHING`, [GUERO]);
  await b.pg.query(`UPDATE cita SET inicio = $1, fin = $2 WHERE token_cancelar = 'demo-carlos-corte-4pm'`, [a('16:00'), a('16:30')]);
  const reloj = new RelojFijo(new Date(a('09:00')));
  const ia = new IAOpenRouter({
    llaves: { lector: 'sk-or-prueba-lector', asistente: 'sk-or-prueba-asistente' }, sql: b.sql, negocioId: null,
    fetch: or.fetch, segundoPlano: (_n, t) => { iaPendientes.push(t()); },
  });
  puertos = { ...crearPuertosSimulados({ sql: b.sql, reloj }), ia } as unknown as PuertosSimulados;
  app = crearApp(puertos);
  app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
  A = ((await post(`/prueba/sesion/${GUERO}`)).headers.get('set-cookie') ?? '').split(';')[0]!;
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

describe('IA apagada por tope ($0 al mes)', () => {
  it('el tope dice que no, para lector y asistente', async () => {
    for (const producto of ['lector', 'asistente'] as const) {
      expect(await revisarTope(b.sql, { producto, negocioId: GUERO })).toMatchObject({ permitido: false });
    }
  });

  it('R16: reservar, cancelar y llenahuecos (aviso + mensaje al cliente) funcionan igual', async () => {
    // Lista de espera (página pública)
    const anotado = await post(`/negocios/${G}/lista-espera`, {
      servicio_id: SC, persona_id: TONO, dias_semana: [DOW], hora_desde: '15:00', hora_hasta: '18:00', nombre: 'Luis Fernando Gómez', telefono: '+52 55 5501 0004',
    });
    expect(anotado.status).toBe(201);
    // Reservar
    const r = await post(`/negocios/${G}/citas`, { servicio_id: SC, persona_id: TONO, inicio: a('11:00'), nombre: 'Ana', telefono: '3398765432' });
    expect(r.status).toBe(201);
    const cita = CitaCreadaEsquema.parse(await r.json());
    // Cancelar (la propia y la de Carlos de la semilla, que abre el hueco)
    expect((await post(`/citas/cancelar/${cita.token_cancelar}`)).status).toBe(200);
    ec = new SegundoPlanoSimulado();
    expect((await post('/citas/cancelar/demo-carlos-corte-4pm')).status).toBe(200);
    await ec.esperar();
    // Llenahuecos: propone a Luis y el dueño avisa
    const av = await pedir('/llenahuecos/avisos', { headers: { cookie: A } });
    expect(av.status).toBe(200);
    const aviso = AvisosHuecosEsquema.parse(await av.json()).avisos.find((x) => x.hueco.inicio === a('16:00'));
    expect(aviso?.texto).toBe('Luis puede a las 4 pm, ¿le aviso?');
    const ac = await post(`/llenahuecos/ofertas/${aviso!.id}/avisar`, undefined, A);
    expect(ac.status).toBe(200);
    expect(RespuestaAccionAvisoEsquema.parse(await ac.json()).aviso.estado).toBe('enviada');
    expect(puertos.mensajes.enviados).toHaveLength(1);
  });

  it('R17 Lector: la foto NO va a OpenRouter, queda "no se pudo leer" y el alta sigue; el CSV entra sin IA', async () => {
    const m = { b, p: puertos, app, ec, pedir } as Mundo;
    const d = new Dueno(m);
    await d.empezar('Barbería sin IA', 'barberia');
    const foto = await d.subir('lista.jpg', fotoJpg());
    expect(foto.status).toBe(200);
    expect(ArchivoSubidoEsquema.parse(await foto.json()).archivo).toMatchObject({ estado: 'fallo', mensaje: MENSAJE_SIN_IA });
    expect((await d.get('/alta/siguiente')).status).toBe(200);
    const csv = await d.subir('clientes.csv', 'Nombre,Teléfono\nAna Pérez,3312345678\n');
    expect(csv.status).toBe(201);
    expect(ArchivoSubidoEsquema.parse(await csv.json()).archivo).toMatchObject({ tipo: 'csv', estado: 'leido' });
  });

  it('nada llegó a OpenRouter y la bitácora solo dice "tope" (sin costo)', async () => {
    await Promise.all(iaPendientes);
    expect(or.pedidos).toHaveLength(0);
    const filas = await bitacora(b.pg);
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.resultado === 'tope' && f.costo_usd === '0.00000000')).toBe(true);
  });

  it('R17 frases fijas: el asistente dice que no puede pensar y que las citas siguen; el Lector ofrece Excel o escribir', () => {
    expect(FRASES_SIN_IA.asistente).toBe('Ahorita no puedo pensar; tus citas siguen funcionando.');
    expect(FRASES_SIN_IA.lector).toMatch(/Excel/);
    expect(FRASES_SIN_IA.lector).toMatch(/escr[ií]b/i);
  });
});
