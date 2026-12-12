// T-020 P1 · Ver la cita antes de cancelar (GET /citas/cancelar/:token) y reintento tardío con la llave.
// Base local PGlite (RLS real, sin red), como api.test.ts.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CitaCreadaEsquema, CitaPublicaEsquema, ErrorApiEsquema } from '@deskathon/shared';
import { crearApp } from '../../src/index';
import {
  crearBaseLocal, crearPuertosSimulados, RelojFijo, SegundoPlanoSimulado, type BaseLocal,
} from '../../src/base/simulados';
import { entorno, GUERO, LUPITA } from '../apoyo';

const ZONA = 'America/Mexico_City';
const G = 'el-guero-barberia';
const SC = '40000000-0000-4000-8000-000000000001'; // Corte
const TONO = '20000000-0000-4000-8000-000000000002';
const L_PERSONA = '20000000-0000-4000-8000-000000000201';
const L_SERVICIO = '40000000-0000-4000-8000-000000000201';
const L_TOKEN = 'token-de-lupita-0000000000000000000001';
const ORIGEN = 'http://localhost:5173';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN });

let b: BaseLocal;
let app: ReturnType<typeof crearApp>;
let reloj: RelojFijo;
const ec = new SegundoPlanoSimulado();

const dia = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(Date.now() + n * 864e5));
const esDomingo = (n: number) => new Date(`${dia(n)}T12:00:00Z`).getUTCDay() === 0;
const a = (n: number, hhmm: string) => new Date(`${dia(n)}T${hhmm}:00-06:00`).toISOString();
// Días propios (lejos de los de api.test.ts no importa: cada archivo tiene su base).
const D = esDomingo(5) ? 6 : 5;

const pedir = (ruta: string, init: RequestInit = {}) => app.request(ruta, init, ENV, ec);
const post = (cuerpo?: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGEN },
  body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
});
const reservar = (cuerpo: Record<string, unknown>, slug = G) =>
  pedir(`/negocios/${slug}/citas`, post({ servicio_id: SC, nombre: 'Ana Secreta', telefono: '3398765432', ...cuerpo }));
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
  await b.pg.query(`INSERT INTO cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, token_cancelar)
    VALUES ($1, $2, $3, '60000000-0000-4000-8000-000000000201', now() + interval '3 days', now() + interval '3 days 1 hour', $4)`,
    [LUPITA, L_PERSONA, L_SERVICIO, L_TOKEN]);
  reloj = new RelojFijo(new Date());
  app = crearApp(crearPuertosSimulados({ sql: b.sql, reloj }));
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

describe('ver la cita con la liga (GET /citas/cancelar/:token)', () => {
  it('token bueno: solo negocio, servicio, persona, inicio y estado; nunca teléfono ni nombre del cliente', async () => {
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: TONO, inicio: a(D, '11:15') })).json());
    const r = await pedir(`/citas/cancelar/${c.token_cancelar}`);
    expect(r.status).toBe(200);
    const texto = await r.text();
    const j = JSON.parse(texto) as Record<string, unknown>;
    expect(Object.keys(j).sort()).toEqual(['estado', 'inicio', 'negocio', 'persona', 'servicio']);
    expect(Object.keys(j.negocio as object).sort()).toEqual(['nombre', 'zona_horaria']);
    expect(CitaPublicaEsquema.parse(j)).toEqual({
      negocio: { nombre: 'El Güero Barbería', zona_horaria: ZONA },
      servicio: 'Corte', persona: 'Toño', inicio: a(D, '11:15'), estado: 'confirmada',
    });
    expect(texto).not.toMatch(/3398765432|Ana Secreta|telefono|cliente/);
    expect(texto).not.toContain(c.token_cancelar);
    expect(texto).not.toContain(c.cita.id);
  });

  it('ver no cancela; después de cancelar, ver dice "cancelada"', async () => {
    const c = CitaCreadaEsquema.parse(await (await reservar({ persona_id: TONO, inicio: a(D, '12:00') })).json());
    expect(CitaPublicaEsquema.parse(await (await pedir(`/citas/cancelar/${c.token_cancelar}`)).json()).estado).toBe('confirmada');
    expect((await pedir(`/citas/cancelar/${c.token_cancelar}`, post())).status).toBe(200);
    expect(CitaPublicaEsquema.parse(await (await pedir(`/citas/cancelar/${c.token_cancelar}`)).json()).estado).toBe('cancelada');
  });

  it('token malo → 404 con el mismo mensaje en todos los casos', async () => {
    const malos = ['zzz', 'no-existe-pero-tiene-forma-de-token-000000', encodeURIComponent("x' OR 1=1 --"), 'a'.repeat(201)];
    const mensajes = new Set<string>();
    for (const t of malos) mensajes.add((await error(await pedir(`/citas/cancelar/${t}`), 404, 'NO_ENCONTRADO')).mensaje);
    expect([...mensajes]).toEqual(['Esa liga no es válida.']);
  });

  it('una cita de otro negocio no se filtra: cada liga solo ve lo suyo', async () => {
    const l = CitaPublicaEsquema.parse(await (await pedir(`/citas/cancelar/${L_TOKEN}`)).json());
    expect(l.negocio.nombre).toBe('Uñas Lupita');
    const texto = JSON.stringify(l);
    expect(texto).not.toMatch(/Güero|Toño|Beto|Memo/);
    // Con un negocio fijado en la transacción (como porNegocio de otro dueño), la función no cambia de negocio
    // ni deja ver citas por RLS después.
    const filas = await b.pg.transaction(async (tx) => {
      await tx.query(`SELECT set_config('app.negocio_id', $1, true)`, [GUERO]);
      const v = await tx.query<{ negocio: string }>(`SELECT * FROM ver_cita_publica($1)`, [L_TOKEN]);
      const despues = await tx.query<{ n: string }>(`SELECT current_setting('app.negocio_id', true) AS n`);
      return { v: v.rows, despues: despues.rows[0]!.n };
    });
    expect(filas.v).toHaveLength(1);
    expect(filas.despues).toBe(GUERO);
  });

  it('negocio sin publicar → 404 igual', async () => {
    await b.pg.query(`UPDATE negocio SET publicado_en = NULL WHERE id = $1`, [LUPITA]);
    await error(await pedir(`/citas/cancelar/${L_TOKEN}`), 404, 'NO_ENCONTRADO');
    await b.pg.query(`UPDATE negocio SET publicado_en = now() WHERE id = $1`, [LUPITA]);
  });
});

