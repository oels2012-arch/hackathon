// R8–R10: ventas de un periodo o rango. Solo citas 'atendida' con el precio COPIADO en la cita; 'no_vino' se cuenta aparte;
// 'cancelada' ni se lee. Día = día local de inicio de la cita. Total, por persona, por servicio y por día salen de la MISMA
// consulta (GROUPING SETS): una sola fuente de verdad (R9).
import { PanelVentasEsquema, type PanelVentas, type PanelVentanaEntrada } from '@deskathon/shared';
import { porNegocio, validarSalida } from '../../base';
import { ahoraDe, leerContexto, negocioDe, num, validarRango, type Ctx } from '../comun';
import { etiquetaRango, fraseVentas } from '../frases';
import { consultaContexto, paramsRango, RANGO } from '../sql';

export const VENTAS_MAX_DIAS = 366;

const VENTAS = `
  WITH ${RANGO}
  SELECT GROUPING(x.persona_id, x.servicio_id, x.dia) AS g,
         x.persona_id, max(x.p_nombre) AS p_nombre, x.servicio_id, max(x.s_nombre) AS s_nombre, x.dia,
         coalesce(sum(x.precio) FILTER (WHERE x.estado = 'atendida'), 0)::bigint AS total,
         (count(*) FILTER (WHERE x.estado = 'atendida'))::int AS citas,
         (count(*) FILTER (WHERE x.estado = 'no_vino'))::int AS no_vino
    FROM (
      SELECT c.persona_id, p.nombre AS p_nombre, c.servicio_id, s.nombre AS s_nombre, c.estado, c.precio_centavos AS precio,
             to_char(c.inicio AT TIME ZONE rr.zona, 'YYYY-MM-DD') AS dia
        FROM rr
        JOIN cita c ON c.negocio_id = $1::uuid AND c.estado IN ('atendida', 'no_vino') AND c.inicio >= rr.ini AND c.inicio < rr.fin
        JOIN persona p  ON p.negocio_id = c.negocio_id AND p.id = c.persona_id
        JOIN servicio s ON s.negocio_id = c.negocio_id AND s.id = c.servicio_id
       WHERE ($6::uuid IS NULL OR c.persona_id = $6::uuid)
    ) x
   GROUP BY GROUPING SETS ((), (x.persona_id), (x.servicio_id), (x.dia))`;

export async function verVentas(c: Ctx, q: PanelVentanaEntrada): Promise<PanelVentas> {
  if (q.desde && q.hasta) validarRango(q.desde, q.hasta, VENTAS_MAX_DIAS);
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c);
  const v = q.desde && q.hasta ? { desde: q.desde, hasta: q.hasta } : { periodo: q.periodo };
  const [ctxFilas, filas = []] = await porNegocio(c, (sql) => [
    consultaContexto(sql, negocio, ahora, v, { persona: q.persona_id }),
    sql.query(VENTAS, [...paramsRango(negocio, ahora, v), q.persona_id ?? null]),
  ]);
  const ctx = leerContexto(ctxFilas, { persona: q.persona_id });

  const d = (f: Record<string, unknown>) => ({ total_centavos: num(f.total), citas: num(f.citas), no_vino: num(f.no_vino) });
  const porTotal = <T extends { total_centavos: number; citas: number }>(a: T, b: T) => b.total_centavos - a.total_centavos || b.citas - a.citas;
  // GROUPING(persona, servicio, dia): 7 = total; 3 = por persona; 5 = por servicio; 6 = por día.
  const del = (g: number) => filas.filter((f) => num(f.g) === g);
  const total = d(del(7)[0] ?? {});
  return validarSalida(PanelVentasEsquema, {
    frase_resumen: fraseVentas({
      etiqueta: etiquetaRango(ctx.desde, ctx.hasta, ctx.hoy), persona: ctx.persona_nombre ?? undefined,
      total: total.total_centavos, citas: total.citas, no_vino: total.no_vino,
    }),
    filtros: { desde: ctx.desde, hasta: ctx.hasta, ...(q.persona_id ? { persona_id: q.persona_id } : {}) },
    ...total,
    moneda: ctx.moneda,
    ticket_promedio_centavos: total.citas ? Math.round(total.total_centavos / total.citas) : 0,
    por_persona: del(3).map((f) => ({ persona: { id: f.persona_id, nombre: f.p_nombre }, ...d(f) })).sort(porTotal),
    por_servicio: del(5).map((f) => ({ servicio: { id: f.servicio_id, nombre: f.s_nombre }, ...d(f) })).sort(porTotal),
    por_dia: del(6).map((f) => ({ dia: f.dia, ...d(f) })).sort((a, b) => String(a.dia).localeCompare(String(b.dia))),
  });
}
