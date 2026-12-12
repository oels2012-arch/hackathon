// T-021 · 0301_alta.sql encima de la base de main (0001 + 0201 + semillas), sin red (PGlite), como app_clientes con RLS.
// Slug único (R2), sin publicar no es público (R3), candado de versión (R9), guardar/decidir, publicar todo o nada (R25)
// y una sola vez (R27), aislamiento A/B por RLS (R29). Los casos dependen del anterior: vitest los corre en orden.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { GUERO } from '../apoyo';

type Fila = Record<string, any>;
type Err = { code?: string; message: string } | null;
let b: BaseLocal;

const VOC = { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' };
/** Como app_clientes sin negocio fijado (lo que hace POST /alta). */
const app = async (q: string, p: unknown[] = []) => (await b.sql.query(q, p)) as Fila[];
/** Un lote como app_clientes con el negocio de la sesión (porNegocio). Devuelve las filas de la última consulta. */
const como = async (negocio: string, ...qs: [string, unknown[]?][]) => {
  const r = await consultarComoNegocio(b.sql, negocio, (sql) => qs.map(([q, p]) => sql.query(q, p ?? [])));
  return (r.at(-1) ?? []) as Fila[];
};
const err = async (fn: () => Promise<unknown>): Promise<Err> => {
  try { await fn(); return null; } catch (e) { return e as Err; }
};
const crear = async (nombre: string, slug: string, giro = 'Barbería') =>
  (await app(`SELECT * FROM crear_negocio_alta($1, $2, $3, NULL, $4::jsonb)`, [nombre, slug, giro, JSON.stringify(VOC)]))[0] as
    { negocio_id: string; slug: string; alta_id: string };
const version = async (n: string) => Number((await como(n, ['SELECT version FROM alta']))[0]!.version);
const guardar = (n: string, v: number, tipo: string, datos: unknown) =>
  como(n, ['SELECT alta_tomar_version($1)', [v]], ['SELECT alta_guardar($1, $2::jsonb, $3) AS id', [tipo, JSON.stringify(datos), 'formulario']]);
const vivos = (n: string, tipo: string) =>
  como(n, [`SELECT estado, datos, origen FROM alta_dato WHERE tipo = $1 AND estado <> 'descartado' ORDER BY orden`, [tipo]]);

let A: { negocio_id: string; slug: string; alta_id: string };
let B: { negocio_id: string; slug: string; alta_id: string };

beforeAll(async () => {
  b = await crearBaseLocal();
  A = await crear('El Güero Barbería', 'el-guero-barberia');
  B = await crear('Spa Luna', 'spa-luna', 'Spa');
});
afterAll(async () => { await b.cerrar(); });

describe('crear_negocio_alta (R1, R2) y negocio sin publicar (R3)', () => {
  it('slug con sufijo porque la semilla ya ocupa el-guero-barberia; alta en paso negocio, versión 0', async () => {
    expect(A.slug).toBe('el-guero-barberia-2');
    expect(await como(A.negocio_id, ['SELECT paso, version FROM alta'])).toEqual([{ paso: 'negocio', version: 0 }]);
    expect(await como(A.negocio_id, ['SELECT publicado_en FROM negocio'])).toEqual([{ publicado_en: null }]);
  });
  it('dos altas con el mismo nombre a la vez nunca chocan', async () => {
    const [x, y] = await Promise.all([crear('Doble', 'doble'), crear('Doble', 'doble')]);
    expect([x.slug, y.slug].sort()).toEqual(['doble', 'doble-2']);
  });
  it('sin publicar no existe para el público ni acepta reservas', async () => {
    expect(await app('SELECT negocio_publico($1) AS j', [A.slug])).toEqual([{ j: null }]);
    expect(await app('SELECT negocio_id_por_slug($1) AS id', [A.slug])).toEqual([{ id: null }]);
    const e = await err(() => app(`SELECT * FROM reservar_publico($1, gen_random_uuid(), NULL, now() + interval '2 days', 'X', '3300000000')`, [A.slug]));
    expect(e?.code).toBe('RS404');
  });
});

describe('alta_tomar_version (R9)', () => {
  it('con la versión leída sube 1; con una vieja falla AL409 y no cambia nada', async () => {
    const v = await version(A.negocio_id);
    expect(await como(A.negocio_id, ['SELECT alta_tomar_version($1) AS v', [v]])).toEqual([{ v: v + 1 }]);
    const e = await err(() => guardar(A.negocio_id, v, 'persona', { nombre: 'Beto' }));
    expect(e?.code).toBe('AL409');
    expect(await vivos(A.negocio_id, 'persona')).toEqual([]); // el lote entero se deshizo
  });
  it('dos lotes con la misma versión a la vez: uno entra, el otro AL409', async () => {
    const v = await version(A.negocio_id);
    const r = await Promise.allSettled([
      guardar(A.negocio_id, v, 'persona', { nombre: 'Beto' }),
      guardar(A.negocio_id, v, 'persona', { nombre: 'Toño' }),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect((r.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason.code).toBe('AL409');
    expect(await vivos(A.negocio_id, 'persona')).toHaveLength(1);
  });
});

describe('alta_guardar y alta_decidir', () => {
  it('servicio: guardar otra vez con el mismo nombre (sin acentos/mayúsculas) completa el mismo, no duplica', async () => {
    await guardar(A.negocio_id, await version(A.negocio_id), 'servicio', { nombre: 'Corte Clásico', precio_centavos: 15000 });
    await guardar(A.negocio_id, await version(A.negocio_id), 'servicio', { nombre: 'corte  clasico', duracion_min: 30 });
    const s = await vivos(A.negocio_id, 'servicio');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ estado: 'confirmado', datos: { precio_centavos: 15000, duracion_min: 30 } });
  });
  it('negocio: se combina con el confirmado anterior', async () => {
    await guardar(A.negocio_id, await version(A.negocio_id), 'negocio', { zona_horaria: 'America/Monterrey' });
    const n = await vivos(A.negocio_id, 'negocio');
    expect(n).toEqual([{ estado: 'confirmado', origen: 'formulario', datos: { nombre: 'El Güero Barbería', giro: 'Barbería', zona_horaria: 'America/Monterrey' } }]);
  });
  it('confirmar un propuesto que reemplaza a un confirmado (R22) los combina y descarta el viejo', async () => {
    const [viejo] = await como(A.negocio_id, [`SELECT id FROM alta_dato WHERE tipo = 'servicio' AND estado = 'confirmado'`]);
    const [nuevo] = await como(A.negocio_id, [
      `INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, origen, confianza, reemplaza_id)
       VALUES ($1, $2, 'servicio', '{"nombre":"Corte Clásico","precio_centavos":18000}', 'lector', 0.9, $3) RETURNING id`,
      [A.negocio_id, A.alta_id, viejo!.id]]);
    await como(A.negocio_id, ['SELECT alta_tomar_version($1)', [await version(A.negocio_id)]],
      ['SELECT alta_decidir($1::uuid[], NULL, NULL)', [[nuevo!.id]]]);
    const s = await vivos(A.negocio_id, 'servicio');
    expect(s).toEqual([{ estado: 'confirmado', origen: 'lector', datos: { nombre: 'Corte Clásico', precio_centavos: 18000, duracion_min: 30 } }]);
  });
  it('decidir sobre algo que ya no está por confirmar: AL400', async () => {
    const [d] = await como(A.negocio_id, [`SELECT id FROM alta_dato WHERE tipo = 'servicio' AND estado = 'confirmado'`]);
    expect((await err(() => como(A.negocio_id, ['SELECT alta_decidir(NULL, NULL, $1::uuid[])', [[d!.id]]])))?.code).toBe('AL400');
  });
});

describe('publicar_alta (R25, R27)', () => {
  it('fuera de revisión o con versión vieja: no publica', async () => {
    const v = await version(A.negocio_id);
    expect((await err(() => como(A.negocio_id, ['SELECT * FROM publicar_alta($1)', [v]])))?.code).toBe('AL422');
    expect((await err(() => como(A.negocio_id, ['SELECT * FROM publicar_alta($1)', [v - 1]])))?.code).toBe('AL409');
  });
  it('todo o nada: un servicio que nombra a alguien fuera del equipo deshace TODO', async () => {
    await guardar(A.negocio_id, await version(A.negocio_id), 'servicio', { nombre: 'Barba', precio_centavos: 10000, duracion_min: 30, personas: ['Fantasma'] });
    await guardar(A.negocio_id, await version(A.negocio_id), 'horario', { persona: null, dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' });
    for (const p of ['equipo', 'servicios', 'horarios', 'clientes', 'revision']) await como(A.negocio_id, [`UPDATE alta SET paso = '${p}'`]);
    await como(A.negocio_id, [`UPDATE alta_dato SET estado = 'confirmado' WHERE tipo = 'vocabulario'`]);
    const v0 = await version(A.negocio_id);
    const e = await err(() => como(A.negocio_id, ['SELECT * FROM publicar_alta($1)', [v0]]));
    expect(e?.code).toBe('AL422');
    expect(e?.message).toContain('Fantasma');
    expect(await como(A.negocio_id, ['SELECT count(*)::int AS n FROM persona'])).toEqual([{ n: 0 }]);
    expect(await como(A.negocio_id, ['SELECT count(*)::int AS n FROM servicio'])).toEqual([{ n: 0 }]);
    expect(await como(A.negocio_id, ['SELECT publicado_en FROM negocio'])).toEqual([{ publicado_en: null }]);
  });
  it('publica una vez: copia todo, queda público; la segunda devuelve lo mismo con nuevo = false', async () => {
    await guardar(A.negocio_id, await version(A.negocio_id), 'servicio', { nombre: 'Barba', personas: [] });
    const v = await version(A.negocio_id);
    const [r1] = await como(A.negocio_id, ['SELECT * FROM publicar_alta($1)', [v]]);
    expect(r1).toMatchObject({ negocio_id: A.negocio_id, slug: A.slug, nombre: 'El Güero Barbería', giro: 'Barbería', nuevo: true });
    const [r2] = await como(A.negocio_id, ['SELECT * FROM publicar_alta($1)', [v]]);
    expect(r2).toMatchObject({ slug: A.slug, nuevo: false });
    expect(await como(A.negocio_id, ['SELECT count(*)::int AS n FROM servicio'])).toEqual([{ n: 2 }]);
    expect(await como(A.negocio_id, ['SELECT count(*)::int AS n FROM horario'])).toEqual([{ n: 6 }]);
    const pub = (await app('SELECT negocio_publico($1) AS j', [A.slug]))[0]!.j;
    expect(pub.negocio).toMatchObject({ nombre: 'El Güero Barbería', zona_horaria: 'America/Monterrey', vocabulario: VOC });
    expect(pub.persona_servicio).toHaveLength(2); // Beto/Toño (el que entró) hace los 2
  });
  it('ya publicado: el candado de versión responde AL423', async () => {
    const v0 = await version(A.negocio_id);
    expect((await err(() => como(A.negocio_id, ['SELECT alta_tomar_version($1)', [v0]])))?.code).toBe('AL423');
  });
});

describe('aislamiento A/B con RLS (R29)', () => {
  beforeAll(async () => {
    await como(B.negocio_id, ['SELECT alta_registrar_archivo($1, $2, $3, $4, $5, $6, NULL, 0, NULL)',
      ['bbbbbbbb-1111-4000-8000-000000000001', 'clientes.csv', 'csv', 10, 'k', 'leido']]);
    await como(B.negocio_id, [`INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, origen, archivo_id, confianza)
      VALUES ($1, $2, 'cliente', '{"nombre":"Cliente de B","telefono":"3312345678"}', 'lector', 'bbbbbbbb-1111-4000-8000-000000000001', 0.9)`,
      [B.negocio_id, B.alta_id]]);
  });
  it('A no ve el alta, archivos ni propuestos de B, aunque los pida por id', async () => {
    expect((await como(A.negocio_id, ['SELECT id FROM alta'])).map((r) => r.id)).toEqual([A.alta_id]);
    expect(await como(A.negocio_id, ['SELECT * FROM archivo WHERE alta_id = $1', [B.alta_id]])).toEqual([]);
    expect(JSON.stringify(await como(A.negocio_id, ['SELECT datos FROM alta_dato']))).not.toContain('Cliente de B');
    expect(await como(GUERO, ['SELECT * FROM alta_dato'])).toEqual([]);
  });
  it('A no puede decidir ni escribir sobre lo de B', async () => {
    const [d] = await como(B.negocio_id, [`SELECT id FROM alta_dato WHERE tipo = 'cliente'`]);
    expect((await err(() => como(GUERO, ['SELECT alta_decidir($1::uuid[], NULL, NULL)', [[d!.id]]])))?.code).toBe('AL404');
    expect((await err(() => como(A.negocio_id, [`INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, origen) VALUES ($1, $2, 'persona', '{"nombre":"x"}', 'formulario')`,
      [B.negocio_id, B.alta_id]])))?.code).toBe('42501');
  });
  it('máximo 10 archivos por alta (AL413)', async () => {
    for (let i = 2; i <= 10; i++) {
      await como(B.negocio_id, ['SELECT alta_registrar_archivo(gen_random_uuid(), $1, $2, 10, $3, $4, NULL, 0, NULL)', [`f${i}.csv`, 'csv', 'k', 'leido']]);
    }
    expect((await err(() => como(B.negocio_id, ['SELECT alta_registrar_archivo(gen_random_uuid(), $1, $2, 10, $3, $4, NULL, 0, NULL)', ['f11.csv', 'csv', 'k', 'leido']])))?.code).toBe('AL413');
  });
});
