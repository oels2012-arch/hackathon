// Tipo de archivo por CONTENIDO (bytes iniciales), no por nombre ni por lo que diga el navegador (R17). Pura.
import { FalloApi } from '../base';

export type TipoArchivo = 'imagen' | 'pdf' | 'excel' | 'csv';
export const LIMITE_BYTES = 10 * 1024 * 1024;
/** S43: una lista de precios cabe en pocas páginas; más es costo de IA sin valor (y superficie para instrucciones escondidas). */
export const MAX_PAGINAS_PDF = 10;

const empieza = (b: Uint8Array, firma: number[], desde = 0) => firma.every((x, i) => b[desde + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

function contiene(b: Uint8Array, aguja: number[]): boolean {
  fuera: for (let i = 0; i + aguja.length <= b.length; i++) {
    for (let j = 0; j < aguja.length; j++) if (b[i + j] !== aguja[j]) continue fuera;
    return true;
  }
  return false;
}

function esTextoUtf8(b: Uint8Array): boolean {
  if (b.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(b);
    return true;
  } catch {
    return false;
  }
}

export function detectarTipo(b: Uint8Array): { tipo: TipoArchivo; mime: string } | null {
  if (b.length === 0) return null;
  if (empieza(b, [0xff, 0xd8, 0xff])) return { tipo: 'imagen', mime: 'image/jpeg' };
  if (empieza(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { tipo: 'imagen', mime: 'image/png' };
  if (empieza(b, ascii('RIFF')) && empieza(b, ascii('WEBP'), 8)) return { tipo: 'imagen', mime: 'image/webp' };
  if (empieza(b, ascii('%PDF-'))) return { tipo: 'pdf', mime: 'application/pdf' };
  // XLSX = zip con xl/ adentro (un .docx también es zip, pero trae word/)
  if (empieza(b, [0x50, 0x4b, 0x03, 0x04])) {
    if (!contiene(b, ascii('xl/'))) return null; // otro zip (Word, etc.): nunca se lee como texto
    return { tipo: 'excel', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }
  if (esTextoUtf8(b)) return { tipo: 'csv', mime: 'text/csv' };
  return null;
}

/**
 * Páginas de un PDF contando los objetos `/Type /Page` (no `/Pages`). Si las páginas vienen comprimidas en
 * object streams no se ven y sale 0: en ese caso manda el tope de bytes.
 */
export function paginasPdf(b: Uint8Array): number {
  const texto = new TextDecoder('latin1').decode(b);
  return texto.match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0;
}

const invalido = (mensaje: string) => new FalloApi('DATOS_INVALIDOS', { mensaje, campos: [{ campo: 'contenido_base64', mensaje }] });

/** Revisa tamaño y tipo (R17). Lanza DATOS_INVALIDOS con mensaje simple; no guarda nada. */
export function revisarArchivo(bytes: Uint8Array): { tipo: TipoArchivo; mime: string } {
  if (bytes.length === 0) throw invalido('El archivo está vacío.');
  if (bytes.length > LIMITE_BYTES) throw invalido('El archivo pesa más de 10 MB.');
  const t = detectarTipo(bytes);
  if (!t) throw invalido('Solo puedo leer foto (JPG, PNG, WEBP), PDF, Excel (XLSX) o CSV.');
  if (t.tipo === 'pdf' && paginasPdf(bytes) > MAX_PAGINAS_PDF) {
    throw invalido(`El PDF tiene más de ${MAX_PAGINAS_PDF} páginas. Sube solo la lista de precios.`);
  }
  return t;
}

/** Base64 → bytes. Base64 roto → DATOS_INVALIDOS. */
export function deBase64(b64: string): Uint8Array {
  const limpio = b64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  try {
    const bin = atob(limpio);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    throw invalido('El archivo no llegó bien (base64 inválido).');
  }
}

export function aBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
