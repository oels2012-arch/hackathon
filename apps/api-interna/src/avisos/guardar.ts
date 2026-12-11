// R8, R11–R13: guarda el evento y aplica su efecto, todo en UNA transacción.
// INSERT ... ON CONFLICT (evento_id) DO NOTHING: si no devuelve fila, el aviso ya estaba y NO se suma a metrica_dia.
import type { AvisoEvento } from '@deskathon/shared';
import type { BaseDatos } from '../base/puertos';
import { FalloApi } from '../base/errores';

/** @returns true si el evento era nuevo; false si ya se había recibido. */
export async function guardarAviso(bd: BaseDatos, a: AvisoEvento, recibido: Date, rastreo: string): Promise<boolean> {
  try {
    return await bd.transaccion(async (tx) => {
      const citaId = 'cita_id' in a ? a.cita_id : null;
      const huecoId = 'hueco_id' in a ? a.hueco_id : null;
      const servicioId = 'servicio_id' in a ? (a.servicio_id ?? null) : null;
      const monto = 'monto_centavos' in a ? a.monto_centavos : null;
      const moneda = 'moneda' in a ? a.moneda : null;

      // La llave foránea es diferida: el evento puede entrar antes que su negocio dentro de la misma transacción.
      const nuevo = await tx.consulta(
        `INSERT INTO evento (evento_id, tipo, negocio_id, ocurrio_en, dia, recibido_en, cita_id, hueco_id, servicio_id, monto_centavos, moneda, rastreo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (evento_id) DO NOTHING RETURNING evento_id`,
        [a.evento_id, a.tipo, a.negocio_id, a.ocurrio_en, a.dia, recibido.toISOString(), citaId, huecoId, servicioId, monto, moneda, rastreo],
      );
      if (nuevo.length === 0) return false;

      if (a.tipo === 'negocio_registrado') {
        // R11: crea o completa el negocio (si estaba "pendiente de datos", deja de estarlo).
        await tx.consulta(
          `INSERT INTO negocio_registrado (negocio_id, slug, nombre, giro, registrado_en, dia_alta, pendiente_datos)
           VALUES ($1,$2,$3,$4,$5,$6,false)
           ON CONFLICT (negocio_id) DO UPDATE SET slug = EXCLUDED.slug, nombre = EXCLUDED.nombre, giro = EXCLUDED.giro,
             registrado_en = EXCLUDED.registrado_en, dia_alta = EXCLUDED.dia_alta, pendiente_datos = false`,
          [a.negocio_id, a.negocio.slug, a.negocio.nombre, a.negocio.giro, a.ocurrio_en, a.dia],
        );
        return true;
      }

      // R12: aviso de un negocio que aún no se registró: se crea "pendiente de datos" en vez de perderlo.
      await tx.consulta(
        `INSERT INTO negocio_registrado (negocio_id, slug, nombre, giro, registrado_en, dia_alta, pendiente_datos)
         VALUES ($1::uuid, 'pendiente-' || $1::uuid::text, 'Negocio pendiente de datos', 'pendiente', $2, $3, true)
         ON CONFLICT (negocio_id) DO NOTHING`,
        [a.negocio_id, a.ocurrio_en, a.dia],
      );
      const creada = a.tipo === 'cita_creada' ? 1 : 0;
      const cancelada = a.tipo === 'cita_cancelada' ? 1 : 0;
      const llenado = a.tipo === 'hueco_llenado' ? 1 : 0;
      const dinero = a.tipo === 'hueco_llenado' ? a.monto_centavos : 0; // R13: recuperado = solo hueco_llenado
      await tx.consulta(
        `INSERT INTO metrica_dia (dia, negocio_id, citas_creadas, citas_canceladas, huecos_llenados, dinero_recuperado_centavos)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (dia, negocio_id) DO UPDATE SET
           citas_creadas = metrica_dia.citas_creadas + EXCLUDED.citas_creadas,
           citas_canceladas = metrica_dia.citas_canceladas + EXCLUDED.citas_canceladas,
           huecos_llenados = metrica_dia.huecos_llenados + EXCLUDED.huecos_llenados,
           dinero_recuperado_centavos = metrica_dia.dinero_recuperado_centavos + EXCLUDED.dinero_recuperado_centavos`,
        [a.dia, a.negocio_id, creada, cancelada, llenado, dinero],
      );
      return true;
    });
  } catch (e) {
    // Dos negocios no pueden compartir slug (índice único): choque claro, no error interno.
    if (e instanceof Error && /negocio_registrado_slug_key|duplicate key/i.test(e.message) && a.tipo === 'negocio_registrado') {
      throw new FalloApi('CONFLICTO', { mensaje: 'Ese slug ya pertenece a otro negocio.' });
    }
    throw e;
  }
}
