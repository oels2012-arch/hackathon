/**
 * Formas de T-034 (conexiones). Viven aquí mientras no se suban a apps/shared (eso pide el sí de Eddy y Diego).
 * El panel tiene su copia en apps/panel/src/conexiones/tipos.ts; si cambias una, cambia la otra.
 */
import { z } from 'zod';

export const APPS = ['whatsapp', 'instagram'] as const;
export const AppEsquema = z.enum(APPS);
export type App = z.infer<typeof AppEsquema>;

/** sin_conectar = nunca lo intentó · conectando = abrió la liga y no ha vuelto · conectado · error. */
export const EstadoConexionEsquema = z.enum(['sin_conectar', 'conectando', 'conectado', 'error']);
export type EstadoConexion = z.infer<typeof EstadoConexionEsquema>;

export const ConexionEsquema = z.object({
  app: AppEsquema,
  estado: EstadoConexionEsquema,
  /** Desde cuándo está en este estado (ISO). null si nunca se intentó. */
  desde: z.string().nullable(),
  /** false = falta la llave o el auth config de esa app en el Worker: el panel dice "aún no está lista". */
  disponible: z.boolean(),
});
export type Conexion = z.infer<typeof ConexionEsquema>;

export const ConexionesEsquema = z.object({ conexiones: z.array(ConexionEsquema) });

export const LigaConexionEsquema = z.object({
  app: AppEsquema,
  liga: z.string().url().startsWith('https://'),
  vence: z.string().nullable(),
});
