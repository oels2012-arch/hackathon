// R8–R10: ventas de un periodo o rango. Fuente única: la tabla `venta` (0502, T-108): las automáticas de citas 'atendida'
// (precio copiado en la cita, día = inicio de la cita) y las que registra el dueño con su monto (con cita o sueltas).
// 'no_vino' se cuenta aparte desde `cita`. Total, por persona, por servicio y por día salen de la MISMA consulta
// (GROUPING SETS): una sola fuente de verdad (R9). `citas` = ventas ligadas a cita; el ticket promedio usa todas las ventas.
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
         coalesce(sum(x.monto) FILTER (WHERE x.tipo = 'venta'), 0)::bigint AS total,
         (count(*) FILTER (WHERE x.tipo = 'venta' AND x.con_cita))::int AS citas,
         (count(*) FILTER (WHERE x.tipo = 'venta'))::int AS ventas,
         (count(*) FILTER (WHERE x.tipo = 'no_vino'))::int AS no_vino
    FROM (
      SELECT v.persona_id, p.nombre AS p_nombre, v.servicio_id, s.nombre AS s_nombre, 'venta' AS tipo, v.monto_centavos AS monto,
             (v.cita_id IS NOT NULL) AS con_cita, to_char(v.fecha AT TIME ZONE rr.zona, 'YYYY-MM-DD') AS dia
        FROM rr
        JOIN venta v ON v.negocio_id = $1::uuid AND v.fecha >= rr.ini AND v.fecha < rr.fin
        LEFT JOIN persona p  ON p.negocio_id = v.negocio_id AND p.id = v.persona_id
        LEFT JOIN servicio s ON s.negocio_id = v.negocio_id AND s.id = v.servicio_id
       WHERE ($6::uuid IS NULL OR v.persona_id = $6::uuid)
      UNION ALL
      SELECT c.persona_id, p.nombre, c.servicio_id, s.nombre, 'no_vino', 0, true, to_char(c.inicio AT TIME ZONE rr.zona, 'YYYY-MM-DD')
        FROM rr
        JOIN cita c ON c.negocio_id = $1::uuid AND c.estado = 'no_vino' AND c.inicio >= rr.ini AND c.inicio < rr.fin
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
  const totalFila = del(7)[0] ?? {};
  const total = d(totalFila);
  return validarSalida(PanelVentasEsquema, {
    frase_resumen: fraseVentas({
      etiqueta: etiquetaRango(ctx.desde, ctx.hasta, ctx.hoy), persona: ctx.persona_nombre ?? undefined,
      total: total.total_centavos, citas: total.citas, no_vino: total.no_vino,
    }),
    filtros: { desde: ctx.desde, hasta: ctx.hasta, ...(q.persona_id ? { persona_id: q.persona_id } : {}) },
    ...total,
    moneda: ctx.moneda,
    ticket_promedio_centavos: num(totalFila.ventas) ? Math.round(total.total_centavos / num(totalFila.ventas)) : 0,
    por_persona: del(3).filter((f) => f.persona_id != null).map((f) => ({ persona: { id: f.persona_id, nombre: f.p_nombre }, ...d(f) })).sort(porTotal),
    por_servicio: del(5).filter((f) => f.servicio_id != null).map((f) => ({ servicio: { id: f.servicio_id, nombre: f.s_nombre }, ...d(f) })).sort(porTotal),
    por_dia: del(6).map((f) => ({ dia: f.dia, ...d(f) })).sort((a, b) => String(a.dia).localeCompare(String(b.dia))),
  });
}
