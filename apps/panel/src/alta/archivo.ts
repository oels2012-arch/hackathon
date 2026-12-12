/** Archivo → base64 para POST /alta/archivos (sin librerías). Antes de subir: tipo y tamaño (R10, R11). */
export const MAX_MB = 10;
export const MAX_BYTES = MAX_MB * 1024 * 1024;

const EXTENSIONES = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif', 'pdf', 'xlsx', 'xls', 'csv'];
/** Lo que acepta el selector de archivos. */
export const ACEPTA = 'image/*,.pdf,.xlsx,.xls,.csv';

export interface ArchivoParaRevisar { name: string; size: number; type: string }

/** null = se puede subir; texto = por qué no (una frase, sin jerga). */
export function revisarArchivo(f: ArchivoParaRevisar): string | null {
  const ext = f.name.toLowerCase().split('.').pop() ?? '';
  const tipoOk = f.type.startsWith('image/') || EXTENSIONES.includes(ext);
  if (!tipoOk) return 'Ese archivo no lo puedo leer. Sube una foto, PDF, Excel o CSV.';
  if (f.size > MAX_BYTES) return `Ese archivo pesa más de ${MAX_MB} MB. Sube uno más ligero o una foto.`;
  if (f.size === 0) return 'Ese archivo está vacío.';
  return null;
}

/** Bytes → base64 por pedazos (no revienta la pila con archivos grandes). */
export function bytesABase64(bytes: Uint8Array): string {
  let s = '';
  const PEDAZO = 0x8000;
  for (let i = 0; i < bytes.length; i += PEDAZO) s += String.fromCharCode(...bytes.subarray(i, i + PEDAZO));
  return btoa(s);
}

export async function aBase64(f: Blob): Promise<string> {
  return bytesABase64(new Uint8Array(await f.arrayBuffer()));
}
