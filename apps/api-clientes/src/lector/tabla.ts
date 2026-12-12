// Tabla (CSV o Excel ya convertido) → datos para proponer, SIN IA (adr/0006). Pura.
// Reconoce columnas por su encabezado: nombre + teléfono (+ correo) = clientes; servicio + precio (+ duración) = servicios.
// Cada hoja ("# Hoja: …") se lee con su propio encabezado. Lo que no reconoce se ignora.
import type { ExtraccionIA } from '@deskathon/shared';
import { normalizarTexto } from '../alta/slug';

/** Confianza de lo que viene en columnas con encabezado: alta, pero igual se confirma. */
export const CONFIANZA_TABLA = 0.9;

/** Divide una línea CSV respetando comillas ("a, b",c → ['a, b', 'c']). */
export function celdas(linea: string): string[] {
  const out: string[] = [];
  let actual = '';
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i]!;
    if (comillas) {
      if (ch === '"' && linea[i + 1] === '"') { actual += '"'; i++; }
      else if (ch === '"') comillas = false;
      else actual += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { out.push(actual.trim()); actual = ''; }
    else actual += ch;
  }
  out.push(actual.trim());
  return out;
}

/** "$1,200.50" → 120050 centavos. null si no es dinero. */
export function centavosDe(v: string): number | null {
  const limpio = v.replace(/[$\s]|mxn|pesos?/gi, '');
  if (!/^\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  return Math.round(Number(limpio.replace(/,/g, '')) * 100);
}

/** "30", "30 min", "1 h", "1:30", "1.5 horas" → minutos. null si no se entiende. */
export function minutosDe(v: string): number | null {
  const t = normalizarTexto(v);
  let m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d+(?:\.\d+)?)\s*(h|hr|hrs|hora|horas)$/.exec(t);
  if (m) return Math.round(Number(m[1]) * 60);
  m = /^(\d+)\s*(m|min|mins|minutos?)?$/.exec(t);
  return m ? Number(m[1]) : null;
}

const columna = (enc: string[], ...claves: string[]) => enc.findIndex((c) => claves.some((k) => c.includes(k)));

function leerSeccion(lineas: string[], ex: ExtraccionIA): void {
  const [cabeza, ...filas] = lineas;
  if (!cabeza) return;
  const enc = celdas(cabeza).map(normalizarTexto);
  const iTel = columna(enc, 'telefono', 'tel', 'celular', 'whatsapp', 'movil');
  const iPrecio = columna(enc, 'precio', 'costo', 'importe', 'tarifa');
  if (iTel >= 0) {
    const iNom = columna(enc, 'nombre', 'cliente', 'paciente');
    const iCorreo = columna(enc, 'correo', 'email', 'mail');
    for (const l of filas) {
      const v = celdas(l);
      ex.clientes.push({
        nombre: iNom >= 0 ? v[iNom] || null : null,
        telefono: v[iTel] || null,
        email: iCorreo >= 0 ? v[iCorreo] || null : null,
        confianza: CONFIANZA_TABLA,
      });
    }
    return;
  }
  if (iPrecio >= 0) {
    const iServ = columna(enc, 'servicio', 'tratamiento', 'concepto', 'nombre', 'producto');
    const iDur = columna(enc, 'duracion', 'minutos', 'tiempo');
    if (iServ < 0) return;
    for (const l of filas) {
      const v = celdas(l);
      const nombre = (v[iServ] ?? '').trim();
      const precio = centavosDe(v[iPrecio] ?? '');
      if (!nombre || precio === null) continue;
      const dur = iDur >= 0 ? minutosDe(v[iDur] ?? '') : null;
      ex.servicios.push({ nombre: nombre.slice(0, 200), precio_centavos: precio, ...(dur ? { duracion_min: Math.min(600, Math.max(1, dur)) } : {}), confianza: CONFIANZA_TABLA });
    }
  }
}

export function tablaAExtraccion(texto: string): { extraccion: ExtraccionIA; reconocida: boolean } {
  const ex: ExtraccionIA = { personas: [], servicios: [], horarios: [], clientes: [] };
  const secciones: string[][] = [[]];
  for (const l of texto.split('\n')) {
    if (l.startsWith('# Hoja:')) secciones.push([]);
    else if (l.trim()) secciones.at(-1)!.push(l);
  }
  for (const s of secciones) leerSeccion(s, ex);
  return { extraccion: ex, reconocida: ex.clientes.length + ex.servicios.length > 0 };
}
