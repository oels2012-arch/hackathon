// T-108 · Registrar venta con monto (centavos enteros, MXN). UN lote: (1) registrar_venta_dueno (0502: valida, escribe
// la venta y, si va ligada a una cita, la pasa a atendida con bitácora), (2) la venta con sus nombres y (3) lo vendido hoy.
// Si la pantalla no manda `llave`, se genera aquí: así la consulta (2) encuentra la venta sin adivinar.
import { VentaRegistradaEsquema, type RegistrarVentaEntrada, type VentaRegistrada } from '@deskathon/shared';
import { FalloApi, porNegocio, validarSalida, type Fila } from '../../base';
import { ahoraDe, iso, negocioDe, num, type Ctx } from '../comun';
import { paramsRango, RANGO } from '../sql';
import { errorDeAccion } from './errores';

const VENTA = `
  SELECT v.id, v.monto_centavos, v.moneda, v.fecha, v.origen, v.cita_id,
         k.id AS k_id, k.nombre AS k_nombre, p.id AS p_id, p.nombre AS p_nombre, s.id AS s_id, s.nombre AS s_nombre
    FROM venta v
    LEFT JOIN cliente k  ON k.negocio_id = v.negocio_id AND k.id = v.cliente_id
    LEFT JOIN persona p  ON p.negocio_id = v.negocio_id AND p.id = v.persona_id
    LEFT JOIN servicio s ON s.negocio_id = v.negocio_id AND s.id = v.servicio_id
   WHERE v.negocio_id = $1::uuid AND v.llave = $2::uuid`;

/** Vendido hoy (día local del negocio): la misma fuente que /panel/inicio y /panel/ventas. */
export const VENDIDO_HOY = `
  WITH ${RANGO}
  SELECT coalesce(sum(v.monto_centavos), 0)::bigint AS vendido
    FROM rr JOIN venta v ON v.negocio_id = $1::uuid AND v.fecha >= rr.ini AND v.fecha < rr.fin`;

const ref = (id: unknown, nombre: unknown) => (id ? { id: String(id), nombre: String(nombre) } : null);

export async function registrarVenta(c: Ctx, e: RegistrarVentaEntrada): Promise<{ cuerpo: VentaRegistrada; nuevo: boolean }> {
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c);
  const llave = e.llave ?? crypto.randomUUID();
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [
      sql.query('SELECT * FROM registrar_venta_dueno($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::integer, $6::uuid, $7::timestamptz)', [
        e.cita_id ?? null, e.cliente_id ?? null, e.persona_id ?? null, e.servicio_id ?? null, e.monto_centavos, llave, ahora.toISOString(),
      ]),
      sql.query(VENTA, [negocio, llave]),
      sql.query(VENDIDO_HOY, paramsRango(negocio, ahora, { periodo: 'hoy' })),
    ]);
  } catch (err) {
    throw errorDeAccion(err);
  }
  const r = filas[0]?.[0];
  const v = filas[1]?.[0];
  if (!r || !v) throw new FalloApi('INTERNO', { causa: 'registrar_venta_dueno no devolvió la venta' });
  const nuevo = r.r_nuevo === true;
  return {
    nuevo,
    cuerpo: validarSalida(VentaRegistradaEsquema, {
      venta: {
        id: v.id, monto_centavos: num(v.monto_centavos), moneda: String(v.moneda), fecha: iso(v.fecha), origen: v.origen,
        cita_id: v.cita_id ?? null, cliente: ref(v.k_id, v.k_nombre), persona: ref(v.p_id, v.p_nombre), servicio: ref(v.s_id, v.s_nombre),
      },
      nuevo,
      vendido_hoy_centavos: num(filas[2]?.[0]?.vendido),
    }),
  };
}
