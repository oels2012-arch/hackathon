// Lector, partes puras: tipo por bytes (R17), tabla → datos SIN IA, Excel con SheetJS (R18).
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { csvATexto, xlsxACsv } from '../../src/lector/excel';
import { celdas, centavosDe, minutosDe, tablaAExtraccion } from '../../src/lector/tabla';
import { aBase64, deBase64, detectarTipo, revisarArchivo, LIMITE_BYTES } from '../../src/lector/tipos';

const bytes = (...xs: (number | string)[]) =>
  new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...new TextEncoder().encode(x)] : [x])));

function xlsx(hojas: Record<string, unknown[][]>): Uint8Array {
  const libro = XLSX.utils.book_new();
  for (const [nombre, filas] of Object.entries(hojas)) XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), nombre);
  return new Uint8Array(XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

describe('tipo por contenido (R17)', () => {
  it('JPG, PNG, WEBP, PDF, XLSX y CSV por sus bytes', () => {
    expect(detectarTipo(bytes(0xff, 0xd8, 0xff, 0xe0))?.tipo).toBe('imagen');
    expect(detectarTipo(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.tipo).toBe('imagen');
    expect(detectarTipo(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))?.tipo).toBe('imagen');
    expect(detectarTipo(bytes('%PDF-1.7'))?.tipo).toBe('pdf');
    expect(detectarTipo(xlsx({ Hoja1: [['a']] }))?.tipo).toBe('excel');
    expect(detectarTipo(bytes('nombre,telefono\nAna,3312345678'))?.tipo).toBe('csv');
  });
  it('lo que dice el nombre no importa: un "foto.jpg" que es PDF es PDF; un zip que no es Excel se rechaza', () => {
    expect(detectarTipo(bytes('%PDF-1.4 ...'))?.tipo).toBe('pdf');
    expect(detectarTipo(bytes(0x50, 0x4b, 0x03, 0x04, 'word/document.xml'))).toBeNull();
    expect(detectarTipo(bytes(0x00, 0x01, 0x02, 0xfe))).toBeNull();
  });
  it('vacío, más de 10 MB o tipo raro → error claro', () => {
    expect(() => revisarArchivo(new Uint8Array())).toThrow(/vacío/);
    expect(() => revisarArchivo(new Uint8Array(LIMITE_BYTES + 1).fill(0x41))).toThrow(/10 MB/);
    expect(() => revisarArchivo(bytes(0x00, 0x01))).toThrow(/JPG, PNG, WEBP/);
  });
  it('base64 ida y vuelta; base64 roto → error', () => {
    const b = bytes(0xff, 0xd8, 0xff, 'hola');
    expect(deBase64(aBase64(b))).toEqual(b);
    expect(deBase64(`data:image/jpeg;base64,${aBase64(b)}`)).toEqual(b);
    expect(() => deBase64('***no***')).toThrow(/base64/);
  });
});

describe('tabla → datos, sin IA', () => {
  it('celdas con comillas, punto y coma o tabulador', () => {
    expect(celdas('"Pérez, Ana",33 1234 5678,ana@x.mx')).toEqual(['Pérez, Ana', '33 1234 5678', 'ana@x.mx']);
    expect(celdas('Corte;150')).toEqual(['Corte', '150']);
    expect(celdas('a\t"di ""hola"""')).toEqual(['a', 'di "hola"']);
  });
  it('dinero y minutos en formatos comunes', () => {
    expect(centavosDe('$150')).toBe(15000);
    expect(centavosDe('1,200.50')).toBe(120050);
    expect(centavosDe('220 MXN')).toBe(22000);
    expect(centavosDe('gratis')).toBeNull();
    expect(minutosDe('30')).toBe(30);
    expect(minutosDe('45 min')).toBe(45);
    expect(minutosDe('1 hora')).toBe(60);
    expect(minutosDe('1:30')).toBe(90);
    expect(minutosDe('un rato')).toBeNull();
  });
  it('clientes por encabezado (nombre, teléfono, correo); crudos: el alta normaliza y omite', () => {
    const r = tablaAExtraccion('Nombre,Teléfono,Correo\nAna,+52 33 1234 5678,ana@x.mx\n,3300000000,\nLuis,123,');
    expect(r.reconocida).toBe(true);
    expect(r.extraccion.clientes).toEqual([
      { nombre: 'Ana', telefono: '+52 33 1234 5678', email: 'ana@x.mx', confianza: 0.9 },
      { nombre: null, telefono: '3300000000', email: null, confianza: 0.9 },
      { nombre: 'Luis', telefono: '123', email: null, confianza: 0.9 },
    ]);
  });
  it('servicios por encabezado (servicio, precio, duración); filas sin precio se ignoran', () => {
    const r = tablaAExtraccion('Servicio,Precio,Duración\nCorte,$150,30 min\nBarba,100,\nTotal,,');
    expect(r.extraccion.servicios).toEqual([
      { nombre: 'Corte', precio_centavos: 15000, duracion_min: 30, confianza: 0.9 },
      { nombre: 'Barba', precio_centavos: 10000, confianza: 0.9 },
    ]);
  });
  it('columnas que no entiende → no reconocida', () => {
    expect(tablaAExtraccion('a,b\n1,2').reconocida).toBe(false);
  });
});

describe('Excel con SheetJS (R18)', () => {
  it('un XLSX de 3 hojas: cada hoja con su encabezado; la vacía no estorba', async () => {
    const t = await xlsxACsv(xlsx({
      Precios: [['Servicio', 'Precio', 'Minutos'], ['Corte', 150, 30], ['Barba', 100, 20]],
      Clientes: [['Nombre', 'Celular'], ['Ana', '3312345678'], ['Luis', '33-1111-2222']],
      Vacía: [],
    }));
    expect(t.cortado).toBe(false);
    const r = tablaAExtraccion(t.texto);
    expect(r.extraccion.servicios.map((s) => [s.nombre, s.precio_centavos, s.duracion_min])).toEqual([['Corte', 15000, 30], ['Barba', 10000, 20]]);
    expect(r.extraccion.clientes.map((c) => c.telefono)).toEqual(['3312345678', '33-1111-2222']);
  });
  it('más de 2,000 filas: corta y lo dice', async () => {
    const filas: unknown[][] = [['Nombre', 'Teléfono'], ...Array.from({ length: 2100 }, (_, i) => [`C${i}`, String(3300000000 + i)])];
    const t = await xlsxACsv(xlsx({ Clientes: filas }));
    expect(t.cortado).toBe(true);
    expect(t.filas).toBe(2000);
    const c = csvATexto(new TextEncoder().encode(filas.map((f) => f.join(',')).join('\n')));
    expect(c).toMatchObject({ filas: 2000, cortado: true });
  });
});
