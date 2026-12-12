// Forma de las métricas del panel interno (T-060 R16–R18). Eddy pinta apps/interno con estas formas.
// Sin datos personales: solo negocios y números.
import { z } from 'zod';
import { IdEsquema as Uuid, SlugEsquema as Slug } from './entidades';
import { Centavos, Fecha, Moneda, TIPOS_AVISO } from './avisos';

/** Rango máximo en días (R19). */
export const RANGO_MAX_DIAS = 366;

export const RangoMetricas = z.object({ desde: Fecha.optional(), hasta: Fecha.optional() });
export type RangoMetricas = z.infer<typeof RangoMetricas>;

const Cuentas = {
  citas_creadas: z.number().int().nonnegative(),
  citas_canceladas: z.number().int().nonnegative(),
  huecos_llenados: z.number().int().nonnegative(),
  /** Dinero recuperado = suma del precio de las citas de huecos que volvieron a llenarse. */
  dinero_recuperado_centavos: Centavos,
};

export const VistaResumen = z.object({
  desde: Fecha,
  hasta: Fecha,
  /** Todos los negocios registrados hasta `hasta`. */
  negocios_total: z.number().int().nonnegative(),
  /** Altas dentro del rango. */
  negocios_nuevos: z.number().int().nonnegative(),
  ...Cuentas,
});
export type VistaResumen = z.infer<typeof VistaResumen>;

/** Una fila por día del rango (con ceros), lista para graficar. */
export const VistaPorDia = z.object({ dia: Fecha, negocios_nuevos: z.number().int().nonnegative(), ...Cuentas });
export type VistaPorDia = z.infer<typeof VistaPorDia>;

export const VistaPorNegocio = z.object({ negocio_id: Uuid, slug: Slug, nombre: z.string(), ...Cuentas });
export type VistaPorNegocio = z.infer<typeof VistaPorNegocio>;

export const VistaNegocio = z.object({
  negocio_id: Uuid,
  slug: Slug,
  nombre: z.string(),
  giro: z.string(),
  plan: z.string(),
  registrado_en: z.string(),
  pendiente_datos: z.boolean(),
});
export type VistaNegocio = z.infer<typeof VistaNegocio>;

/** Máximo de eventos sueltos por petición a GET /eventos. */
export const EVENTOS_MAX = 50;
export const EVENTOS_POR_DEFECTO = 20;
/** `?limite=` de GET /eventos: entero 1–50; sin él, 20. */
export const LimiteEventos = z.coerce.number().int().min(1).max(EVENTOS_MAX).optional();

/**
 * Un evento suelto, de lo más nuevo a lo más viejo (GET /eventos). Solo lo que ya guarda la base interna y sirve
 * para pintar: tipo, negocio (la EMPRESA cliente, R15), cuándo y el monto. Nada del cliente final, ni ids de cita,
 * hueco o servicio. `.strict()`: si la API mandara un campo de más, la pantalla lo rechaza.
 */
export const VistaEvento = z.strictObject({
  evento_id: Uuid,
  tipo: z.enum(TIPOS_AVISO),
  negocio_id: Uuid,
  negocio_slug: z.string(),
  negocio_nombre: z.string(),
  /** ISO 8601 en UTC. */
  ocurrio_en: z.string(),
  /** Día en la zona del negocio (viene en el aviso). */
  dia: Fecha,
  monto_centavos: Centavos.nullable(),
  moneda: Moneda.nullable(),
});
export type VistaEvento = z.infer<typeof VistaEvento>;

export const YoInterno = z.object({ rol: z.literal('interno') });
export type YoInterno = z.infer<typeof YoInterno>;

/** Rutas de api-interna (no se mezclan con RUTAS de clientes: son otra API). */
export const RUTAS_INTERNAS = [
  { metodo: 'GET', ruta: '/salud', sesion: false, que: 'La puerta y la base funcionan' },
  { metodo: 'POST', ruta: '/avisos', sesion: false, que: 'Recibe un aviso firmado de api-clientes (firma, no cookie)' },
  { metodo: 'POST', ruta: '/sesion/demo', sesion: false, que: 'Entrar como equipo interno (solo DEMO=1)' },
  { metodo: 'GET', ruta: '/yo', sesion: true, que: 'Quién soy (rol interno)', salida: YoInterno },
  { metodo: 'GET', ruta: '/metricas/resumen', sesion: true, que: 'Totales del rango (?desde=&hasta=)', salida: VistaResumen },
  { metodo: 'GET', ruta: '/metricas/por-dia', sesion: true, que: 'Serie diaria del rango', salida: z.array(VistaPorDia) },
  { metodo: 'GET', ruta: '/metricas/por-negocio', sesion: true, que: 'Tabla por negocio del rango', salida: z.array(VistaPorNegocio) },
  { metodo: 'GET', ruta: '/negocios', sesion: true, que: 'Negocios registrados', salida: z.array(VistaNegocio) },
  { metodo: 'GET', ruta: '/eventos', sesion: true, que: 'Eventos sueltos más recientes (?limite=1–50, 20 por defecto)', salida: z.array(VistaEvento) },
] as const;
