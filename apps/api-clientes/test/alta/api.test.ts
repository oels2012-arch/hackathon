// T-021 · rutas /alta* con app.request() + PGlite (RLS real) + puertos simulados. Sin red.
// Obligatorias: slug (R2), transiciones (R8), 409 (R9), alta completa sin IA (R12), publicar todo o nada (R25) y una vez
// (R27), aislamiento A/B (R29). Más: herramientas del asistente (siguiente_pregunta, guardar_dato, aplicar_plantilla,
// pedir_archivo), candado CSRF y aviso interno caído (R26).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AvanceAltaEsquema, PedirArchivoEsquema, PlantillaAplicadaEsquema, PublicadoAltaEsquema, RevisionAltaEsquema,
  SiguienteAltaEsquema, type AvanceAlta,
} from '@deskathon/shared';
import { abrirSesion } from '../../src/base';
import { AvisoInternoEnMemoria, crearBaseLocal, IASimulada, type BaseLocal } from '../../src/base/simulados';
import { GUERO } from '../apoyo';
import { crearMundo, Dueno, error, post, type Mundo } from './mundo';

let b: BaseLocal;
let m: Mundo;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  b = await crearBaseLocal();
  m = await crearMundo({ b });
  m.app.post('/prueba/sesion/:id', async (c) => { await abrirSesion(c, c.req.param('id')); return c.json({ ok: true }); });
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

const siguiente = async (d: Dueno) => SiguienteAltaEsquema.parse(await (await d.get('/alta/siguiente')).json());

/** Llena un alta hasta revisión SOLO con formularios (sin IA): 2 personas, 1 servicio para todos, horario de todos. */
async function hastaRevision(d: Dueno): Promise<AvanceAlta> {
  await d.ok('/alta/avanzar');
  await d.guardar('persona', { nombre: 'Ana' });
  await d.guardar('persona', { nombre: 'Luis' });
  await d.ok('/alta/avanzar');
  await d.guardar('servicio', { nombre: 'Consulta', precio_centavos: 50000, duracion_min: 30, personas: ['Todos'] });
  await d.ok('/alta/avanzar');
  await d.guardar('horario', { persona: null, dias: [1, 2, 3, 4, 5], abre: '9:00', cierra: '17:00' });
  await d.ok('/alta/avanzar');
  await d.ok('/alta/saltar');
  const a = await d.avance();
  const voc = a.datos.find((x) => x.tipo === 'vocabulario' && x.estado === 'propuesto');
  return voc ? d.ok('/alta/propuestas', { confirmar: [voc.id] }) : a;
}

