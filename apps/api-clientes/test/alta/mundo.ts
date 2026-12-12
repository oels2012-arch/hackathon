// Apoyo de las pruebas del alta: app + PGlite (RLS real) + puertos simulados (IA del Lector con la foto de El Güero),
// y un "dueño" con su cookie. Todo POST lleva Origin permitido y JSON (candado CSRF de main).
import { expect } from 'vitest';
import { AvanceAltaEsquema, ErrorApiEsquema, type AvanceAlta } from '@deskathon/shared';
import { crearApp } from '../../src/index';
import {
  AvisoInternoEnMemoria, crearBaseLocal, crearPuertosSimulados, IASimulada, RelojFijo, SegundoPlanoSimulado, type BaseLocal, type PuertosSimulados,
} from '../../src/base/simulados';
import { programarLectorGuero } from '../../src/lector/simulado';
import { aBase64 } from '../../src/lector/tipos';
import { entorno } from '../apoyo';

export const ORIGEN = 'http://localhost:5173';
export const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });

export interface Mundo {
  b: BaseLocal;
  p: PuertosSimulados;
  app: ReturnType<typeof crearApp>;
  ec: SegundoPlanoSimulado;
  pedir(ruta: string, init?: RequestInit): Promise<Response>;
}

export async function crearMundo(op: { b?: BaseLocal; ia?: IASimulada; avisoInterno?: AvisoInternoEnMemoria } = {}): Promise<Mundo> {
  const b = op.b ?? (await crearBaseLocal());
  const p = crearPuertosSimulados({ sql: b.sql, reloj: new RelojFijo(new Date()), ia: op.ia ?? programarLectorGuero(new IASimulada()),
    ...(op.avisoInterno ? { avisoInterno: op.avisoInterno } : {}) });
  const app = crearApp(p);
  const ec = new SegundoPlanoSimulado();
  return { b, p, app, ec, pedir: async (ruta, init = {}) => app.request(ruta, init, ENV, ec) };
}

export const post = (cuerpo?: unknown, cookie?: string): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGEN, ...(cookie ? { cookie } : {}) },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});
export const get = (cookie: string): RequestInit => ({ headers: { cookie } });

export async function error(r: Response, estado: number, codigo: string) {
  const j = ErrorApiEsquema.parse(await r.json());
  expect({ estado: r.status, codigo: j.error.codigo, mensaje: j.error.mensaje }).toMatchObject({ estado, codigo });
  return j.error;
}

/** Un dueño que empieza su alta (POST /alta) y guarda su cookie. */
export class Dueno {
  cookie = '';
  constructor(readonly m: Mundo) {}

  async empezar(nombre: string, giro?: string): Promise<AvanceAlta> {
    const r = await this.m.pedir('/alta', post({ nombre, ...(giro ? { giro } : {}) }));
    expect(r.status).toBe(201);
    this.cookie = (r.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(this.cookie).toMatch(/^yakedo_sesion=/);
    return AvanceAltaEsquema.parse(await r.json());
  }
  get(ruta: string) {
    return this.m.pedir(ruta, get(this.cookie));
  }
  post(ruta: string, cuerpo: unknown = {}) {
    return this.m.pedir(ruta, post(cuerpo, this.cookie));
  }
  /** POST que debe salir bien; devuelve el JSON. */
  async ok<T = AvanceAlta>(ruta: string, cuerpo: unknown = {}, estado = 200): Promise<T> {
    const r = await this.post(ruta, cuerpo);
    const j = await r.json();
    expect(r.status, JSON.stringify(j)).toBe(estado);
    return j as T;
  }
  async avance(): Promise<AvanceAlta> {
    return AvanceAltaEsquema.parse(await (await this.get('/alta')).json());
  }
  guardar(campo: string, valor: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    return this.ok('/alta/datos', { campo, valor, ...extra });
  }
  subir(nombre: string, bytes: Uint8Array | string) {
    const b = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
    return this.post('/alta/archivos', { nombre, contenido_base64: aBase64(b) });
  }
}

/** Una "foto" JPG mínima (los bytes iniciales bastan para que el Lector la reconozca). */
export const fotoJpg = (marca = 'lista de precios') => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode(marca)]);
