/** Tipos comunes del Worker: bindings (secretos y variables) y variables por petición (c.var). */
import type { Context } from 'hono';
import type { Puertos } from './puertos';

export interface Bindings {
  /** Conexión a Neon deskathon-interno (usuario app_interno). Solo en el Worker; en pruebas se inyecta PGlite. */
  DATABASE_URL_INTERNA?: string;
  /** Secreto compartido con api-clientes para firmar avisos (mínimo 32). */
  AVISO_SECRETO: string;
  /** Distinto al SESSION_SECRET de clientes (mínimo 32). */
  SESSION_SECRET_INTERNO: string;
  /** '1' = modo demo encendido. Cualquier otro valor = apagado. */
  DEMO?: string;
  /** Orígenes permitidos para CORS, separados por coma. */
  ORIGENES?: string;
  /** 'local' permite localhost en CORS y cookies sin Secure. */
  ENTORNO?: string;
}
export interface Variables extends Puertos {
  /** Identificador de rastreo de la petición. */
  rastreo: string;
}
export interface Entorno {
  Bindings: Bindings;
  Variables: Variables;
}
export type Ctx = Context<Entorno>;
