/**
 * Verifica la firma de los avisos de Stripe (header `Stripe-Signature: t=<seg>,v1=<hex>[,v1=…]`).
 * Firma esperada = HMAC-SHA256(secreto_whsec, `${t}.${cuerpo_crudo}`). Tolerancia: 5 minutos (anti-repetición).
 * WebCrypto puro (corre igual en el Worker y en Node para las pruebas).
 */
export const TOLERANCIA_S = 300;

const codificador = new TextEncoder();

async function hmacHex(secreto: string, mensaje: string): Promise<string> {
  const llave = await crypto.subtle.importKey('raw', codificador.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const firma = await crypto.subtle.sign('HMAC', llave, codificador.encode(mensaje));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Comparación en tiempo constante (no revela cuántos caracteres coinciden). También la usan voz/ y conexiones/meta.ts. */
export function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/** true solo si alguna firma v1 coincide y el sello de tiempo está dentro de la tolerancia. */
export async function firmaValida(cuerpo: string, cabecera: string | undefined, secreto: string, ahoraS = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!cabecera || !secreto) return false;
  let t: number | null = null;
  const v1: string[] = [];
  for (const parte of cabecera.split(',')) {
    const i = parte.indexOf('=');
    if (i <= 0) continue;
    const k = parte.slice(0, i).trim();
    const v = parte.slice(i + 1).trim();
    if (k === 't') t = Number(v);
    else if (k === 'v1') v1.push(v);
  }
  if (t === null || !Number.isFinite(t) || v1.length === 0) return false;
  if (Math.abs(ahoraS - t) > TOLERANCIA_S) return false;
  const esperada = await hmacHex(secreto, `${t}.${cuerpo}`);
  return v1.some((f) => iguales(f, esperada));
}

/** Solo pruebas: arma una cabecera válida como la mandaría Stripe. */
export async function firmarComoStripe(cuerpo: string, secreto: string, t = Math.floor(Date.now() / 1000)): Promise<string> {
  return `t=${t},v1=${await hmacHex(secreto, `${t}.${cuerpo}`)}`;
}
