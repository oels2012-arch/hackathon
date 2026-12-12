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
  /** T-032: llave secreta de Stripe EN MODO PRUEBA (sk_test_…). Una llave real no cobra. */
  STRIPE_SECRET_KEY?: string;
  /** T-032: secreto de firma del webhook de Stripe (whsec_…). */
  STRIPE_WEBHOOK_SECRET?: string;
  /** Cadena de Neon deskathon-clientes con el rol app_stripe: SOLO puede activar/bajar/reiniciar planes (webhook). */
  DATABASE_URL_STRIPE?: string;
}