describe('reintento tardío con la misma llave', () => {
  it('si la llave ya tiene cita, regresa esa cita con su liga aunque ya no haya margen', async () => {
    const llave_intento = crypto.randomUUID();
    const t = a(D, '15:00');
    const c1 = CitaCreadaEsquema.parse(await (await reservar({ persona_id: TONO, inicio: t, llave_intento })).json());
    // El reloj de la API avanza hasta 10 min antes de la cita: sin llave sería 400 "muy pronto".
    const antes = reloj.ahora().getTime();
    reloj.avanzar(Date.parse(t) - 10 * 60_000 - antes);
    try {
      const r = await reservar({ persona_id: TONO, inicio: t, llave_intento });
      expect(r.status).toBe(201);
      const c2 = CitaCreadaEsquema.parse(await r.json());
      expect(c2.cita.id).toBe(c1.cita.id);
      expect(c2.token_cancelar).toBe(c1.token_cancelar);
      expect(c2.repetida).toBe(true);
      expect(c2.cita.persona.nombre).toBe('Toño');
      expect(c2.cita.servicio.nombre).toBe('Corte');

      // Sin llave y tarde: sigue el 400.
      const e = await error(await reservar({ persona_id: TONO, inicio: t }), 400, 'DATOS_INVALIDOS');
      expect(e.mensaje).toMatch(/muy pronto/);
      // Con una llave que no tiene cita y tarde: también 400 (nunca aparta sin margen).
      await error(await reservar({ persona_id: TONO, inicio: t, llave_intento: crypto.randomUUID() }), 400, 'DATOS_INVALIDOS');
      // La llave usada para otra hora, tarde: 409 (como reservar_publico_llave).
      await error(await reservar({ persona_id: TONO, inicio: a(D, '15:15'), llave_intento }), 409, 'CONFLICTO');
    } finally {
      reloj.avanzar(antes - reloj.ahora().getTime());
    }
    const n = await b.pg.query<{ n: number }>(`SELECT count(*)::int n FROM cita WHERE llave_intento = $1`, [llave_intento]);
    expect(n.rows[0]!.n).toBe(1);
  });

  it('la llave de otro negocio no regresa su cita', async () => {
    const llave_intento = crypto.randomUUID();
    const t = a(D, '16:30');
    expect((await reservar({ persona_id: TONO, inicio: t, llave_intento })).status).toBe(201);
    const antes = reloj.ahora().getTime();
    reloj.avanzar(Date.parse(t) - 5 * 60_000 - antes);
    try {
      await error(await reservar({ servicio_id: L_SERVICIO, inicio: t, llave_intento }, 'unas-lupita'), 400, 'DATOS_INVALIDOS');
    } finally {
      reloj.avanzar(antes - reloj.ahora().getTime());
    }
  });
});
