/**
 * Pase del negocio para la pasarela de voz (T-012, R21).
 *
 * El panel (con sesión) pide un pase corto y lo manda a ElevenLabs en `extra_body` al iniciar la conversación;
 * ElevenLabs lo reenvía en cada turno como `elevenlabs_extra_body.pase`. Con pase válido la pasarela anota ese
 * negocio en la bitácora y le aplica su tope diario; sin pase válido, negocio vacío y solo tope del mes.
 *
 * Forma: "<datos>.<firma>", ambos base64url. datos = JSON { n: negocio_id, v: vence (segundos epoch) }.
 * firma = HMAC-SHA256(datos, PASE_IA_SECRETO). Vence en 30 min. No lleva nada más (ni nombre ni teléfono).
 * Sin secreto configurado: no se firma ni se acepta ningún pase.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DURACION_PASE_S = 30 * 60;
/** Mínimo para el secreto del pase (mismo criterio que SESSION_SECRET). */
export const LARGO_MINIMO_SECRETO = 32;

const cod = new TextEncoder();

function aB64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]{1,512}$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
}

async function firmar(datos: string, secreto: string): Promise<Uint8Array> {
  const llave = await crypto.subtle.importKey('raw', cod.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', llave, cod.encode(datos)));
}

function iguales(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i]! ^ b[i]!;
  return dif === 0;
}

const secretoUtil = (s: string | undefined): s is string => typeof s === 'string' && s.length >= LARGO_MINIMO_SECRETO;

/** Firma un pase para el negocio. Lanza si el negocio o el secreto no sirven. */
export async function firmarPase(negocioId: string, secreto: string | undefined, ahoraMs = Date.now()): Promise<{ pase: string; vence: string }> {
  if (!UUID.test(negocioId)) throw new Error('pase: negocio inválido');
  if (!secretoUtil(secreto)) throw new Error('pase: falta PASE_IA_SECRETO');
  const v = Math.floor(ahoraMs / 1000) + DURACION_PASE_S;
  const datos = aB64url(cod.encode(JSON.stringify({ n: negocioId.toLowerCase(), v })));
  const firma = aB64url(await firmar(datos, secreto));
  return { pase: `${datos}.${firma}`, vence: new Date(v * 1000).toISOString() };
}

/** Devuelve el negocio del pase si la firma es buena y no ha vencido; si no, null. Nunca lanza. */
export async function verificarPase(pase: unknown, secreto: string | undefined, ahoraMs = Date.now()): Promise<string | null> {
  try {
    if (typeof pase !== 'string' || pase.length > 1_024 || !secretoUtil(secreto)) return null;
    const partes = pase.split('.');
    if (partes.length !== 2) return null;
    const [datos, firma] = partes as [string, string];
    const dada = deB64url(firma);
    const bytesDatos = deB64url(datos);
    if (!dada || !bytesDatos) return null;
    if (!iguales(dada, await firmar(datos, secreto))) return null;
    const o = JSON.parse(new TextDecoder().decode(bytesDatos)) as { n?: unknown; v?: unknown };
    if (typeof o.n !== 'string' || !UUID.test(o.n)) return null;
    if (typeof o.v !== 'number' || !Number.isFinite(o.v) || o.v * 1000 <= ahoraMs) return null;
    return o.n;
  } catch {
    return null;
  }
}
