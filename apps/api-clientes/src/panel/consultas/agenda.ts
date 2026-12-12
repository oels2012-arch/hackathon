// R2–R4: citas de un periodo o rango (hasta 31 días) en la zona del negocio, por hora, con filtro opcional por persona.
import { PanelAgendaEsquema, type PanelAgenda, type PanelVentanaEntrada } from '@deskathon/shared';
import { porNegocio, validarSalida } from '../../base';
import { ahoraDe, aCita, COLUMNAS_CITA, JOINS_CITA, leerContexto, negocioDe, validarRango, type Ctx } from '../comun';
import { etiquetaRango, fraseAgenda } from '../frases';
import { consultaContexto, paramsRango, RANGO } from '../sql';

export const AGENDA_MAX_DIAS = 31;

const CITAS = `
  WITH ${RANGO}
  SELECT ${COLUMNAS_CITA('$2')}
    FROM rr
    JOIN cita c ON c.negocio_id = $1::uuid AND c.inicio >= rr.ini AND c.inicio < rr.fin AND c.reagendada_a IS NULL
    ${JOINS_CITA}
   WHERE ($6::uuid IS NULL OR c.persona_id = $6::uuid)
   ORDER BY c.inicio, c.id`;

export async function verAgenda(c: Ctx, q: PanelVentanaEntrada): Promise<PanelAgenda> {
  if (q.desde && q.hasta) validarRango(q.desde, q.hasta, AGENDA_MAX_DIAS);
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c);
  const v = q.desde && q.hasta ? { desde: q.desde, hasta: q.hasta } : { periodo: q.periodo };
  const [ctxFilas, filas] = await porNegocio(c, (sql) => [
    consultaContexto(sql, negocio, ahora, v, { persona: q.persona_id }),
    sql.query(CITAS, [...paramsRango(negocio, ahora, v), q.persona_id ?? null]),
  ]);
  const ctx = leerContexto(ctxFilas, { persona: q.persona_id });
  const citas = (filas ?? []).map(aCita);
  return validarSalida(PanelAgendaEsquema, {
    frase_resumen: fraseAgenda({
      etiqueta: etiquetaRango(ctx.desde, ctx.hasta, ctx.hoy),
      persona: ctx.persona_nombre ?? undefined,
      citas: citas.filter((x) => x.estado !== 'cancelada').length,
      por_marcar: citas.filter((x) => x.por_marcar).length,
    }),
    filtros: { desde: ctx.desde, hasta: ctx.hasta, ...(q.persona_id ? { persona_id: q.persona_id } : {}) },
    citas,
  });
}