describe('empezar (R1, R2, R3)', () => {
  it('crea negocio sin publicar + alta + sesión; slug con sufijo si ya existe', async () => {
    const d = new Dueno(m);
    const a = await d.empezar('El Güero Barbería', 'barberia');
    expect(a.negocio.slug).toBe('el-guero-barberia-2'); // la semilla ya ocupa el-guero-barberia
    expect(a.paso).toBe('negocio');
    expect(a.liga).toBe('/negocios/el-guero-barberia-2');
    expect(a.vocabulario.personas).toBe('barberos');
    expect(a.datos.find((x) => x.tipo === 'negocio')).toMatchObject({ estado: 'confirmado', datos: { nombre: 'El Güero Barbería', giro: 'Barbería' } });
    expect(a.faltantes).toEqual([]); // nombre y giro ya están
  });
  it('slug limpio: acentos, ñ, signos y emojis; dos iguales a la vez nunca chocan', async () => {
    const [x, y] = await Promise.all([new Dueno(m).empezar('¡Ñandú & Café! ☕'), new Dueno(m).empezar('¡Ñandú & Café! ☕')]);
    expect([x.negocio.slug, y.negocio.slug].sort()).toEqual(['nandu-cafe', 'nandu-cafe-2']);
  });
  it('sin publicar no existe para el público ni para reservar', async () => {
    const d = new Dueno(m);
    const a = await d.empezar('Oculto');
    await error(await m.pedir(`/negocios/${a.negocio.slug}`), 404, 'NO_ENCONTRADO');
    await error(await m.pedir(`/negocios/${a.negocio.slug}/disponibilidad?servicio=${a.alta_id}&fecha=2030-01-07`), 404, 'NO_ENCONTRADO');
  });
  it('nombre vacío → 400; sin sesión las demás rutas → 401; sin Origin → 403', async () => {
    await error(await m.pedir('/alta', post({ nombre: '  ' })), 400, 'DATOS_INVALIDOS');
    await error(await m.pedir('/alta'), 401, 'NO_AUTORIZADO');
    await error(await m.pedir('/alta/siguiente'), 401, 'NO_AUTORIZADO');
    await error(await m.pedir('/alta', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"nombre":"X"}' }), 403, 'PROHIBIDO');
  });
});

describe('pasos (R6–R8)', () => {
  let d: Dueno;
  beforeAll(async () => {
    d = new Dueno(m);
    await d.empezar('Pasos', 'consultorio');
  });
  it('transiciones inválidas: saltar o publicar desde negocio, volver hacia adelante → 400 claro', async () => {
    expect((await error(await d.post('/alta/saltar'), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/saltar.*negocio/);
    await error(await d.post('/alta/publicar'), 400, 'DATOS_INVALIDOS');
    await error(await d.post('/alta/volver', { paso: 'servicios' }), 400, 'DATOS_INVALIDOS');
    await error(await d.post('/alta/volver', { paso: 'inventado' }), 400, 'DATOS_INVALIDOS');
  });
  it('avanzar con algo pendiente → 400 con qué falta; completo → pasa', async () => {
    const a = await d.ok('/alta/avanzar');
    expect(a.paso).toBe('equipo');
    const e = await error(await d.post('/alta/avanzar'), 400, 'DATOS_INVALIDOS');
    expect(e.campos).toEqual([{ campo: 'equipo.personas', mensaje: 'Falta este dato.' }]);
    await d.guardar('persona', { nombre: 'Dra. Ruiz' });
    expect((await d.ok('/alta/avanzar')).paso).toBe('servicios');
  });
  it('volver a un paso anterior sí; saltar solo desde clientes', async () => {
    expect((await d.ok('/alta/volver', { paso: 'negocio' })).paso).toBe('negocio');
    await d.ok('/alta/avanzar');
    await d.ok('/alta/avanzar');
    await error(await d.post('/alta/saltar'), 400, 'DATOS_INVALIDOS');
  });
});

describe('versión del avance (R9)', () => {
  it('dos cambios a la vez con la misma versión: uno entra, el otro 409 y no se pierde nada', async () => {
    const d = new Dueno(m);
    const a = await d.empezar('A la vez');
    const [x, y] = await Promise.all([
      d.post('/alta/datos', { campo: 'persona', valor: { nombre: 'Voz' }, version: a.version, canal: 'voz' }),
      d.post('/alta/datos', { campo: 'persona', valor: { nombre: 'Texto' }, version: a.version, canal: 'texto' }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    const e = await error(x.status === 409 ? x : y, 409, 'CONFLICTO');
    expect(e.mensaje).toMatch(/vuelve a leerlo/);
    const ahora = await d.avance();
    expect(ahora.version).toBe(a.version + 1);
    expect(ahora.datos.filter((z) => z.tipo === 'persona')).toHaveLength(1);
  });
  it('con una versión vieja → 409; sin versión (asistente de voz) usa la que se leyó', async () => {
    const d = new Dueno(m);
    const a = await d.empezar('Vieja');
    await d.guardar('persona', { nombre: 'Uno' });
    await error(await d.post('/alta/datos', { campo: 'persona', valor: { nombre: 'Dos' }, version: a.version }), 409, 'CONFLICTO');
    const r = await d.guardar('persona', { nombre: 'Dos' });
    expect(r.version).toBe(a.version + 2);
  });
});

describe('herramientas del asistente (adr/0006)', () => {
  let d: Dueno;
  beforeAll(async () => {
    d = new Dueno(m);
    await d.empezar('Sin Giro');
  });
  it('siguiente_pregunta: pide el giro y dice que se responde con aplicar_plantilla', async () => {
    const s = await siguiente(d);
    expect(s).toMatchObject({ paso: 'negocio', accion: 'preguntar', faltante: { campo: 'giro', tipo: 'vacio' }, responder_con: { herramienta: 'aplicar_plantilla' } });
    expect(s.pregunta?.opciones).toContain('barberia');
  });
  it('aplicar_plantilla: guarda el giro, PROPONE el vocabulario y solo sugiere servicios (no los guarda)', async () => {
    const r = PlantillaAplicadaEsquema.parse(await d.ok('/alta/plantilla', { giro: 'spa' }));
    expect(r.ejemplos.length).toBeGreaterThanOrEqual(3);
    expect(r.avance.datos.filter((x) => x.tipo === 'servicio')).toEqual([]);
    expect(r.avance.datos.find((x) => x.tipo === 'negocio')?.datos).toMatchObject({ giro: 'Spa' });
    const voc = r.avance.datos.filter((x) => x.tipo === 'vocabulario');
    expect(voc).toHaveLength(1);
    expect(voc[0]).toMatchObject({ estado: 'propuesto', origen: 'sistema', datos: { personas: 'terapeutas' } });
    expect(r.avance.vocabulario.personas).toBe('terapeutas');
    expect((await siguiente(d)).accion).toBe('avanzar');
  });
  it('siguiente_pregunta usa el vocabulario del negocio (R15) y guardar_dato confirma', async () => {
    await d.ok('/alta/avanzar');
    const s = await siguiente(d);
    expect(s.pregunta?.pregunta).toMatch(/terapeutas/);
    expect(s.responder_con).toEqual({ herramienta: 'guardar_dato', campo: 'persona', base: {} });
    const a = await d.guardar('persona', { nombre: '  Mariana   López ' }, { canal: 'voz' });
    expect(a.datos.find((x) => x.tipo === 'persona')).toMatchObject({ estado: 'confirmado', origen: 'respuesta', datos: { nombre: 'Mariana López' } });
  });
  it('guardar_dato: servicio por partes (mismo nombre se completa, no se duplica); la pregunta trae lo que ya se sabe', async () => {
    await d.ok('/alta/avanzar');
    await d.guardar('servicio', { nombre: 'Masaje', precio_centavos: 80000 });
    const s = await siguiente(d);
    expect(s.faltante).toMatchObject({ campo: 'duracion_min' });
    expect(s.responder_con).toEqual({ herramienta: 'guardar_dato', campo: 'servicio', base: { nombre: 'Masaje' } });
    const a = await d.guardar('servicio', { ...s.responder_con!.base, duracion_min: 60 });
    const servicios = a.datos.filter((x) => x.tipo === 'servicio');
    expect(servicios).toHaveLength(1);
    expect(servicios[0]?.datos).toEqual({ nombre: 'Masaje', precio_centavos: 80000, duracion_min: 60 });
  });
  it('guardar_dato: errores claros (precio en pesos, persona fuera del equipo, campo inventado)', async () => {
    expect((await error(await d.post('/alta/datos', { campo: 'servicio', valor: { nombre: 'X', precio: 150 } }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/centavos/);
    expect((await error(await d.post('/alta/datos', { campo: 'horario', valor: { persona: 'Fantasma', dias: [1], abre: '10:00', cierra: '12:00' } }), 400, 'DATOS_INVALIDOS')).mensaje).toMatch(/Fantasma/);
    await error(await d.post('/alta/datos', { campo: 'chisme', valor: {} }), 400, 'DATOS_INVALIDOS');
  });
  it('pedir_archivo: mensaje con el vocabulario, tipos y cuántos quedan', async () => {
    const r = PedirArchivoEsquema.parse(await d.ok('/alta/pedir-archivo', { que: 'precios' }));
    expect(r).toMatchObject({ que: 'precios', max_mb: 10, restantes: 10, subir: { metodo: 'POST', ruta: '/alta/archivos' } });
    expect(r.mensaje).toMatch(/tratamientos/);
  });
});

describe('alta completa SIN IA (R12)', () => {
  it('solo con formularios y reglas llega a publicado; la IA nunca se llama', async () => {
    const ia = new IASimulada();
    for (const t of ['imagen', 'pdf', 'excel', 'csv']) ia.programarExtraer(t, new Error('IA caída'));
    ia.programarRedactar('pregunta_alta', new Error('IA caída'));
    const sinIa = await crearMundo({ b, ia });
    const d = new Dueno(sinIa);
    await d.empezar('Consultorio Dra. Luz', 'consultorio');
    const a = await hastaRevision(d);
    expect(a.paso).toBe('revision');
    expect(a.faltantes).toEqual([]);
    expect((await siguiente(d)).accion).toBe('publicar');
    const rev = RevisionAltaEsquema.parse(await (await d.get('/alta/revision')).json());
    expect(rev).toMatchObject({ equipo: [{ nombre: 'Ana' }, { nombre: 'Luis' }], servicios: [{ nombre: 'Consulta', personas: [] }], por_confirmar: 0 });
    const pub = PublicadoAltaEsquema.parse(await d.ok('/alta/publicar'));
    expect(pub.avance.paso).toBe('publicado');
    expect(ia.llamadas).toEqual([]);
    const negocio = await (await sinIa.pedir(pub.liga)).json() as { servicios: unknown[]; personas: unknown[]; persona_servicio: unknown[] };
    expect(negocio.personas).toHaveLength(2);
    expect(negocio.persona_servicio).toHaveLength(2); // "Todos" = los dos
  });
});

describe('publicar (R25–R27)', () => {
  it('una sola vez: la segunda devuelve la misma liga y no vuelve a avisar', async () => {
    const mm = await crearMundo({ b });
    const d = new Dueno(mm);
    await d.empezar('Una Vez', 'estetica');
    await hastaRevision(d);
    const [x, y] = await Promise.all([d.ok('/alta/publicar'), d.ok('/alta/publicar')]);
    expect(PublicadoAltaEsquema.parse(x).liga).toBe(PublicadoAltaEsquema.parse(y).liga);
    const z = PublicadoAltaEsquema.parse(await d.ok('/alta/publicar', { version: 0 }));
    expect(z.liga).toBe('/negocios/una-vez');
    await mm.ec.esperar();
    expect(mm.p.avisoInterno.eventos).toEqual([
      { tipo: 'negocio_nuevo', negocio_id: z.avance.negocio.id, datos: { negocio: { slug: 'una-vez', nombre: 'Una Vez', giro: 'Estética' } } },
    ]);
    // Ya publicado: no se escribe nada más.
    await error(await d.post('/alta/datos', { campo: 'persona', valor: { nombre: 'Tarde' } }), 409, 'CONFLICTO');
  });
  it('todo o nada: si algo falla a la mitad (servicio con alguien fuera del equipo) no entra nada', async () => {
    const d = new Dueno(m);
    const a0 = await d.empezar('Todo O Nada', 'barberia');
    await hastaRevision(d);
    // Dato corrupto puesto por debajo de la API (como dueño de la base): solo falla dentro de publicar_alta.
    await b.pg.query(`INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, estado, origen)
      VALUES ($1, $2, 'servicio', '{"nombre":"Barba","precio_centavos":10000,"duracion_min":30,"personas":["Fantasma"]}', 'confirmado', 'formulario')`,
      [a0.negocio.id, a0.alta_id]);
    const e = await error(await d.post('/alta/publicar'), 400, 'DATOS_INVALIDOS');
    expect(e.mensaje).toMatch(/Fantasma/);
    const filas = (q: string) => b.pg.query<{ n: number }>(q, [a0.negocio.id]).then((r) => r.rows[0]!.n);
    expect(await filas('SELECT count(*)::int AS n FROM persona WHERE negocio_id = $1')).toBe(0);
    expect(await filas('SELECT count(*)::int AS n FROM servicio WHERE negocio_id = $1')).toBe(0);
    expect(await filas('SELECT count(*)::int AS n FROM negocio WHERE id = $1 AND publicado_en IS NOT NULL')).toBe(0);
    expect((await d.avance()).paso).toBe('revision');
  });
  it('si el aviso a interno falla, el negocio sigue publicado y queda en el registro (R26)', async () => {
    const roto = new AvisoInternoEnMemoria();
    roto.avisar = async () => { throw new Error('api-interna caída'); };
    const mm = await crearMundo({ b, avisoInterno: roto });
    const d = new Dueno(mm);
    await d.empezar('Aviso Roto', 'spa');
    await hastaRevision(d);
    const pub = PublicadoAltaEsquema.parse(await d.ok('/alta/publicar'));
    await mm.ec.esperar();
    expect(pub.avance.paso).toBe('publicado');
    expect((await mm.pedir(pub.liga)).status).toBe(200);
    const errores = (console.error as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((c) => String(c[0]));
    expect(errores.some((l) => l.includes('segundo_plano_falla') && l.includes('aviso_negocio_nuevo'))).toBe(true);
  });
});

describe('aislamiento A/B (R29)', () => {
  it('cada dueño solo ve y decide sobre su alta; el negocio de la semilla no tiene alta', async () => {
    const A = new Dueno(m);
    const B = new Dueno(m);
    const a = await A.empezar('Negocio A', 'spa');
    const bb = await B.empezar('Negocio B', 'spa');
    const vocB = bb.datos.find((x) => x.tipo === 'vocabulario')!;
    expect((await A.avance()).alta_id).toBe(a.alta_id);
    expect(JSON.stringify(await A.avance())).not.toContain(bb.alta_id);
    // A intenta confirmar o corregir un dato de B: para A no existe.
    await error(await A.post('/alta/propuestas', { confirmar: [vocB.id] }), 400, 'DATOS_INVALIDOS');
    await error(await A.post('/alta/propuestas', { corregir: [{ id: vocB.id, datos: {} }] }), 400, 'DATOS_INVALIDOS');
    expect((await B.avance()).datos.find((x) => x.id === vocB.id)?.estado).toBe('propuesto');
    // Sesión del negocio de la semilla (sin alta): 404.
    const r = await m.pedir(`/prueba/sesion/${GUERO}`, post());
    const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0]!;
    await error(await m.pedir('/alta', { headers: { cookie } }), 404, 'NO_ENCONTRADO');
  });
});

// El avance es la misma forma en todas las respuestas (voz y pantalla se sincronizan leyendo esto).
describe('contrato', () => {
  it('GET /alta cumple AvanceAltaEsquema', async () => {
    const d = new Dueno(m);
    await d.empezar('Forma');
    expect(AvanceAltaEsquema.safeParse(await (await d.get('/alta')).json()).success).toBe(true);
  });
});
