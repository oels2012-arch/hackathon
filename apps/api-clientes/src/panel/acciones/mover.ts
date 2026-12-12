// T-108 · Mover / reagendar una cita. UN lote: (1) mover_cita_dueno (0502: cancela la vieja y aparta la nueva con las
// reglas de apartar; la exclusión btree_gist decide → RS409) y (2) los nombres de la cita nueva. Si la hora vieja quedó
// libre, se avisa a la lista de espera igual que al cancelar: `alCancelar` en segundo plano (no hace esperar al dueño).
import { CitaMovidaEsquema, type CitaMovida, type MoverCitaEntrada } from '@deskathon/shared';
import { enSegundoPlano, FalloApi, porNegocio, validarSalida, type Fila } from '../../base';
import { alCancelar } from '../../reservas/eventos';
import { ahoraDe, iso, type Ctx } from '../comun';
import { leerPlanLista } from '../../llenahuecos/plan';
import { errorDeAccion } from './errores';

const NUEVA = `
  SELECT c.id, c.inicio, c.fin, p.id AS p_id, p.nombre AS p_nombre, s.id AS s_id, s.nombre AS s_nombre,
         k.id AS k_id, k.nombre AS k_nombre, l.id AS l_id, l.nombre AS l_nombre
    FROM cita v
    JOIN cita c     ON c.negocio_id = v.negocio_id AND c.id = v.reagendada_a
    JOIN persona p  ON p.negocio_id = c.negocio_id AND p.id = c.persona_id
    JOIN servicio s ON s.negocio_id = c.negocio_id AND s.id = c.servicio_id
    JOIN cliente k  ON k.negocio_id = c.negocio_id AND k.id = c.cliente_id
    LEFT JOIN lugar l ON l.negocio_id = c.negocio_id AND l.id = c.lugar_id
   WHERE v.id = $1::uuid`;

export async function moverCita(c: Ctx, citaId: string, e: MoverCitaEntrada): Promise<CitaMovida> {
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [
      sql.query('SELECT * FROM mover_cita_dueno($1::uuid, $2::timestamptz, $3::uuid, $4::boolean, $5::uuid, $6::timestamptz)', [
        citaId, e.inicio ?? null, e.persona_id ?? null, e.lugar_id !== undefined, e.lugar_id ?? null, ahoraDe(c).toISOString(),
      ]),
      sql.query(NUEVA, [citaId]),
    ]);
  } catch (err) {
    throw errorDeAccion(err);
  }
  const m = filas[0]?.[0];
  const n = filas[1]?.[0];
  if (!m || !n) throw new FalloApi('INTERNO', { causa: 'mover_cita_dueno no devolvió fila' });

  const libera = m.r_libera === true;
  if (libera) {
    // La cita vieja ya está cancelada (cancelada_por 'dueno'): el llenahuecos la toma igual que una cancelación.
    const ev = {
      cita_id: String(m.r_vieja), negocio_id: String(m.r_negocio), persona_id: String(m.r_vieja_persona),
      servicio_id: String(m.r_servicio), inicio: iso(m.r_vieja_inicio), fin: iso(m.r_vieja_fin), cancelada_por: 'dueno' as const,
    };
    enSegundoPlano(c, 'alReagendar', () => alCancelar(c, ev));
  }
  return validarSalida(CitaMovidaEsquema, {
    cita: {
      id: n.id, inicio: iso(n.inicio), fin: iso(n.fin),
      persona: { id: n.p_id, nombre: n.p_nombre }, servicio: { id: n.s_id, nombre: n.s_nombre },
      cliente: { id: n.k_id, nombre: n.k_nombre }, lugar: n.l_id ? { id: n.l_id, nombre: n.l_nombre } : null,
    },
    antes: { id: m.r_vieja, inicio: iso(m.r_vieja_inicio), fin: iso(m.r_vieja_fin), persona_id: m.r_vieja_persona },
    // Gratis no tiene lista automática (T-111): no prometer un aviso que no va a salir.
    aviso_lista_espera: libera && (await leerPlanLista(c, String(m.r_negocio))).automatica,
  });
}
