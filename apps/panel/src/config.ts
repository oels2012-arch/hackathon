/**
 * Una sola puerta a api-clientes para todo el panel (plan, conexiones, alta, pase de voz).
 *   En la nube: `/api` del mismo dominio (el Worker del panel lo reenvía a api-clientes por service binding, T-016).
 *   En la Mac (`vite dev`): http://localhost:8787 (api-clientes con `wrangler dev`).
 *   VITE_API lo cambia si hace falta (ver .env.example).
 */
const env = (import.meta.env ?? {}) as Record<string, string | boolean | undefined>;
const dada = typeof env.VITE_API === 'string' && env.VITE_API ? env.VITE_API : undefined;

export const API: string = (dada ?? (env.DEV ? 'http://localhost:8787' : '/api')).replace(/\/+$/, '');

/**
 * ¿El panel habla con la API de verdad? En la nube siempre; en la Mac solo si pusiste VITE_API
 * (sin ella, `npm run dev` usa los datos de ejemplo y no necesita api-clientes prendida).
 */
export const HAY_API: boolean = Boolean(dada) || Boolean(env.PROD);

/** Llave PUBLICABLE de Stripe (pk_test_…). No es secreta, pero vive en .env, no en el código. */
export const LLAVE_STRIPE = typeof env.VITE_STRIPE_PK === 'string' && env.VITE_STRIPE_PK ? env.VITE_STRIPE_PK : undefined;
