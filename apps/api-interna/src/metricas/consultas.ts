// SQL agregadas (R16–R17): las métricas leen de metrica_dia y negocio_registrado, nunca recorren evento.
import type { VistaEvento, VistaNegocio, VistaPorDia, VistaPorNegocio, VistaResumen } from '@deskathon/shared';
import type { Consultor } from '../base/puertos';

type Cuentas = { citas_creadas: number; citas_canceladas: number; huecos_llenados: number; dinero_recuperado_centavos: number };

export async function resumen(bd: Consultor, desde: string, hasta: string): Promise<VistaResumen> {
  const [fila] = await bd.consulta<VistaResumen>(
    `SELECT $1::date::text AS desde, $2::date::text AS hasta,
       (SELECT count(*) FROM negocio_registrado WHERE dia_alta <= $2::date)::int AS negocios_total,
       (SELECT count(*) FROM negocio_registrado WHERE dia_alta BETWEEN $1::date AND $2::date)::int AS negocios_nuevos,
       coalesce(sum(citas_creadas), 0)::int AS citas_creadas,
       coalesce(sum(citas_canceladas), 0)::int AS citas_canceladas,
       coalesce(sum(huecos_llenados), 0)::int AS huecos_llenados,
       coalesce(sum(dinero_recuperado_centavos), 0)::float8 AS dinero_recuperado_centavos
     FROM metrica_dia WHERE dia BETWEEN $1::date AND $2::date`,
    [desde, hasta],
  );
  return fila!;
}

/** Una fila por día del rango, con ceros, para graficar sin huecos. */
export function porDia(bd: Consultor, desde: string, hasta: string): Promise<VistaPorDia[]> {
  return bd.consulta<VistaPorDia>(
    `SELECT d::date::text AS dia,
       coalesce((SELECT count(*) FROM negocio_registrado n WHERE n.dia_alta = d::date), 0)::int AS negocios_nuevos,
       coalesce(sum(m.citas_creadas), 0)::int AS citas_creadas,
       coalesce(sum(m.citas_canceladas), 0)::int AS citas_canceladas,
       coalesce(sum(m.huecos_llenados), 0)::int AS huecos_llenados,
       coalesce(sum(m.dinero_recuperado_centavos), 0)::float8 AS dinero_recuperado_centavos
     FROM generate_series($1::date, $2::date, interval '1 day') AS d
     LEFT JOIN metrica_dia m ON m.dia = d::date
     GROUP BY d ORDER BY d`,
    [desde, hasta],
  );
}

export function porNegocio(bd: Consultor, desde: string, hasta: string): Promise<VistaPorNegocio[]> {
  return bd.consulta<VistaPorNegocio>(
    `SELECT n.negocio_id, n.slug, n.nombre,
       coalesce(sum(m.citas_creadas), 0)::int AS citas_creadas,
       coalesce(sum(m.citas_canceladas), 0)::int AS citas_canceladas,
       coalesce(sum(m.huecos_llenados), 0)::int AS huecos_llenados,
       coalesce(sum(m.dinero_recuperado_centavos), 0)::float8 AS dinero_recuperado_centavos
     FROM negocio_registrado n
     LEFT JOIN metrica_dia m ON m.negocio_id = n.negocio_id AND m.dia BETWEEN $1::date AND $2::date
     GROUP BY n.negocio_id, n.slug, n.nombre
     ORDER BY dinero_recuperado_centavos DESC, n.nombre, n.negocio_id`,
    [desde, hasta],
  );
}

export function negocios(bd: Consultor): Promise<VistaNegocio[]> {
  return bd.consulta<VistaNegocio>(
    `SELECT negocio_id, slug, nombre, giro, plan, to_char(registrado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS registrado_en, pendiente_datos
     FROM negocio_registrado ORDER BY registrado_en, negocio_id`,
  );
}

/**
 * Eventos sueltos más recientes. Lista CERRADA de columnas (nunca `SELECT *`): sin cita/hueco/servicio, rastreo
 * ni recibido_en. El nombre es el del negocio (empresa cliente), no de una persona.
 */
export function eventosRecientes(bd: Consultor, limite: number): Promise<VistaEvento[]> {
  return bd.consulta<VistaEvento>(
    `SELECT e.evento_id, e.tipo, e.negocio_id, n.slug AS negocio_slug, n.nombre AS negocio_nombre,
       to_char(e.ocurrio_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS ocurrio_en,
       e.dia::text AS dia, e.monto_centavos, e.moneda
     FROM evento e JOIN negocio_registrado n ON n.negocio_id = e.negocio_id
     ORDER BY e.ocurrio_en DESC, e.evento_id DESC
     LIMIT $1`,
    [limite],
  );
}

/** Reconstruye metrica_dia desde evento (si se corrompe). Solo local/operación manual. */
export async function reconstruirMetricas(bd: import('../base/puertos').BaseDatos): Promise<void> {
  await bd.transaccion(async (tx) => {
    await tx.consulta('DELETE FROM metrica_dia');
    await tx.consulta(
      `INSERT INTO metrica_dia (dia, negocio_id, citas_creadas, citas_canceladas, huecos_llenados, dinero_recuperado_centavos)
       SELECT dia, negocio_id,
         count(*) FILTER (WHERE tipo = 'cita_creada'), count(*) FILTER (WHERE tipo = 'cita_cancelada'),
         count(*) FILTER (WHERE tipo = 'hueco_llenado'),
         coalesce(sum(monto_centavos) FILTER (WHERE tipo = 'hueco_llenado'), 0)
       FROM evento WHERE tipo <> 'negocio_registrado' GROUP BY dia, negocio_id`,
    );
  });
}
