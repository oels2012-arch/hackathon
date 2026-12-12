// T-108 · Sillas del local (tabla lugar de 0001 + persona_id, x, y de 0502). Lo que pinta el mapa de T-031
// (apps/panel/src/escenas/Local.tsx): cada silla con su persona, posición y estado de AHORA:
//   ocupado = una cita (confirmada o atendida) en curso · reservado = la siguiente empieza en ≤ 45 min · libre.
// Las citas sin silla cuentan en la silla de su persona. Cada ruta es UN lote por porNegocio (RLS).
import {
  CitaEnLugarEsquema, LugarPanelEsquema, PanelLugaresEsquema,
  type CitaEnLugar, type CrearLugarEntrada, type EditarLugarEntrada, type LugarPanel, type PanelLugares,
} from '@deskathon/shared';
import { FalloApi, porNegocio, validarSalida, type Fila, type SqlTx } from '../../base';
import { ahoraDe, iso, negocioDe, type Ctx } from '../comun';
import { paramsRango, RANGO } from '../sql';
import { errorDeAccion } from './errores';

/** Minutos antes de una cita en que la silla se pinta "reservada" (amarillo en el mapa). */
export const MIN_RESERVADO = 45;

const DE_LA_SILLA = `c.negocio_id = l.negocio_id
       AND (c.lugar_id = l.id OR (c.lugar_id IS NULL AND l.persona_id IS NOT NULL AND c.persona_id = l.persona_id))`;

const LUGARES = `
  WITH ${RANGO}
  SELECT l.id, l.nombre, l.activo, l.x, l.y, p.id AS p_id, p.nombre AS p_nombre,
         (SELECT max(c.fin) FROM cita c
           WHERE ${DE_LA_SILLA} AND c.estado IN ('confirmada', 'atendida')
             AND c.inicio <= $2::timestamptz AND c.fin > $2::timestamptz) AS hasta,
         (SELECT min(c.inicio) FROM cita c
           WHERE ${DE_LA_SILLA} AND c.estado = 'confirmada'
             AND c.inicio > $2::timestamptz AND c.inicio < rr.fin) AS proxima
    FROM rr
    JOIN lugar l ON l.negocio_id = $1::uuid
    LEFT JOIN persona p ON p.negocio_id = l.negocio_id AND p.id = l.persona_id
   WHERE ($6::uuid IS NULL OR l.id = $6::uuid)
   ORDER BY l.activo DESC, l.nombre, l.id`;

const ERRORES_LUGAR = {
  '23505': ['CONFLICTO', 'Ya hay una silla con ese nombre.'],
  '23503': ['NO_ENCONTRADO', 'Esa persona no es de tu negocio.'],
} as const;

function leer(sql: SqlTx, c: Ctx, id: string | null) {
  return sql.query(LUGARES, [...paramsRango(negocioDe(c), ahoraDe(c), { periodo: 'hoy' }), id]);
}

function aLugar(f: Fila, ahora: Date): LugarPanel {
  const hasta = f.hasta ? new Date(f.hasta as string) : null;
  const proxima = f.proxima ? new Date(f.proxima as string) : null;
  const estado = hasta ? 'ocupado'
    : proxima && proxima.getTime() - ahora.getTime() <= MIN_RESERVADO * 60_000 ? 'reservado' : 'libre';
  return {
    id: String(f.id), nombre: String(f.nombre), activo: f.activo === true,
    persona: f.p_id ? { id: String(f.p_id), nombre: String(f.p_nombre) } : null,
    x: f.x == null ? null : Number(f.x), y: f.y == null ? null : Number(f.y),
    estado, hasta: hasta ? iso(hasta) : null, proxima: proxima ? iso(proxima) : null,
  };
}

export async function verLugares(c: Ctx): Promise<PanelLugares> {
  const [filas = []] = await porNegocio(c, (sql) => [leer(sql, c, null)]);
  const ahora = ahoraDe(c);
  return validarSalida(PanelLugaresEsquema, { lugares: filas.map((f) => aLugar(f, ahora)) });
}

export async function crearLugar(c: Ctx, e: CrearLugarEntrada): Promise<LugarPanel> {
  const id = crypto.randomUUID();
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [
      sql.query('INSERT INTO lugar (id, negocio_id, nombre, persona_id, x, y) VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5, $6)', [
        id, negocioDe(c), e.nombre, e.persona_id ?? null, e.x ?? null, e.y ?? null,
      ]),
      leer(sql, c, id),
    ]);
  } catch (err) {
    throw errorDeAccion(err, ERRORES_LUGAR);
  }
  const f = filas[1]?.[0];
  if (!f) throw new FalloApi('INTERNO', { causa: 'la silla nueva no se leyó' });
  return validarSalida(LugarPanelEsquema, aLugar(f, ahoraDe(c)));
}

export async function editarLugar(c: Ctx, id: string, e: EditarLugarEntrada): Promise<LugarPanel> {
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [
      sql.query(`
        UPDATE lugar SET nombre = coalesce($3, nombre),
                         persona_id = CASE WHEN $4::boolean THEN $5::uuid ELSE persona_id END,
                         x = coalesce($6, x), y = coalesce($7, y), activo = coalesce($8, activo)
         WHERE id = $1::uuid AND negocio_id = $2::uuid`,
        [id, negocioDe(c), e.nombre ?? null, e.persona_id !== undefined, e.persona_id ?? null, e.x ?? null, e.y ?? null, e.activo ?? null]),
      leer(sql, c, id),
    ]);
  } catch (err) {
    throw errorDeAccion(err, ERRORES_LUGAR);
  }
  const f = filas[1]?.[0];
  if (!f) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa silla no existe.' });
  return validarSalida(LugarPanelEsquema, aLugar(f, ahoraDe(c)));
}

/** Sienta una cita (no cancelada) en una silla activa, o la quita (null). La exclusión de 0502 evita dos citas encimadas. */
export async function asignarLugar(c: Ctx, citaId: string, lugarId: string | null): Promise<CitaEnLugar> {
  const negocio = negocioDe(c);
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [
      sql.query(`
        UPDATE cita c SET lugar_id = $3::uuid
         WHERE c.id = $1::uuid AND c.negocio_id = $2::uuid AND c.estado <> 'cancelada'
           AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM lugar l WHERE l.id = $3::uuid AND l.negocio_id = $2::uuid AND l.activo))
        RETURNING c.id`, [citaId, negocio, lugarId]),
      sql.query(`
        SELECT c.estado, c.lugar_id, l.nombre AS l_nombre,
               (SELECT x.activo FROM lugar x WHERE x.id = $3::uuid AND x.negocio_id = $2::uuid) AS pedido_activo
          FROM cita c LEFT JOIN lugar l ON l.negocio_id = c.negocio_id AND l.id = c.lugar_id
         WHERE c.id = $1::uuid AND c.negocio_id = $2::uuid`, [citaId, negocio, lugarId]),
    ]);
  } catch (err) {
    throw errorDeAccion(err, { '23P01': ['CONFLICTO', 'Esa silla ya está ocupada a esa hora.'] });
  }
  const f = filas[1]?.[0];
  if (!f) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa cita no existe.' });
  if (!filas[0]?.[0]) {
    if (f.estado === 'cancelada') throw new FalloApi('CONFLICTO', { mensaje: 'Esa cita está cancelada.' });
    throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa silla no existe o está apagada.' });
  }
  return validarSalida(CitaEnLugarEsquema, {
    id: citaId, lugar: f.lugar_id ? { id: String(f.lugar_id), nombre: String(f.l_nombre) } : null,
  });
}
