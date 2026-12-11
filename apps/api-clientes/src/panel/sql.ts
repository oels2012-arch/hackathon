// T-030 · Fragmentos de SQL del panel. TODO se calcula en la base con la zona del negocio (negocio.zona_horaria):
// el "hoy", la semana (lunes a domingo), el mes y los límites de cada día (también en cambios de horario).
// Cada ruta es UN lote (transacción no interactiva, como el driver HTTP de Neon): nada de leer-decidir-escribir en TS.
//
// Parámetros FIJOS de toda consulta que use RANGO:
//   $1 negocio_id · $2 ahora (reloj) · $3 desde (fecha o null) · $4 periodo ('hoy'|'semana'|'mes' o null) · $5 hasta (fecha o null)
// Con periodo, desde/hasta se ignoran; sin periodo, mandan desde/hasta. Extras de cada consulta desde $6.
import type { Fila, SqlTx } from '../base';

/** Ventana de tiempo ya resuelta: `rr.desde/hasta` (fechas locales), `rr.ini/fin` (instantes, fin exclusivo), `rr.hoy`, `rr.zona`. */
export const RANGO = `
  r AS (
    SELECT n.zona_horaria AS zona, x.hoy,
           CASE $4::text WHEN 'hoy' THEN x.hoy
                         WHEN 'semana' THEN date_trunc('week', x.hoy::timestamp)::date
                         WHEN 'mes' THEN date_trunc('month', x.hoy::timestamp)::date
                         ELSE $3::date END AS desde,
           CASE $4::text WHEN 'hoy' THEN x.hoy
                         WHEN 'semana' THEN date_trunc('week', x.hoy::timestamp)::date + 6
                         WHEN 'mes' THEN (date_trunc('month', x.hoy::timestamp) + interval '1 month')::date - 1
                         ELSE $5::date END AS hasta
      FROM negocio n
      CROSS JOIN LATERAL (SELECT ($2::timestamptz AT TIME ZONE n.zona_horaria)::date AS hoy) x
     WHERE n.id = $1::uuid
  ),
  rr AS (
    SELECT r.*, (r.desde)::timestamp AT TIME ZONE r.zona AS ini, (r.hasta + 1)::timestamp AT TIME ZONE r.zona AS fin FROM r
  )`;

export const dia = (col: string) => `to_char(${col}, 'YYYY-MM-DD')`;

export interface Ventana {
  periodo?: 'hoy' | 'semana' | 'mes';
  desde?: string;
  hasta?: string;
}

/** Los 5 parámetros fijos de RANGO, en orden. */
export function paramsRango(negocio: string, ahora: Date, v: Ventana): unknown[] {
  return v.periodo
    ? [negocio, ahora.toISOString(), null, v.periodo, null]
    : [negocio, ahora.toISOString(), v.desde ?? null, null, v.hasta ?? null];
}

/**
 * Contexto: zona, moneda, hoy, la ventana resuelta y, si se piden ($6 persona, $7 servicio), que sean de este negocio
 * (si no, su nombre sale null y la ruta responde 404 igual que si no existieran).
 */
export const CONTEXTO = `
  WITH ${RANGO}
  SELECT rr.zona, to_char(rr.hoy, 'YYYY-MM-DD') AS hoy, to_char(rr.desde, 'YYYY-MM-DD') AS desde, to_char(rr.hasta, 'YYYY-MM-DD') AS hasta,
         coalesce((SELECT s.moneda FROM servicio s WHERE s.negocio_id = $1::uuid ORDER BY s.activo DESC, s.nombre, s.id LIMIT 1), 'MXN') AS moneda,
         (SELECT p.nombre FROM persona p WHERE p.negocio_id = $1::uuid AND p.id = $6::uuid) AS persona_nombre,
         (SELECT s.nombre FROM servicio s WHERE s.negocio_id = $1::uuid AND s.id = $7::uuid) AS servicio_nombre
    FROM rr`;

export interface Contexto {
  zona: string;
  hoy: string;
  desde: string;
  hasta: string;
  moneda: string;
  persona_nombre: string | null;
  servicio_nombre: string | null;
}

export function consultaContexto(sql: SqlTx, negocio: string, ahora: Date, v: Ventana, f: { persona?: string; servicio?: string } = {}) {
  return sql.query(CONTEXTO, [...paramsRango(negocio, ahora, v), f.persona ?? null, f.servicio ?? null]);
}

export const iso = (v: unknown) => new Date(v as string | Date).toISOString();
export const num = (v: unknown) => Number(v ?? 0);
export type { Fila };
