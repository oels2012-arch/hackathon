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
  /** T-034: dirección pública del panel (vuelta de Composio al conectar). Variable no secreta en wrangler.jsonc. */
  PANEL_URL?: string;
  /** T-034: llave de Composio (proyecto nuestro; cada negocio = un usuario). */
  COMPOSIO_API_KEY?: string;
  /** T-034: id de la configuración de autenticación de Composio para WhatsApp e Instagram. */
  COMPOSIO_AUTH_WHATSAPP?: string;
  COMPOSIO_AUTH_INSTAGRAM?: string;
  /** T-034: webhook de Meta (firma X-Hub-Signature-256 y token de verificación). */
  META_APP_SECRET?: string;
  META_VERIFY_TOKEN?: string;
  /** T-012: llaves de OpenRouter por producto (tope mensual en la propia llave). */
  OPENROUTER_LLAVE_ASISTENTE?: string;
  OPENROUTER_LLAVE_LECTOR?: string;
  /** T-012: llave que ElevenLabs manda a la pasarela (≥ 32 caracteres) y secreto para firmar el pase del negocio (≥ 32). */
  PASARELA_IA_SECRETO?: string;
  PASE_IA_SECRETO?: string;
  /** T-037 demo: tope en dólares de toda la demo pública (def. 20), desde cuándo cuenta (ISO o epoch) y costo de voz por minuto (def. 0.10). */
  DEMO_TOPE_USD?: string;
  DEMO_DESDE?: string;
  VOZ_USD_MINUTO?: string;
  /** Agente de voz de ElevenLabs del asistente Pro (no secreto) y llave para leer sus conversaciones (secreto). */
  ELEVENLABS_AGENTE?: string;
  ELEVENLABS_API_KEY?: string;
  /** Aviso firmado api-clientes → api-interna (≥ 32; el mismo valor en las dos cuentas). */
  AVISO_SECRETO?: string;
  /** Secreto compartido panel → API (≥ 32): solo el Worker del panel (/oir) puede llamar POST /voz/consumo. El mismo valor
   *  en deskathon-panel y deskathon-api-clientes. Sin él, /voz/consumo responde 404. */
  VOZ_INTERNA_SECRETO?: string;
  /** T-012: ms que se espera al modelo principal del asistente antes de pasar al respaldo (opcional; por defecto 2500). */
  IA_ESPERA_MS?: string;
}
