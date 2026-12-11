// Firma de avisos: HMAC-SHA256 en hex sobre `marca + "." + cuerpo` (T-060 R5). Web Crypto: sirve en Workers y Node.
import { VENTANA_MS } from './avisos';

const enc = new TextEncoder();

async function llave(secreto: string, usos: ('sign' | 'verify')[]): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, usos);
}

function aHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function deHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function firmar(secreto: string, marca: string, cuerpo: string): Promise<string> {
  return aHex(await crypto.subtle.sign('HMAC', await llave(secreto, ['sign']), enc.encode(`${marca}.${cuerpo}`)));
}

/** Verifica con `crypto.subtle.verify` (comparación en tiempo constante). Entrada malformada = false, nunca lanza. */
export async function verificar(secreto: string, marca: string, cuerpo: string, firma: string): Promise<boolean> {
  const bytes = deHex(firma);
  if (!bytes) return false;
  return crypto.subtle.verify('HMAC', await llave(secreto, ['verify']), bytes, enc.encode(`${marca}.${cuerpo}`));
}

/** La marca son milisegundos Unix enteros; vale si está a ±5 min de `ahora` (viejo o del futuro). */
export function marcaVigente(marca: string, ahora: Date): boolean {
  if (!/^\d{1,16}$/.test(marca)) return false;
  return Math.abs(ahora.getTime() - Number(marca)) <= VENTANA_MS;
}
