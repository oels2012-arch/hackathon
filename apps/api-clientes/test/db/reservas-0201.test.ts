// T-020 · 0201_reservas.sql encima de la 0001 de main (+ semillas 0001, 0201 y 9001), sin red (PGlite).
// La app corre como app_clientes con RLS (b.sql); lo que prepara datos corre como dueño (b.pg, se salta el RLS,
// igual que neondb_owner en Neon). Es la prueba de 31 casos de la rama de reservas, ajustada a los nombres y
// datos de main, más casos nuevos (reservar_dueno, cancelar_dueno, negocio sin publicar).
// Los casos dependen del anterior: vitest los corre en orden.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { archivos } from '../../../../db/migrar.mjs';
import { consultarComoNegocio } from '../../src/base/db';
import { crearBaseLocal, reaplicar, type BaseLocal } from '../../src/base/simulados';
import { GUERO, LUPITA } from '../apoyo';

const ZONA = 'America/Mexico_City';
const G = 'el-guero-barberia';
const SC = '40000000-0000-4000-8000-000000000001'; // Corte 30 min $150
const SB = '40000000-0000-4000-8000-000000000002'; // Barba 20 min (Toño no la hace)
const BETO = '20000000-0000-4000-8000-000000000001';
const TONO = '20000000-0000-4000-8000-000000000002';
const MEMO = '20000000-0000-4000-8000-000000000003';
const LUPITA_PERSONA = '20000000-0000-4000-8000-000000000201';
const LUPITA_SERVICIO = '40000000-0000-4000-8000-000000000201';

type Fila = Record<string, any>;
type Err = { code?: string; message: string } | null;
let b: BaseLocal;

/** Como app_clientes, sin negocio fijado (lo que hace la liga pública). */
const app = async (q: string, p: unknown[] = []) => (await b.sql.query(q, p)) as Fila[];
/** Como app_clientes con el negocio de la sesión (porNegocio de main). */
const como = async (negocio: string, q: string, p: unknown[] = []) =>
  ((await consultarComoNegocio(b.sql, negocio, (sql) => [sql.query(q, p)]))[0] ?? []) as Fila[];
/** Como dueño de la base (se salta el RLS): preparar datos. */
const dueno = async (q: string, p: unknown[] = []) => (await b.pg.query<Fila>(q, p)).rows;
const err = async (fn: () => Promise<unknown>): Promise<Err> => {
  try { await fn(); return null; } catch (e) { return e as Err; }
};
/**
 * Instante UTC del día de prueba + d días (0 = lunes de dentro de dos semanas … 5 = sábado), a las h hora local.
 * Así nunca cae en domingo (cerrado) ni en el pasado, sea el día que sea.
 */
const slot = async (d: number, h: number) =>
  (await dueno(`SELECT ((date_trunc('week', now() AT TIME ZONE '${ZONA}') + make_interval(days => 14 + $1, mins => $2)) AT TIME ZONE '${ZONA}') AS x`,
    [d, Math.round(h * 60)]))[0]!.x as Date;
const reservar = async (slug: string, persona: string | null, inicio: Date, nombre = 'Ana', tel = '3398765432', servicio = SC) =>
  (await app(`SELECT * FROM reservar_publico($1,$2,$3,$4,$5,$6)`, [slug, servicio, persona, inicio, nombre, tel]))[0]!;
const reservarErr = (slug: string, persona: string | null, inicio: Date, nombre = 'x', tel = '3300000005', servicio = SC) =>
  err(() => app(`SELECT * FROM reservar_publico($1,$2,$3,$4,$5,$6)`, [slug, servicio, persona, inicio, nombre, tel]));
const cancelar = async (token: string) => (await app(`SELECT resultado r FROM cancelar_publico($1)`, [token]))[0]!.r as string;

beforeAll(async () => {
  b = await crearBaseLocal();
});
afterAll(async () => {
  await b.cerrar();
});

