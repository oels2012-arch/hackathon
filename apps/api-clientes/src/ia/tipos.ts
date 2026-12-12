/**
 * Secretos que usa la pasarela de voz (nombres, nunca valores). Viven solo como secretos del Worker
 * (`npx wrangler secret put <NOMBRE>` en deskathon-api-clientes, cuenta Deskathon Clientes) o en `.dev.vars`.
 * Van aquí y no en env.d.ts para no pisar el carril de base; cuando se junten, se pueden mover allá tal cual.
 * Ninguno sale al cliente ni al log.
 */
export interface EnvPasarela {
  /** Llave de OpenRouter `deskathon-asistente` (límite $10, monthly). */
  OPENROUTER_LLAVE_ASISTENTE?: string;
  /** Lo que ElevenLabs manda en `Authorization: Bearer` (secret `deskathon-pasarela` en ElevenLabs). */
  PASARELA_IA_SECRETO?: string;
  /** Firma de los pases del negocio (HMAC, ver pase.ts). Mínimo 32 caracteres. */
  PASE_IA_SECRETO?: string;
  /** Opcional (no es secreto): ms de espera al primer trozo del modelo principal antes del respaldo. Por defecto 2500. */
  IA_ESPERA_MS?: string;
}
