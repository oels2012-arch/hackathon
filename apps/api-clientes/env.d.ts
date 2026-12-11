/**
 * Variables y secretos de deskathon-api-clientes (nombres, nunca valores).
 * Secretos: `npx wrangler secret put <NOMBRE>` en la cuenta Deskathon clientes, o `.dev.vars` en local.
 */
interface Env {
  /** Cadena de Neon deskathon-clientes con el usuario app_clientes (rama dev en local). */
  DATABASE_URL: string;
  /** Llave para firmar la cookie de sesión (HMAC). */
  SESSION_SECRET: string;
  /** "1" enciende el modo demo (POST /sesion/demo). Cualquier otro valor = apagado. */
  DEMO?: string;
  /** Orígenes permitidos para CORS, separados por coma. */
  ORIGENES?: string;
}
