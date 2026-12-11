// R1, R4: contadores de las esquinas. UNA consulta: hoy en la zona del negocio, citas de hoy, por marcar, vendido y en espera.
import { PanelInicioEsquema, type PanelInicio } from '@deskathon/shared';
import { porNegocio, validarSalida } from '../../base';
import { ahoraDe, negocioDe, num, type Ctx } from '../comun';
import { fraseInicio } from '../frases';
import { paramsRango, RANGO } from '../sql';
import { FalloApi } from '../../base';

const CONSULTA = `
  WITH ${RANGO}
  SELECT to_char(rr.hoy, 'YYYY-MM-DD') AS hoy,
    coalesce((SELECT s.moneda FROM servicio s WHERE s.negocio_id = $1::uuid ORDER BY s.activo DESC, s.nombre, s.id LIMIT 1), 'MXN') AS moneda,
    (SELECT count(*)::int FROM cita c WHERE c.negocio_id = $1::uuid AND c.estado <> 'cancelada' AND c.inicio >= rr.ini AND c.inicio < rr.fin) AS citas_hoy,
    (SELECT count(*)::int FROM cita c WHERE c.negocio_id = $1::uuid AND c.estado = 'confirmada' AND c.fin <= $2::timestamptz) AS por_marcar,
    (SELECT coalesce(sum(c.precio_centavos), 0)::bigint FROM cita c
      WHERE c.negocio_id = $1::uuid AND c.estado = 'atendida' AND c.inicio >= rr.ini AND c.inicio < rr.fin) AS vendido,
    (SELECT count(*)::int FROM lista_espera le
      WHERE le.negocio_id = $1::uuid AND le.estado = 'activa' AND (le.hasta_fecha IS NULL OR le.hasta_fecha >= rr.hoy)) AS en_espera
    FROM rr`;

export async function verInicio(c: Ctx): Promise<PanelInicio> {
  const negocio = negocioDe(c);
  const [filas] = await porNegocio(c, (sql) => [sql.query(CONSULTA, paramsRango(negocio, ahoraDe(c), { periodo: 'hoy' }))]);
  const f = filas?.[0];
  if (!f) throw new FalloApi('NO_AUTORIZADO');
  const d = { citas_hoy: num(f.citas_hoy), por_marcar: num(f.por_marcar), vendido: num(f.vendido) };
  return validarSalida(PanelInicioEsquema, {
    frase_resumen: fraseInicio(d), fecha: f.hoy, citas_hoy: d.citas_hoy, por_marcar: d.por_marcar,
    en_espera: num(f.en_espera), vendido_hoy_centavos: d.vendido, moneda: f.moneda,
  });
}
