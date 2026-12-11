// R13–R17: marcar atendida / no vino. UN UPDATE condicional (estado esperado + ya empezó) que además escribe la bitácora
// en la MISMA sentencia. Dos clics o dos dispositivos: solo uno cambia la fila (R17); repetir el botón es seguro (R15).
// Lote de 2 consultas en una transacción: (1) el UPDATE+bitácora y (2) por qué no cambió, si no cambió.
import { CitaMarcadaEsquema, type CitaMarcada } from '@deskathon/shared';
import { FalloApi, porNegocio, validarSalida } from '../base';
import { ahoraDe, negocioDe, type Ctx } from './comun';

export type EstadoMarca = 'atendida' | 'no_vino';

const MARCAR = `
  WITH previa AS (
    SELECT id, estado FROM cita WHERE id = $1::uuid AND negocio_id = $2::uuid FOR UPDATE
  ), cambio AS (
    UPDATE cita c SET estado = $3::text
      FROM previa
     WHERE c.id = previa.id AND c.negocio_id = $2::uuid
       AND c.estado IN ('confirmada', $4::text) AND c.inicio <= $5::timestamptz
    RETURNING c.id, previa.estado AS de
  )
  INSERT INTO cita_marca (negocio_id, cita_id, de_estado, a_estado)
  SELECT $2::uuid, cambio.id, cambio.de, $3::text FROM cambio
  RETURNING cita_id`;

const POR_QUE = `
  SELECT estado, inicio > $3::timestamptz AS futura FROM cita WHERE id = $1::uuid AND negocio_id = $2::uuid`;

export async function marcarCita(c: Ctx, citaId: string, a: EstadoMarca): Promise<CitaMarcada> {
  const otro: EstadoMarca = a === 'atendida' ? 'no_vino' : 'atendida';
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c).toISOString();
  const [hecho, motivo] = await porNegocio(c, (sql) => [
    sql.query(MARCAR, [citaId, negocio, a, otro, ahora]),
    sql.query(POR_QUE, [citaId, negocio, ahora]),
  ]);
  if (hecho?.[0]) return validarSalida(CitaMarcadaEsquema, { id: citaId, estado: a, cambio: true });

  const f = motivo?.[0];
  if (!f) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa cita no existe.' });
  if (f.estado === a) return validarSalida(CitaMarcadaEsquema, { id: citaId, estado: a, cambio: false });
  if (f.estado === 'cancelada') throw new FalloApi('CONFLICTO', { mensaje: 'Esa cita está cancelada; no se puede marcar.' });
  if (f.futura) throw new FalloApi('CONFLICTO', { mensaje: 'Esa cita todavía no empieza.' });
  throw new FalloApi('CONFLICTO', { mensaje: 'Esa cita no se puede marcar así.' });
}