describe('0201 reservas sobre la 0001 de main (31 casos + nuevos)', () => {
  let A: Date, r1: string, r2: string;

  it('1. 0201 y su semilla se aplican como dueño, después de 0001', () => {
    expect(b.aplicadas).toEqual(expect.arrayContaining(['migraciones/0001_base.sql', 'migraciones/0201_reservas.sql', 'semilla/0201_citas_ejemplo.sql']));
    expect(b.aplicadas.indexOf('migraciones/0201_reservas.sql')).toBeGreaterThan(b.aplicadas.indexOf('migraciones/0001_base.sql'));
  });
  it('2. 0201 es idempotente: correrla otra vez a mano y forzar semillas no truena', async () => {
    const sql0201 = archivos('migraciones').find((a) => a.nombre === 'migraciones/0201_reservas.sql')!.sql;
    await b.pg.exec(sql0201);
    await reaplicar(b.pg, { forzarSemillas: true });
  });
  it('3. semilla x2 sin duplicados: 6 citas de El Güero', async () => {
    expect((await como(GUERO, `SELECT count(*)::int n FROM cita`))[0]!.n).toBe(6);
  });
  it('4. la semilla de citas no agrega clientes: El Güero sigue con 10', async () => {
    expect((await como(GUERO, `SELECT count(*)::int n FROM cliente`))[0]!.n).toBe(10);
  });
  it('5. Juan Carlos, Corte, hoy 16:00 con Toño', async () => {
    const [c] = await como(GUERO, `SELECT to_char(c.inicio AT TIME ZONE '${ZONA}','YYYY-MM-DD HH24:MI') l,
        to_char(now() AT TIME ZONE '${ZONA}','YYYY-MM-DD') hoy, p.nombre, cl.nombre cliente
      FROM cita c JOIN persona p ON p.id = c.persona_id JOIN cliente cl ON cl.id = c.cliente_id
      WHERE c.token_cancelar = 'demo-carlos-corte-4pm'`);
    expect(c!.l).toBe(`${c!.hoy} 16:00`);
    expect(c!.nombre).toBe('Toño');
    expect(c!.cliente).toBe('Juan Carlos Ramírez');
  });

  it('6. reserva Toño lunes 10:00 entra, con token largo', async () => {
    A = await slot(0, 10);
    const r = await reservar(G, TONO, A);
    expect(r.persona_id).toBe(TONO);
    expect(r.token_cancelar.length).toBeGreaterThanOrEqual(32);
    expect(r.precio_centavos).toBe(15000);
    r1 = r.token_cancelar;
  });
  it('7. misma persona, misma hora -> RS409', async () => {
    expect((await reservarErr(G, TONO, A, 'Beto', '3300000001'))?.code).toBe('RS409');
  });
  it('8. traslape parcial (10:15) -> RS409', async () => {
    expect((await reservarErr(G, TONO, await slot(0, 10.25), 'Beto', '3300000001'))?.code).toBe('RS409');
  });
  it('9. misma hora, otra persona (Memo) entra', async () => {
    r2 = (await reservar(G, MEMO, A, 'Beto', '3300000001')).token_cancelar;
  });
  it('10. cita contigua (10:30, rango [) ) entra', async () => {
    expect((await reservar(G, TONO, await slot(0, 10.5))).persona_id).toBe(TONO);
  });
  it('11. "con quien sea" con todos ocupados -> RS409', async () => {
    await reservar(G, BETO, A, 'Bo', '3300000010');
    expect((await reservarErr(G, null, A, 'Cy', '3300000002'))?.code).toBe('RS409');
  });
  it('12. "con quien sea" asigna a la primera libre por nombre (Beto)', async () => {
    expect((await reservar(G, null, await slot(0, 11), 'Cy', '3300000002')).persona_id).toBe(BETO);
  });
  it('13. "con quien sea" otra vez a la misma hora -> la siguiente (Memo)', async () => {
    expect((await reservar(G, null, await slot(0, 11), 'Di', '3300000003')).persona_id).toBe(MEMO);
  });
  it('14. cancelar_publico ok', async () => {
    expect(await cancelar(r1)).toBe('ok');
  });
  it('15. la cancelada libera la hora: Toño 10:00 entra otra vez', async () => {
    expect((await reservar(G, TONO, A, 'Eve', '3300000004')).persona_id).toBe(TONO);
  });
  it('16. mismo teléfono = 1 cliente (aunque venga con otro formato)', async () => {
    const tel = `SELECT count(*)::int n FROM cliente WHERE right(regexp_replace(telefono, '\\D', '', 'g'), 10) = $1`;
    expect((await como(GUERO, tel, ['3398765432']))[0]!.n).toBe(1);
    // José Luis está en la semilla como "+52 55 5501 0001": reservar con 5555010001 lo reutiliza.
    const r = await reservar(G, BETO, await slot(1, 12), 'Pepe', '55 5501 0001');
    const [c] = await como(GUERO, `SELECT cl.id, cl.nombre, cl.telefono FROM cita c JOIN cliente cl ON cl.id = c.cliente_id WHERE c.id = $1`, [r.cita_id]);
    expect(c).toEqual({ id: '60000000-0000-4000-8000-000000000001', nombre: 'José Luis Hernández', telefono: '+52 55 5501 0001' });
  });
  it('17. fuera de horario (22:00 o domingo) -> RS003', async () => {
    expect((await reservarErr(G, TONO, await slot(0, 22)))?.code).toBe('RS003');
    expect((await reservarErr(G, TONO, await slot(6, 12)))?.code).toBe('RS003');
  });
  it('18. hora pasada -> RS004', async () => {
    expect((await reservarErr(G, TONO, new Date(Date.now() - 864e5)))?.code).toBe('RS004');
  });
  it('19. teléfono corto o nombre vacío -> RS005', async () => {
    expect((await reservarErr(G, TONO, A, 'x', '123'))?.code).toBe('RS005');
    expect((await reservarErr(G, TONO, A, '   ', '3300000019'))?.code).toBe('RS005');
  });
  it('20. servicio de otro negocio -> RS001', async () => {
    expect((await reservarErr('unas-lupita', null, A))?.code).toBe('RS001');
  });
  it('20b. persona que no hace el servicio -> RS002', async () => {
    expect((await reservarErr(G, TONO, await slot(2, 12), 'x', '3300000020', SB))?.code).toBe('RS002');
  });
  it('21. slug inexistente -> RS404', async () => {
    expect((await reservarErr('nada', null, A))?.code).toBe('RS404');
  });
  it('22. cancelar: no_existe', async () => {
    expect(await cancelar('zzz')).toBe('no_existe');
  });
  it('23. cancelar: ok', async () => {
    expect(await cancelar(r2)).toBe('ok');
  });
  it('24. cancelar: ya_cancelada', async () => {
    expect(await cancelar(r2)).toBe('ya_cancelada');
  });
  it('25. cancelar: ya_paso (la cita se mueve 3 días atrás para no chocar con las de hoy)', async () => {
    await dueno(`UPDATE cita SET inicio = now() - interval '72 hours', fin = now() - interval '71 hours' WHERE token_cancelar = 'demo-man-ricardo'`);
    expect(await cancelar('demo-man-ricardo')).toBe('ya_paso');
  });
  it('26. ocupado_publico: solo confirmadas, sin datos de cliente', async () => {
    const filas = await app(`SELECT * FROM ocupado_publico($1, $2, $3)`, [G, await slot(0, 0), await slot(1, 0)]);
    // lunes: Toño 10:00 y 10:30, Beto 10:00 y 11:00, Memo 11:00 (las de r1 y r2 se cancelaron)
    expect(filas).toHaveLength(5);
    expect(Object.keys(filas[0]!).join()).toBe('persona_id,inicio,fin');
  });
  it('27. RLS: Lupita no ve las citas de El Güero', async () => {
    expect((await como(GUERO, `SELECT count(*)::int n FROM cita`))[0]!.n).toBeGreaterThan(0);
    expect((await como(LUPITA, `SELECT count(*)::int n FROM cita`))[0]!.n).toBe(0);
  });
  it('28. RLS: Lupita no puede insertar una cita con el negocio de El Güero (WITH CHECK)', async () => {
    const e = await err(() => como(LUPITA, `INSERT INTO cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
      VALUES ($1, $2, $3, '60000000-0000-4000-8000-000000000001', now() + interval '30 days', now() + interval '31 days')`, [GUERO, TONO, SC]));
    expect(e?.code).toBe('42501');
  });
  it('29. FK compuesta: una persona de otro negocio se rechaza', async () => {
    const e = await err(() => como(LUPITA, `INSERT INTO cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
      VALUES ($1, $2, $3, '60000000-0000-4000-8000-000000000201', now() + interval '30 days', now() + interval '31 days')`, [LUPITA, TONO, LUPITA_SERVICIO]));
    expect(e?.code).toBe('23503');
  });
  it('30. PUBLIC sin EXECUTE (un rol ajeno falla) y app_clientes no puede llamar _reservar', async () => {
    await dueno(`CREATE ROLE intruso NOLOGIN`);
    const comoIntruso = (q: string) => err(() => b.pg.transaction(async (tx) => { await tx.exec('SET LOCAL ROLE intruso'); await tx.query(q); }));
    expect((await comoIntruso(`SELECT cancelar_publico('x')`))?.code).toBe('42501');
    expect((await comoIntruso(`SELECT negocio_publico('${G}')`))?.code).toBe('42501');
    const e = await err(() => app(`SELECT * FROM _reservar($1, $2, NULL, now() + interval '9 days', 'x', '3300000030', 'web')`, [GUERO, SC]));
    expect(e?.code).toBe('42501');
  });
  it('31. CHECK fin > inicio', async () => {
    const e = await err(() => dueno(`INSERT INTO cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
      VALUES ($1, $2, $3, '60000000-0000-4000-8000-000000000001', now() + interval '40 days', now() + interval '40 days')`, [GUERO, TONO, SC]));
    expect(e?.code).toBe('23514');
  });

  it('32. app.negocio_id vacío: no truena, no ve nada', async () => {
    const [vacio] = await b.sql.transaction((tx) => [tx`SELECT set_config('app.negocio_id', '', true)`, tx`SELECT count(*)::int n FROM cita`]).then((r) => r.slice(1));
    expect((vacio as Fila[])[0]!.n).toBe(0);
    expect((await app(`SELECT count(*)::int n FROM cita`))[0]!.n).toBe(0);
  });
  it('33. las funciones públicas regresan app.negocio_id a como estaba (dentro de porNegocio)', async () => {
    const desde = await slot(3, 0), hasta = await slot(4, 0), a12 = await slot(3, 12);
    const vistos = await b.pg.transaction(async (tx) => {
      await tx.exec('SET LOCAL ROLE app_clientes');
      const actual = async (k = 'app.negocio_id') => (await tx.query<{ v: string | null }>(`SELECT current_setting($1, true) v`, [k])).rows[0]!.v;
      await tx.query(`SELECT set_config('app.negocio_id', $1, true)`, [LUPITA]);
      const out: (string | null)[] = [];
      await tx.query(`SELECT * FROM ocupado_publico($1, $2, $3)`, [G, desde, hasta]);
      out.push(await actual());
      const r = await tx.query<{ token_cancelar: string }>(`SELECT * FROM reservar_publico($1,$2,$3,$4,$5,$6)`, [G, SC, TONO, a12, 'Fer', '3300000033']);
      out.push(await actual());
      await tx.query(`SELECT * FROM cancelar_publico($1)`, [r.rows[0]!.token_cancelar]);
      out.push(await actual());
      out.push(String((await tx.query<{ n: number }>(`SELECT count(*)::int n FROM cita`)).rows[0]!.n)); // Lupita sigue sin ver citas de A
      return out;
    });
    expect(vistos).toEqual([LUPITA, LUPITA, LUPITA, '0']);
  });
  it('34. sin nada fijado, las funciones lo dejan vacío (no se queda el negocio)', async () => {
    const [, , v] = await b.sql.transaction((tx) => [
      tx`SELECT * FROM ocupado_publico(${G}, now(), now() + interval '1 day')`,
      tx`SELECT * FROM reservar_publico(${G}, ${SC}, ${MEMO}, ${'2099-01-05T18:00:00Z'}, 'Gus', '3300000034')`,
      tx`SELECT current_setting('app.negocio_id', true) v`,
    ]);
    expect((v as Fila[])[0]!.v ?? '').toBe('');
  });
  it('35. cancelar_publico devuelve lo mínimo de la cita (para el Llenahuecos), sin cliente', async () => {
    const r = await reservar(G, MEMO, await slot(3, 15), 'Gil', '3300000035');
    const [c] = await app(`SELECT * FROM cancelar_publico($1)`, [r.token_cancelar]);
    expect(c).toMatchObject({ resultado: 'ok', cita_id: r.cita_id, negocio_id: GUERO, persona_id: MEMO, servicio_id: SC });
    expect(Object.keys(c!).sort().join()).toBe('cita_id,fin,inicio,negocio_id,persona_id,resultado,servicio_id');
    const [no] = await app(`SELECT * FROM cancelar_publico('zzz')`);
    expect(no!.resultado).toBe('no_existe');
    expect(no!.cita_id).toBeNull();
  });

  it('36. reservar_dueno: dentro de porNegocio, origen panel; sin negocio RS404; servicio ajeno RS001', async () => {
    const [r] = await como(GUERO, `SELECT * FROM reservar_dueno($1, $2, $3, 'Walk-in', '3300000036')`, [SC, BETO, await slot(4, 12)]);
    const [c] = await como(GUERO, `SELECT origen, negocio_id FROM cita WHERE id = $1`, [r!.cita_id]);
    expect(c).toEqual({ origen: 'panel', negocio_id: GUERO });
    const a13 = await slot(4, 13);
    expect((await err(() => app(`SELECT * FROM reservar_dueno($1, NULL, $2, 'x', '3300000036')`, [SC, a13])))?.code).toBe('RS404');
    expect((await err(() => como(LUPITA, `SELECT * FROM reservar_dueno($1, NULL, $2, 'x', '3300000036')`, [SC, a13])))?.code).toBe('RS001');
    // Lupita sí puede con lo suyo (martes 12:00)
    const [l] = await como(LUPITA, `SELECT * FROM reservar_dueno($1, $2, $3, 'Dani', '5500000036')`, [LUPITA_SERVICIO, LUPITA_PERSONA, await slot(1, 12)]);
    expect(l!.persona_id).toBe(LUPITA_PERSONA);
  });
  it('37. cancelar_dueno: corre bajo el RLS de la sesión (la cita de otro negocio "no existe")', async () => {
    const r = await reservar(G, TONO, await slot(4, 15), 'Hugo', '3300000037');
    expect((await como(LUPITA, `SELECT resultado FROM cancelar_dueno($1)`, [r.cita_id]))[0]!.resultado).toBe('no_existe');
    const [ok] = await como(GUERO, `SELECT * FROM cancelar_dueno($1)`, [r.cita_id]);
    expect(ok).toMatchObject({ resultado: 'ok', cita_id: r.cita_id, negocio_id: GUERO, persona_id: TONO });
    expect((await como(GUERO, `SELECT resultado FROM cancelar_dueno($1)`, [r.cita_id]))[0]!.resultado).toBe('ya_cancelada');
    expect((await como(GUERO, `SELECT cancelada_por FROM cita WHERE id = $1`, [r.cita_id]))[0]!.cancelada_por).toBe('dueno');
    expect((await como(GUERO, `SELECT resultado FROM cancelar_dueno($1)`, ['a0201000-0000-4000-8000-000000000004']))[0]!.resultado).toBe('ya_paso');
  });
  it('38. negocio sin publicar (en alta): no acepta reservas ni muestra ocupados', async () => {
    expect((await app(`SELECT negocio_publicado($1) p`, [G]))[0]!.p).toBe(true);
    await dueno(`UPDATE negocio SET publicado_en = NULL WHERE id = $1`, [LUPITA]);
    expect((await app(`SELECT negocio_publicado($1) p`, ['unas-lupita']))[0]!.p).toBe(false);
    const m13 = await slot(1, 13);
    expect((await err(() => app(`SELECT * FROM reservar_publico($1,$2,NULL,$3,'x','5500000038')`, ['unas-lupita', LUPITA_SERVICIO, m13])))?.code).toBe('RS404');
    expect(await app(`SELECT * FROM ocupado_publico($1, now(), now() + interval '30 days')`, ['unas-lupita'])).toEqual([]);
    await dueno(`UPDATE negocio SET publicado_en = now() WHERE id = $1`, [LUPITA]);
  });
  it('39. los negocios que ya existían quedan publicados (DEFAULT now())', async () => {
    const filas = await dueno(`SELECT count(*)::int n FROM negocio WHERE publicado_en IS NULL`);
    expect(filas[0]!.n).toBe(0);
  });
});
