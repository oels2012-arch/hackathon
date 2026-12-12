// Semilla 0402_lista_espera_fechas: renueva las fechas vencidas del ejemplo (citas 0201 y lista de espera 0401)
// desde now() en Ciudad de México. Idempotente; no toca las citas de hoy; no pisa una cita confirmada real.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';

const SEMILLA = readFileSync(new URL('../../../../db/clientes/semilla/0402_lista_espera_fechas.sql', import.meta.url), 'utf8');
const CARLOS = 'a0201000-0000-4000-8000-000000000001';   // hoy 16:00 Toño
const RICARDO = 'a0201000-0000-4000-8000-000000000004';  // mañana 10:00 Toño
const JOSE = 'a0201000-0000-4000-8000-000000000002';     // hoy 11:00 Toño
const LUIS = 'e0401000-0000-4000-8000-000000000001';
const TONO = '20000000-0000-4000-8000-000000000002';

let b: BaseLocal;
beforeAll(async () => { b = await crearBaseLocal(); });
afterAll(async () => { await b.cerrar(); });

const correr = async () => { await b.pg.exec(`BEGIN; ${SEMILLA} COMMIT;`); };
const cita = async (id: string) => (await b.pg.query<{ dia: string; hora: string; estado: string }>(
  `SELECT to_char(inicio AT TIME ZONE 'America/Mexico_City', 'YYYY-MM-DD') dia, to_char(inicio AT TIME ZONE 'America/Mexico_City', 'HH24:MI') hora, estado
     FROM cita WHERE id = $1`, [id])).rows[0]!;
const hoyMx = async (dias = 0) => (await b.pg.query<{ d: string }>(
  `SELECT to_char((now() AT TIME ZONE 'America/Mexico_City')::date + $1::int, 'YYYY-MM-DD') d`, [dias])).rows[0]!.d;

describe('semilla 0402', () => {
  it('mueve a hoy/mañana las citas de ejemplo que quedaron atrás, las deja confirmadas y borra su hueco viejo', async () => {
    // Simula que pasaron 5 días: la de Carlos se canceló (con su hueco) y la de Ricardo quedó atendida (con su venta).
    await b.pg.exec(`
      UPDATE cita SET inicio = inicio - interval '5 days', fin = fin - interval '5 days' WHERE id::text LIKE 'a0201000-%';
      UPDATE cita SET estado = 'cancelada', cancelada_en = now(), cancelada_por = 'cliente' WHERE id = '${CARLOS}';
      UPDATE cita SET estado = 'atendida' WHERE id = '${RICARDO}';
      INSERT INTO hueco (negocio_id, cita_cancelada_id, persona_id, inicio, fin)
        SELECT negocio_id, id, persona_id, inicio, fin FROM cita WHERE id = '${CARLOS}';
      UPDATE lista_espera SET estado = 'vencida', hasta_fecha = (now() - interval '5 days')::date WHERE id = '${LUIS}';`);
    expect((await b.pg.query(`SELECT 1 FROM venta WHERE cita_id = $1`, [RICARDO])).rows).toHaveLength(1);

    await correr();
    await correr();   // dos veces: sin daño

    expect(await cita(CARLOS)).toEqual({ dia: await hoyMx(), hora: '16:00', estado: 'confirmada' });
    expect(await cita(RICARDO)).toEqual({ dia: await hoyMx(1), hora: '10:00', estado: 'confirmada' });
    expect((await b.pg.query(`SELECT 1 FROM hueco WHERE cita_cancelada_id = $1`, [CARLOS])).rows).toHaveLength(0);
    expect((await b.pg.query(`SELECT 1 FROM venta WHERE cita_id = $1`, [RICARDO])).rows).toHaveLength(0);
    const l = (await b.pg.query<{ estado: string; hasta: string; dias: number[] }>(
      `SELECT estado, to_char(hasta_fecha, 'YYYY-MM-DD') hasta, dias_semana dias FROM lista_espera WHERE id = $1`, [LUIS])).rows[0]!;
    expect(l).toEqual({ estado: 'activa', hasta: await hoyMx(3), dias: [0, 1, 2, 3, 4, 5, 6] });
  });

  it('no toca las citas de hoy (una demo en curso) ni pisa una cita confirmada real', async () => {
    // Carlos ya está hoy y se cancela "en la demo": la semilla no la regresa.
    await b.pg.query(`UPDATE cita SET estado = 'cancelada' WHERE id = $1`, [CARLOS]);
    // José quedó atrás, pero a su hora de hoy (11:00 Toño) ya hay una cita real confirmada.
    await b.pg.query(`UPDATE cita SET inicio = inicio - interval '3 days', fin = fin - interval '3 days' WHERE id = $1`, [JOSE]);
    await b.pg.query(`INSERT INTO cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin)
      SELECT negocio_id, persona_id, servicio_id, '60000000-0000-4000-8000-000000000009', inicio + interval '3 days', fin + interval '3 days'
        FROM cita WHERE id = $1`, [JOSE]);
    const antes = await cita(JOSE);
    await correr();
    expect((await cita(CARLOS)).estado).toBe('cancelada');
    expect(await cita(JOSE)).toEqual(antes);
    const choques = (await b.pg.query(`SELECT count(*)::int n FROM cita WHERE persona_id = $1 AND estado = 'confirmada'
      AND inicio::date = (SELECT inicio::date FROM cita WHERE id = $2) AND to_char(inicio AT TIME ZONE 'America/Mexico_City', 'HH24') = '11'`, [TONO, JOSE])).rows;
    expect(choques).toEqual([{ n: 1 }]);
  });

  it('tampoco mueve una cita a una silla ya ocupada a esa hora (cita_lugar_sin_traslape)', async () => {
    const SILLA = '30000000-0000-4000-8000-000000000001';
    const MIGUEL = 'a0201000-0000-4000-8000-000000000003';   // hoy 16:00
    // Miguel quedó atrás y tiene silla; a su hora de hoy esa silla ya la usa otra persona (cita real).
    await b.pg.query(`UPDATE cita SET lugar_id = $2, inicio = inicio - interval '2 days', fin = fin - interval '2 days' WHERE id = $1`, [MIGUEL, SILLA]);
    await b.pg.query(`INSERT INTO cita (negocio_id, persona_id, servicio_id, cliente_id, lugar_id, inicio, fin)
      SELECT negocio_id, '20000000-0000-4000-8000-000000000001', servicio_id, '60000000-0000-4000-8000-000000000009', lugar_id,
             inicio + interval '2 days', fin + interval '2 days'
        FROM cita WHERE id = $1`, [MIGUEL]);
    const antes = await cita(MIGUEL);
    await correr();   // sin la revisión de silla, esto truena con exclusion_violation
    expect(await cita(MIGUEL)).toEqual(antes);
  });
});
