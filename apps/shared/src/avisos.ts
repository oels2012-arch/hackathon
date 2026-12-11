// Contrato del aviso api-clientes → api-interna (T-060 R1, R2, R14). Lo usan los dos lados.
// Sin datos personales de clientes finales: solo ids, conteos, día, monto y moneda. `.strict()` rechaza todo lo demás.
import { z } from 'zod';
import { IdEsquema as Uuid, MonedaEsquema, SlugEsquema as Slug } from './entidades';

/** Ventana de la marca de tiempo: ±5 minutos (R7). */
export const VENTANA_MS = 5 * 60 * 1000;
export const CABECERA_FIRMA = 'x-firma';
export const CABECERA_MARCA = 'x-marca';
export const CABECERA_EVENTO = 'x-evento-id';

export const TIPOS_AVISO = ['negocio_registrado', 'cita_creada', 'cita_cancelada', 'hueco_llenado'] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

const Texto = z.string().trim().min(1).max(200);
export const Fecha = z.iso.date();
export const Moneda = MonedaEsquema;
export const Centavos = z.number().int().nonnegative();

const comun = {
  evento_id: Uuid,
  /** ISO 8601 con zona. */
  ocurrio_en: z.iso.datetime({ offset: true }),
  /** Día calculado por api-clientes con la zona horaria del negocio (no se mezclan husos en interno). */
  dia: Fecha,
  negocio_id: Uuid,
};

export const AvisoEvento = z.discriminatedUnion('tipo', [
  z.strictObject({
    ...comun,
    tipo: z.literal('negocio_registrado'),
    negocio: z.strictObject({ slug: Slug, nombre: Texto, giro: Texto }),
  }),
  z.strictObject({
    ...comun,
    tipo: z.literal('cita_creada'),
    cita_id: Uuid,
    servicio_id: Uuid,
    monto_centavos: Centavos,
    moneda: Moneda,
  }),
  z.strictObject({
    ...comun,
    tipo: z.literal('cita_cancelada'),
    cita_id: Uuid,
    servicio_id: Uuid.optional(),
  }),
  z.strictObject({
    ...comun,
    tipo: z.literal('hueco_llenado'),
    hueco_id: Uuid,
    cita_id: Uuid,
    servicio_id: Uuid,
    monto_centavos: Centavos,
    moneda: Moneda,
  }),
]);
export type AvisoEvento = z.infer<typeof AvisoEvento>;
