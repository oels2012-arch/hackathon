// T-039 · 0805_limites_plan.sql sin red (PGlite). PERMISOS y PLANES: personas por plan (adr/0008).
// Gratis 3 · Pro 3 · Negocio 10 · prueba vencida = Gratis. Borde exacto, aislamiento A/B, reactivar, publicar el alta
// (todo o nada, error claro para la pantalla), correr la migración dos veces y forma de las funciones.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PublicadoAltaEsquema } from '@deskathon/shared';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { crearMundo, Dueno, error, type Mundo } from '../alta/mundo';

type Fila = Record<string, any>;
let b: BaseLocal;
let m: Mundo;
const MIGRACION = new URL('../../../../db/clientes/migraciones/0805_limites_plan.sql', import.meta.url);

beforeAll(async () => {
  for (const f of ['log', 'warn', 'error'] as const) vi.spyOn(console, f).mockImplementation(() => {});
  b = await crearBaseLocal();
  m = await crearMundo({ b });
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

let n = 0;
/** Negocio nuevo (como dueño de la base), sin personas y sin fila de plan (= Gratis). */
async function negocioNuevo(): Promise<string> {
  n++;
  const id = `0c050000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  await b.pg.query(`INSERT INTO negocio (id, slug, nombre, giro) VALUES ($1, $2, 'Límite', 'barbería')`, [id, `limite-${n}`]);
  return id;
}
const stripe = (q: string, p: unknown[] = []) => b.sqlStripe.query(q, p) as Promise<Fila[]>;
const negocioPlan = (negocio: string, sub: string) =>
  stripe(`SELECT stripe_activar_plan($1, $2, $3::uuid, 'negocio', 'cus_L', $4)`, [`evt_${sub}`, `cs_${sub}`, negocio, sub]);
const pruebaPro = (negocio: string, sub: string) =>
  stripe(`SELECT stripe_activar_prueba($1, $2, $3::uuid, 'cus_L', $4, now() + interval '14 days')`, [`evt_${sub}`, `cs_${sub}`, negocio, sub]);
const vencer = (negocio: string) => b.pg.query(`UPDATE plan_negocio SET prueba_hasta = now() - interval '1 minute' WHERE negocio_id = $1`, [negocio]);

/** Agrega una persona COMO LA APP (app_clientes + RLS + sesión del negocio). Devuelve '' o "código mensaje". */
async function agregar(negocio: string, nombre = 'P'): Promise<string> {
  try {
    await consultarComoNegocio(b.sql, negocio, (sql) => [sql.query('INSERT INTO persona (negocio_id, nombre) VALUES ($1::uuid, $2)', [negocio, nombre])]);
    return '';
  } catch (e) {
    const x = e as { code?: string; message: string };
    return `${x.code ?? '?'} ${x.message}`;
  }
}
async function llenar(negocio: string, cuantas: number) {
  for (let i = 0; i < cuantas; i++) expect(await agregar(negocio, `P${i + 1}`)).toBe('');
}
const activas = async (negocio: string) =>
  (await b.pg.query<{ n: number }>('SELECT count(*)::int AS n FROM persona WHERE negocio_id = $1 AND activo', [negocio])).rows[0]!.n;

describe('límite de personas por plan (borde exacto)', () => {
  it('Gratis: la 3.ª entra, la 4.ª no (AL402 con mensaje para la pantalla)', async () => {
    const g = await negocioNuevo();
    await llenar(g, 3);
    const e = await agregar(g, 'Cuarta');
    expect(e).toMatch(/^AL402 /);
    expect(e).toContain('Tu plan Gratis permite hasta 3 personas en el equipo. Para tener más, cambia al plan Negocio.');
    expect(await activas(g)).toBe(3);
  });

  it('Negocio: la 10.ª entra, la 11.ª no', async () => {
    const ng = await negocioNuevo();
    await negocioPlan(ng, 'sub_N1');
    await llenar(ng, 10);
    expect(await agregar(ng, 'Once')).toMatch(/^AL402 Tu plan Negocio permite hasta 10 personas/);
    expect(await activas(ng)).toBe(10);
  });

  it('Gratis contra Negocio: lo que a Gratis se le niega (4.ª), a Negocio se le permite', async () => {
    const g = await negocioNuevo();
    const ng = await negocioNuevo();
    await negocioPlan(ng, 'sub_N2');
    await llenar(g, 3);
    await llenar(ng, 3);
    expect(await agregar(g)).toMatch(/^AL402/);
    expect(await agregar(ng)).toBe('');
  });

  it('prueba de Pro vigente = Pro (3); vencida cuenta como Gratis (3) y lo dice', async () => {
    const p = await negocioNuevo();
    await pruebaPro(p, 'sub_P1');
    await llenar(p, 3);
    expect(await agregar(p)).toMatch(/^AL402 Tu plan Pro permite hasta 3 personas/);
    await vencer(p);
    expect(await agregar(p)).toMatch(/^AL402 Tu plan Gratis permite hasta 3 personas/);
  });

  it('Negocio que baja a Gratis: no se borra a nadie, pero ya no entra nadie más', async () => {
    const ng = await negocioNuevo();
    await negocioPlan(ng, 'sub_N3');
    await llenar(ng, 5);
    expect((await stripe(`SELECT stripe_bajar_plan('evt_baja_N3', 'sub_N3') AS r`))[0]!.r).toBe('bajado');
    expect(await activas(ng)).toBe(5);
    expect(await agregar(ng)).toMatch(/^AL402 Tu plan Gratis/);
  });

  it('solo cuentan las activas; reactivar a una que se pasa del tope también se niega', async () => {
    const g = await negocioNuevo();
    await llenar(g, 3);
    await consultarComoNegocio(b.sql, g, (sql) => [sql.query(`UPDATE persona SET activo = false WHERE negocio_id = $1::uuid AND nombre = 'P1'`, [g])]);
    expect(await agregar(g, 'Nueva')).toBe('');   // P1 inactiva: hay lugar
    const reactivar = await consultarComoNegocio(b.sql, g, (sql) => [sql.query(`UPDATE persona SET activo = true WHERE negocio_id = $1::uuid AND nombre = 'P1'`, [g])])
      .then(() => '', (e) => String((e as { code?: string }).code));
    expect(reactivar).toBe('AL402');
    // Cambiar el nombre de alguien que ya cuenta no suma.
    await consultarComoNegocio(b.sql, g, (sql) => [sql.query(`UPDATE persona SET nombre = 'P2b' WHERE negocio_id = $1::uuid AND nombre = 'P2'`, [g])]);
    expect(await activas(g)).toBe(3);
  });
});

describe('aislamiento entre negocios A y B', () => {
  it('las personas de A no cuentan para B, y el plan Negocio de A no le sirve a B', async () => {
    const A = await negocioNuevo();
    const B = await negocioNuevo();
    await negocioPlan(A, 'sub_A1');
    await llenar(A, 10);
    await llenar(B, 3);                                   // B no se ve afectado por las 10 de A
    expect(await agregar(B)).toMatch(/^AL402 Tu plan Gratis/);
    // Con la sesión de B no se puede meter una persona en A (RLS) para colarse con su plan.
    const cruzado = await consultarComoNegocio(b.sql, B, (sql) => [sql.query('INSERT INTO persona (negocio_id, nombre) VALUES ($1::uuid, $2)', [A, 'Colada'])])
      .then(() => '', (e) => String((e as Error).message));
    expect(cruzado).toMatch(/row-level security|AL402|Tu plan/i);
    expect(await activas(A)).toBe(10);
  });

  it('la app no puede leer los límites de otro negocio ni llamar las funciones internas', async () => {
    const A = await negocioNuevo();
    for (const [q, p] of [['SELECT * FROM plan_limites($1::uuid)', [A]], ['SELECT persona_limite_plan()', []]] as const) {
      const e = await consultarComoNegocio(b.sql, A, (sql) => [sql.query(q, [...p])])
        .then(() => '', (x) => String((x as Error).message));
      expect(e).toMatch(/permission denied|trigger functions can only be called as triggers/i);
    }
  });
});

describe('publicar el alta respeta el límite (todo o nada)', () => {
  /** Alta hasta revisión con N personas (solo formularios). */
  async function altaCon(d: Dueno, personas: number) {
    await d.ok('/alta/avanzar');
    for (let i = 0; i < personas; i++) await d.guardar('persona', { nombre: `Persona ${i + 1}` });
    await d.ok('/alta/avanzar');
    await d.guardar('servicio', { nombre: 'Corte', precio_centavos: 15000, duracion_min: 30, personas: ['Todos'] });
    await d.ok('/alta/avanzar');
    await d.guardar('horario', { persona: null, dias: [1, 2, 3, 4, 5], abre: '9:00', cierra: '17:00' });
    await d.ok('/alta/avanzar');
    await d.ok('/alta/saltar');
    const a = await d.avance();
    const voc = a.datos.find((x) => x.tipo === 'vocabulario' && x.estado === 'propuesto');
    return voc ? d.ok('/alta/propuestas', { confirmar: [voc.id] }) : a;
  }

  it('Gratis con 3 personas publica', async () => {
    const d = new Dueno(m);
    await d.empezar('Tres Justas', 'barberia');
    await altaCon(d, 3);
    expect(PublicadoAltaEsquema.parse(await d.ok('/alta/publicar')).avance.paso).toBe('publicado');
  });

  it('Gratis con 4 personas: 403 PROHIBIDO con el mensaje del plan, y no entra NADA', async () => {
    const d = new Dueno(m);
    const a0 = await d.empezar('Cuatro De Mas', 'barberia');
    await altaCon(d, 4);
    const r = await d.post('/alta/publicar');
    const e = await error(r, 403, 'PROHIBIDO');
    expect(e.mensaje).toBe('Tu plan Gratis permite hasta 3 personas en el equipo. Para tener más, cambia al plan Negocio.');
    const cuenta = (t: string, col = 'negocio_id') =>
      b.pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t} WHERE ${col} = $1`, [a0.negocio.id]).then((x) => x.rows[0]!.n);
    expect(await cuenta('persona')).toBe(0);
    expect(await cuenta('servicio')).toBe(0);
    expect((await b.pg.query(`SELECT 1 FROM negocio WHERE id = $1 AND publicado_en IS NOT NULL`, [a0.negocio.id])).rows).toHaveLength(0);
    expect((await d.avance()).paso).toBe('revision');   // puede quitar a alguien o cambiar de plan y volver a publicar
  });

  it('el mismo equipo de 4 con plan Negocio sí publica', async () => {
    const d = new Dueno(m);
    const a0 = await d.empezar('Cuatro Con Negocio', 'barberia');
    await negocioPlan(a0.negocio.id, 'sub_alta_N');
    await altaCon(d, 4);
    expect(PublicadoAltaEsquema.parse(await d.ok('/alta/publicar')).avance.paso).toBe('publicado');
    expect(await activas(a0.negocio.id)).toBe(4);
  });
});

