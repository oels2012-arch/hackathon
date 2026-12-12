// Lector por la API (POST /alta/archivos) con PGlite + IA simulada (foto de El Güero). Sin red.
// Obligatorias: solo propone (R20) y límites de archivo (R17). Más: falla → sigue con preguntas (R21), choque con lo
// confirmado (R22), Excel/CSV SIN IA, teléfonos normalizados y filas omitidas sin datos en los registros (R30–R32).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { ArchivoSubidoEsquema } from '@deskathon/shared';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { MENSAJE_SIN_IA } from '../../src/lector';
import { MARCA_FALLA } from '../../src/lector/simulado';
import { LIMITE_BYTES } from '../../src/lector/tipos';
import { crearMundo, Dueno, error, fotoJpg, type Mundo } from '../alta/mundo';

let b: BaseLocal;
let m: Mundo;
const logs: string[] = [];

beforeAll(async () => {
  for (const f of ['log', 'warn', 'error'] as const) vi.spyOn(console, f).mockImplementation((l: unknown) => { logs.push(String(l)); });
  b = await crearBaseLocal();
  m = await crearMundo({ b });
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

const subido = async (r: Response, estado = 201) => {
  const j = await r.json();
  expect(r.status, JSON.stringify(j)).toBe(estado);
  return ArchivoSubidoEsquema.parse(j);
};
const cuenta = async (tabla: string, negocio: string) =>
  (await b.pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${tabla} WHERE negocio_id = $1`, [negocio])).rows[0]!.n;

describe('foto de la lista de precios (IA por el puerto)', () => {
  let d: Dueno;
  let negocio: string;
  beforeAll(async () => {
    d = new Dueno(m);
    negocio = (await d.empezar('El Güero Barbería', 'barberia')).negocio.id;
  });
  it('propone Corte $150, Barba $100, Corte + barba $220 (confianza baja) y NO toca las tablas finales (R20)', async () => {
    const r = await subido(await d.subir('lista.jpg', fotoJpg()));
    expect(r.archivo).toMatchObject({ nombre: 'lista.jpg', tipo: 'imagen', estado: 'leido', mensaje: null });
    expect(r.nuevas).toHaveLength(3);
    const servicios = r.avance.datos.filter((x) => x.tipo === 'servicio');
    expect(servicios.map((s) => [s.datos.nombre, s.datos.precio_centavos, s.estado, s.origen, s.confianza, s.archivo_id])).toEqual([
      ['Corte', 15000, 'propuesto', 'lector', 0.97, r.archivo.id],
      ['Barba', 10000, 'propuesto', 'lector', 0.95, r.archivo.id],
      ['Corte + barba', 22000, 'propuesto', 'lector', 0.82, r.archivo.id],
    ]);
    for (const t of ['servicio', 'persona', 'horario', 'cliente', 'persona_servicio']) expect(await cuenta(t, negocio)).toBe(0);
    // Guardado en el puerto Archivos, ligado a su negocio y su alta (R16).
    expect([...m.p.archivos.guardados.keys()]).toContain(`${negocio}/${r.avance.alta_id}/${r.archivo.id}`);
    // A la IA le llega el archivo y el vocabulario del negocio.
    expect(m.p.ia.llamadas.at(-1)?.peticion).toMatchObject({ tipo: 'imagen', vocabulario: { personas: 'barberos' } });
  });
  it('la misma foto otra vez no duplica lo que ya está por confirmar', async () => {
    const r = await subido(await d.subir('otra.jpg', fotoJpg()));
    expect(r.nuevas).toEqual([]);
    expect(r.avance.datos.filter((x) => x.tipo === 'servicio')).toHaveLength(3);
  });
  it('choque con lo confirmado (R22): otro precio se propone como cambio, no sobrescribe', async () => {
    await d.guardar('servicio', { nombre: 'Corte', precio_centavos: 12000, duracion_min: 30 });
    const r = await subido(await d.subir('nueva.jpg', fotoJpg('nueva')));
    const corte = r.avance.datos.filter((x) => x.tipo === 'servicio' && x.datos.nombre === 'Corte');
    const confirmado = corte.find((x) => x.estado === 'confirmado')!;
    expect(confirmado.datos.precio_centavos).toBe(12000);
    expect(corte.find((x) => x.estado === 'propuesto')).toMatchObject({ reemplaza_id: confirmado.id, datos: { precio_centavos: 15000 } });
  });
  it('si la IA falla: archivo "no se pudo leer" (200) y el alta sigue (R21)', async () => {
    const r = await subido(await d.subir('borrosa.jpg', fotoJpg(MARCA_FALLA)), 200);
    expect(r.archivo).toMatchObject({ estado: 'fallo', mensaje: MENSAJE_SIN_IA });
    expect(r.nuevas).toEqual([]);
    expect((await d.get('/alta/siguiente')).status).toBe(200);
  });
});

describe('Excel y CSV, SIN IA', () => {
  it('CSV de clientes: teléfonos a 10 dígitos, filas inválidas omitidas con motivo y sin datos en los registros (R30–R32)', async () => {
    const d = new Dueno(m);
    const a = await d.empezar('Clientes CSV');
    const llamadas = m.p.ia.llamadas.length;
    const csv = [
      'Nombre,Teléfono,Correo',
      'Ana Secreta,+52 1 33 1234 5678,ana@x.mx',
      'Beto Secreto,33-9999-0000,no-es-correo',
      ',3300000001,',
      'Sin Tel,12345,',
      'Ana Repetida,3312345678,',
    ].join('\n');
    const r = await subido(await d.subir('clientes.csv', csv));
    expect(m.p.ia.llamadas.length).toBe(llamadas); // sin IA
    expect(r.archivo).toMatchObject({ tipo: 'csv', estado: 'leido', filas_omitidas: 3 });
    expect(r.archivo.mensaje).toBe('No entraron 3 filas: 1 sin nombre, 1 sin teléfono válido, 1 repetidas');
    const clientes = r.avance.datos.filter((x) => x.tipo === 'cliente');
    expect(clientes.map((x) => [x.estado, x.datos])).toEqual([
      ['propuesto', { nombre: 'Ana Secreta', telefono: '3312345678', email: 'ana@x.mx' }],
      ['propuesto', { nombre: 'Beto Secreto', telefono: '3399990000', email: null }],
    ]);
    expect(await cuenta('cliente', a.negocio.id)).toBe(0);
    const todo = logs.join('\n');
    expect(todo).not.toMatch(/Secret|3312345678|3399990000|ana@x/);
    expect(todo).toContain('lector_leido');
  });
  it('Excel con precios y duración → servicios propuestos', async () => {
    const d = new Dueno(m);
    await d.empezar('Excel Spa', 'spa');
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([['Tratamiento', 'Precio', 'Duración'], ['Facial', '$700', '60 min'], ['Masaje', 800, 90]]), 'Precios');
    const r = await subido(await d.subir('precios.xlsx', new Uint8Array(XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)));
    expect(r.archivo.tipo).toBe('excel');
    expect(r.avance.datos.filter((x) => x.tipo === 'servicio').map((x) => x.datos)).toEqual([
      { nombre: 'Facial', precio_centavos: 70000, duracion_min: 60 },
      { nombre: 'Masaje', precio_centavos: 80000, duracion_min: 90 },
    ]);
  });
  it('CSV sin columnas conocidas → "no se pudo leer" con motivo claro', async () => {
    const d = new Dueno(m);
    await d.empezar('Raro');
    const r = await subido(await d.subir('raro.csv', 'a,b\n1,2'), 200);
    expect(r.archivo.estado).toBe('fallo');
    expect(r.archivo.mensaje).toMatch(/columnas/);
  });
});

describe('límites (R17)', () => {
  let d: Dueno;
  beforeAll(async () => {
    d = new Dueno(m);
    await d.empezar('Límites');
  });
  it('vacío, tipo no permitido (por bytes, no por nombre), base64 roto o más de 10 MB → 400 sin guardar nada', async () => {
    const antes = m.p.archivos.guardados.size;
    await error(await d.post('/alta/archivos', { nombre: 'x.jpg', contenido_base64: '' }), 400, 'DATOS_INVALIDOS');
    expect((await error(await d.subir('foto.jpg', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x77])), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/JPG/);
    await error(await d.post('/alta/archivos', { nombre: 'x.jpg', contenido_base64: '***' }), 400, 'DATOS_INVALIDOS');
    const grande = new Uint8Array(LIMITE_BYTES + 1).fill(0x41);
    expect((await error(await d.subir('grande.csv', grande), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/10 MB/);
    expect(m.p.archivos.guardados.size).toBe(antes);
    expect((await d.avance()).archivos).toEqual([]);
  });
  it('máximo 10 archivos por alta', async () => {
    for (let i = 0; i < 10; i++) await subido(await d.subir(`c${i}.csv`, 'a,b\n1,2'), 200);
    const e = await error(await d.subir('once.csv', 'a,b\n1,2'), 400, 'DATOS_INVALIDOS');
    expect(e.mensaje).toMatch(/10 archivos/);
    expect((await d.avance()).archivos).toHaveLength(10);
  });
  it('sin sesión → 401', async () => {
    await error(await m.pedir('/alta/archivos', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' }, body: '{}' }), 401, 'NO_AUTORIZADO');
  });
});
