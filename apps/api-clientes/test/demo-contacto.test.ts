// T-022 · La sesión de demostración (POST /sesion/demo, abierta a cualquiera con DEMO=1) nunca recibe teléfono ni correo
// de clientes, no puede buscar por teléfono y no descubre de quién es un teléfono al agregar un cliente.
// Base local PGlite (RLS real, sin red), por la crearApp de main.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AgendaEsquema, ClienteAgregadoEsquema, ListaEsperaEsquema, PanelClientesEsquema, PanelFichaEsquema,
} from '@deskathon/shared';
import { crearApp } from '../src/index';
import { abrirSesion } from '../src/base';
import { crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal } from '../src/base/simulados';
import { entorno, GUERO, LUPITA } from './apoyo';

const ORIGEN = 'http://localhost:5173';
const DEMO = entorno({ DEMO: '1', ORIGENES: ORIGEN });
const SIN_DEMO = entorno({ DEMO: '0', ORIGENES: ORIGEN });
const SC = '40000000-0000-4000-8000-000000000001'; // Corte (El Güero)

let b: BaseLocal;
let app: ReturnType<typeof crearApp>;
const ec = new SegundoPlanoSimulado();

const pedir = (ruta: string, init: RequestInit = {}, env = DEMO) => app.request(ruta, init, env, ec);
const post = (cuerpo: unknown, cookie: string): RequestInit => ({
  method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie }, body: JSON.stringify(cuerpo),
});
async function sesion(id: string): Promise<string> {
  const r = await pedir(`/prueba/sesion/${id}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN } });
  return (r.headers.get('set-cookie') ?? '').split(';')[0]!;
}
const json = async (r: Response) => { expect(r.status).toBeLessThan(300); return r.json(); };
const rango = () => `desde=${encodeURIComponent(new Date(Date.now() - 30 * 864e5).toISOString())}&hasta=${encodeURIComponent(new Date(Date.now() + 30 * 864e5).toISOString())}`;

let demo: string;
let guero: string; // la misma sesión del Güero, pero pedida con DEMO=0 (un dueño real)
let clienteConTel: { id: string; nombre: string; telefono: string };

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  b = await crearBaseLocal();
  app = crearApp(crearPuertosSimulados({ sql: b.sql, reloj: new RelojFijo(new Date()) }));
  app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
  demo = await sesion(GUERO);
  guero = demo;
  const lista = PanelClientesEsquema.parse(await json(await pedir('/panel/clientes', { headers: { cookie: guero } }, SIN_DEMO)));
  const c = lista.clientes.find((x) => x.telefono);
  if (!c?.telefono) throw new Error('la semilla del Güero no tiene clientes con teléfono');
  clienteConTel = { id: c.id, nombre: c.nombre, telefono: c.telefono };
  // Alguien en lista de espera (con teléfono) para GET /lista-espera.
  await json(await pedir('/lista-espera', post({
    servicio_id: SC, persona_id: null, dias_semana: [1, 2, 3], hora_desde: '10:00', hora_hasta: '18:00', nombre: 'Rosa Espera', telefono: '3311112222',
  }, guero), SIN_DEMO));
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

describe('esSesionDemo', () => {
  it('solo el negocio de ejemplo con DEMO=1 cuenta como demo (Uñas Lupita no)', async () => {
    const r1 = await pedir('/panel/clientes', { headers: { cookie: demo } });
    const r2 = await pedir('/panel/clientes', { headers: { cookie: await sesion(LUPITA) } });
    const l1 = PanelClientesEsquema.parse(await json(r1));
    const l2 = PanelClientesEsquema.parse(await json(r2));
    expect(l1.clientes.every((x) => x.telefono === null)).toBe(true);
    expect(l2.clientes.some((x) => x.telefono !== null)).toBe(true); // Uñas Lupita no es la demo
  });
});

describe('rutas con datos de clientes, con la sesión de demostración', () => {
  it('GET /citas: sin teléfonos', async () => {
    const a = AgendaEsquema.parse(await json(await pedir(`/citas?${rango()}`, { headers: { cookie: demo } })));
    expect(a.citas.length).toBeGreaterThan(0);
    expect(a.citas.every((c) => c.cliente.telefono === null)).toBe(true);
  });
  it('GET /panel/clientes: sin teléfonos (fuera de la demo sí)', async () => {
    const l = PanelClientesEsquema.parse(await json(await pedir('/panel/clientes', { headers: { cookie: demo } })));
    expect(l.clientes.length).toBeGreaterThan(0);
    expect(l.clientes.every((c) => c.telefono === null)).toBe(true);
    const real = PanelClientesEsquema.parse(await json(await pedir('/panel/clientes', { headers: { cookie: guero } }, SIN_DEMO)));
    expect(real.clientes.some((c) => c.telefono !== null)).toBe(true);
  });
  it('GET /panel/clientes?q=<dígitos del teléfono>: no busca por teléfono (fuera de la demo sí)', async () => {
    const q = encodeURIComponent(clienteConTel.telefono.replace(/\D/g, '').slice(-7));
    const l = PanelClientesEsquema.parse(await json(await pedir(`/panel/clientes?q=${q}`, { headers: { cookie: demo } })));
    expect(l.clientes).toEqual([]);
    const real = PanelClientesEsquema.parse(await json(await pedir(`/panel/clientes?q=${q}`, { headers: { cookie: guero } }, SIN_DEMO)));
    expect(real.clientes.map((c) => c.id)).toContain(clienteConTel.id);
  });
  it('GET /panel/clientes/:id: sin teléfono ni correo', async () => {
    const f = PanelFichaEsquema.parse(await json(await pedir(`/panel/clientes/${clienteConTel.id}`, { headers: { cookie: demo } })));
    expect(f.cliente.nombre).toBe(clienteConTel.nombre);
    expect(f.cliente.telefono).toBeNull();
    expect(f.cliente.email).toBeNull();
    const real = PanelFichaEsquema.parse(await json(await pedir(`/panel/clientes/${clienteConTel.id}`, { headers: { cookie: guero } }, SIN_DEMO)));
    expect(real.cliente.telefono).toBe(clienteConTel.telefono);
  });
  it('GET /panel/vistas/clientes: sin teléfonos', async () => {
    const l = PanelClientesEsquema.parse(await json(await pedir('/panel/vistas/clientes', { headers: { cookie: demo } })));
    expect(l.clientes.length).toBeGreaterThan(0);
    expect(l.clientes.every((c) => c.telefono === null)).toBe(true);
  });
  it('GET /lista-espera: sin teléfonos (fuera de la demo sí)', async () => {
    const l = ListaEsperaEsquema.parse(await json(await pedir('/lista-espera', { headers: { cookie: demo } })));
    expect(l.lista.some((x) => x.cliente.nombre === 'Rosa Espera')).toBe(true);
    expect(l.lista.every((x) => x.cliente.telefono === null)).toBe(true);
    const real = ListaEsperaEsquema.parse(await json(await pedir('/lista-espera', { headers: { cookie: guero } }, SIN_DEMO)));
    expect(real.lista.find((x) => x.cliente.nombre === 'Rosa Espera')?.cliente.telefono).toBe('3311112222');
  });
  it('POST /panel/clientes con un teléfono que ya existe: no revela el nombre del cliente (fuera de la demo sí)', async () => {
    const r = ClienteAgregadoEsquema.parse(await json(await pedir('/panel/clientes', post({ nombre: 'Quien Sea', telefono: clienteConTel.telefono }, demo))));
    expect(r.cliente.nombre).toBe('Quien Sea');
    expect(r.cliente.telefono).toBeNull();
    expect(r.nuevo).toBe(true);
    // No revela el id real: con el id que regresó no se puede abrir la ficha (ni el historial) de esa persona.
    expect(r.cliente.id).not.toBe(clienteConTel.id);
    const ficha = await pedir(`/panel/clientes/${r.cliente.id}`, { headers: { cookie: demo } });
    expect(ficha.status).toBe(404);
    const real =ClienteAgregadoEsquema.parse(await json(await pedir('/panel/clientes', post({ nombre: 'Quien Sea', telefono: clienteConTel.telefono }, guero), SIN_DEMO)));
    expect(real.cliente.nombre).toBe(clienteConTel.nombre);
    expect(real.nuevo).toBe(false);
    expect(real.cliente.id).toBe(clienteConTel.id); // fuera de la demo, el de siempre: el id real
  });
  it('POST /panel/clientes en la demo con un teléfono nuevo: regresa el id del cliente recién creado', async () => {
    const r = ClienteAgregadoEsquema.parse(await json(await pedir('/panel/clientes', post({ nombre: 'Nuevo Demo', telefono: '3399887766' }, demo))));
    const f = PanelFichaEsquema.parse(await json(await pedir(`/panel/clientes/${r.cliente.id}`, { headers: { cookie: demo } })));
    expect(f.cliente.nombre).toBe('Nuevo Demo');
  });
});

// Revisión de seguridad (12 dic): con un teléfono ajeno y un nombre inventado, la cita o la lista de espera quedaban
// a nombre del cliente real y /citas o /lista-espera lo mostraban (y abrían su ficha). En el negocio de ejemplo,
// un teléfono que ya es de alguien con otro nombre se rechaza sin decir de quién es.
describe('negocio de ejemplo: un teléfono ajeno no revela el nombre de su dueño', () => {
  const manana = (h: number, d = 2) => { const t = new Date(Date.now() + d * 864e5); t.setUTCHours(h, 0, 0, 0); return t.toISOString(); };
  async function apartar(ruta: string, nombre: string, telefono: string, cookie = '') {
    for (let d = 2; d < 12; d++) for (const h of [16, 17, 18, 19, 20, 21]) {
      const r = await pedir(ruta, post({ servicio_id: SC, persona_id: null, inicio: manana(h, d), nombre, telefono }, cookie));
      if (r.status !== 409 || !(await r.clone().text()).includes('hora')) return r;
    }
    throw new Error('no hubo hora libre');
  }
  const sinNombreReal = async (r: Response) => {
    expect(r.status).toBe(409);
    expect(await r.text()).not.toContain(clienteConTel.nombre);
  };
  it('POST /citas (sesión demo) con el teléfono de otro y otro nombre: 409 sin su nombre', async () => {
    await sinNombreReal(await apartar('/citas', 'Atacante', clienteConTel.telefono, demo));
  });
  it('POST /negocios/:slug/citas (página pública) igual: 409 sin su nombre', async () => {
    await sinNombreReal(await apartar('/negocios/el-guero-barberia/citas', 'Atacante', clienteConTel.telefono));
  });
  it('POST /lista-espera (sesión demo) igual: 409 sin su nombre', async () => {
    await sinNombreReal(await pedir('/lista-espera', post({
      servicio_id: SC, persona_id: null, dias_semana: [1], hora_desde: '10:00', hora_hasta: '18:00', nombre: 'Atacante', telefono: clienteConTel.telefono,
    }, demo)));
  });
  it('el mismo cliente que regresa (mismo nombre, otras mayúsculas o espacios) sí aparta', async () => {
    const r = await apartar('/negocios/el-guero-barberia/citas', `  ${clienteConTel.nombre.toUpperCase()} `, clienteConTel.telefono);
    expect(r.status).toBe(201);
  });
});