describe('migración', () => {
  it('se puede correr dos veces sin daño (un solo trigger, mismo límite)', async () => {
    const sql = readFileSync(MIGRACION, 'utf8');
    await b.pg.exec(sql);
    await b.pg.exec(sql);
    const t = (await b.pg.query(`SELECT tgname FROM pg_trigger WHERE tgrelid = 'persona'::regclass AND tgname = 'persona_limite_plan'`)).rows;
    expect(t).toHaveLength(1);
    const g = await negocioNuevo();
    await llenar(g, 3);
    expect(await agregar(g)).toMatch(/^AL402/);
  });

  it('forma: SECURITY DEFINER, search_path fijo, sin EXECUTE para PUBLIC, app_clientes ni app_stripe', async () => {
    const f = (await b.pg.query<Fila>(`SELECT p.proname, p.prosecdef, p.proconfig, coalesce(p.proacl::text, '') AS acl FROM pg_proc p
      WHERE p.proname IN ('plan_limites', 'persona_limite_plan') ORDER BY p.proname`)).rows;
    expect(f).toHaveLength(2);
    for (const x of f) {
      expect(x.prosecdef).toBe(true);
      expect(x.proconfig).toEqual(['search_path=pg_catalog, public']);
      expect(x.acl).not.toMatch(/(^|[{,])=X/);
      expect(x.acl).not.toMatch(/app_clientes=X/);
      expect(x.acl).not.toMatch(/app_stripe=X/);
    }
  });

  it('los candados de 0601/0602 siguen: publicar_alta sigue siendo SECURITY DEFINER y la app no escribe paso = publicado', async () => {
    const pa = (await b.pg.query<Fila>(`SELECT prosecdef FROM pg_proc WHERE proname = 'publicar_alta'`)).rows;
    expect(pa).toEqual([{ prosecdef: true }]);
    const t = (await b.pg.query(`SELECT 1 FROM pg_trigger WHERE tgrelid = 'alta'::regclass AND tgname = 'alta_candado_paso'`)).rows;
    expect(t).toHaveLength(1);
  });
});
