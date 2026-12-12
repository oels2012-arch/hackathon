// Excel (XLSX) → CSV con SheetJS (0.20.3, tarball oficial de cdn.sheetjs.com), y CSV → texto (R18). SIN IA.
// Se importa al vuelo: la librería solo se carga cuando llega un Excel. Solo datos: sin fórmulas, HTML, estilos ni macros.
export const MAX_FILAS = 2000;

export interface Tabla {
  texto: string;
  filas: number;
  cortado: boolean;
}

export async function xlsxACsv(bytes: Uint8Array, maxFilas = MAX_FILAS): Promise<Tabla> {
  const XLSX = await import('xlsx');
  const libro = XLSX.read(bytes, {
    type: 'array', cellFormula: false, cellHTML: false, cellStyles: false, bookVBA: false, sheetRows: maxFilas + 1, WTF: false,
  });
  if (!libro.SheetNames.length) throw new Error('excel sin hojas');
  const lineas: string[] = [];
  let filas = 0;
  let cortado = false;
  for (const nombre of libro.SheetNames) {
    const hoja = libro.Sheets[nombre];
    if (!hoja) continue;
    lineas.push(`# Hoja: ${nombre}`);
    const csv = XLSX.utils.sheet_to_csv(hoja, { blankrows: false, strip: true });
    for (const l of csv.split('\n')) {
      if (!l.replace(/,/g, '').trim()) continue;
      if (filas >= maxFilas) { cortado = true; break; }
      lineas.push(l);
      filas++;
    }
    if (cortado) break;
  }
  return { texto: lineas.join('\n'), filas, cortado };
}

export function csvATexto(bytes: Uint8Array, maxFilas = MAX_FILAS): Tabla {
  const todas = new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  return { texto: todas.slice(0, maxFilas).join('\n'), filas: Math.min(todas.length, maxFilas), cortado: todas.length > maxFilas };
}
