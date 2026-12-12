// R7: lista de espera de T-040 (0401), con consulta PROPIA de solo lectura (no se acopla al cajón llenahuecos).
// Vigente = estado 'activa' y (sin fecha límite o límite >= hoy en la zona del negocio). Sin teléfonos.
import { PanelListaEsperaEsquema, type PanelListaEspera, type PanelListaEsperaEntrada } from '@deskathon/shared';
import { porNegocio, validarSalida } from '../../base';
import { ahoraDe, iso, leerContexto, negocioDe, type Ctx } from '../comun';
import { fraseEspera } from '../frases';
import { consultaContexto, paramsRango, RANGO } from '../sql';

const LISTA = `
  WITH ${RANGO}
  SELECT le.id, cl.nombre AS cl_nombre, s.id AS s_id, s.nombre AS s_nombre, p.id AS p_id, p.nombre AS p_nombre,
         le.dias_semana, to_char(le.hora_desde, 'HH24:MI') AS hora_desde, to_char(le.hora_hasta, 'HH24:MI') AS hora_hasta, le.creado
    FROM rr
    JOIN lista_espera le ON le.negocio_id = $1::uuid AND le.estado = 'activa' AND (le.hasta_fecha IS NULL OR le.hasta_fecha >= rr.hoy)
    JOIN cliente cl ON cl.negocio_id = le.negocio_id AND cl.id = le.cliente_id
    JOIN servicio s ON s.negocio_id = le.negocio_id AND s.id = le.servicio_id
    LEFT JOIN persona p ON p.negocio_id = le.negocio_id AND p.id = le.persona_id
   WHERE ($6::uuid IS NULL OR le.persona_id = $6::uuid OR le.persona_id IS NULL)
     AND ($7::uuid IS NULL OR le.servicio_id = $7::uuid)
   ORDER BY le.creado, le.id`;

export async function verListaEspera(c: Ctx, q: PanelListaEsperaEntrada): Promise<PanelListaEspera> {
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c);
  const v = { periodo: 'hoy' as const };
  const [ctxFilas, filas = []] = await porNegocio(c, (sql) => [
    consultaContexto(sql, negocio, ahora, v, { persona: q.persona_id, servicio: q.servicio_id }),
    sql.query(LISTA, [...paramsRango(negocio, ahora, v), q.persona_id ?? null, q.servicio_id ?? null]),
  ]);
  leerContexto(ctxFilas, { persona: q.persona_id, servicio: q.servicio_id });
  return validarSalida(PanelListaEsperaEsquema, {
    frase_resumen: fraseEspera(filas.length),
    filtros: { ...(q.persona_id ? { persona_id: q.persona_id } : {}), ...(q.servicio_id ? { servicio_id: q.servicio_id } : {}) },
    personas: filas.map((f) => ({
      id: f.id,
      cliente: { nombre: f.cl_nombre },
      servicio: { id: f.s_id, nombre: f.s_nombre },
      persona: f.p_id ? { id: f.p_id, nombre: f.p_nombre } : null,
      dias_semana: ((f.dias_semana as number[] | null) ?? []).map(Number),
      hora_desde: f.hora_desde ?? null,
      hora_hasta: f.hora_hasta ?? null,
      desde_cuando: iso(f.creado),
    })),
  });
}
