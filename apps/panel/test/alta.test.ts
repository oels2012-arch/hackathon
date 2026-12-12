// T-021 · lógica crítica del alta en pantalla: publicar solo con sí explícito, 409 relee sin duplicar,
// 401 regresa al inicio, archivo > 10 MB no se manda; y el respaldo por escritura entiende respuestas comunes.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AvanceAlta, PublicadoAlta, RevisionAlta, SiguienteAlta } from '@deskathon/shared';
import { crearApiAlta, ErrorAlta, type ApiAlta } from '../src/alta/api';
import { MAX_BYTES, bytesABase64, revisarArchivo } from '../src/alta/archivo';
import { AVISO_CHOQUE, esLimitePlan, FlujoAlta } from '../src/alta/flujo';
import { centavos, horario, interpretar, minutos, nombres, opcionesVisibles, servicios } from '../src/alta/interpretar';

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function avance(p: Partial<AvanceAlta> = {}): AvanceAlta {
  return {
    alta_id: ID(1), negocio: { id: ID(2), slug: 'el-guero', nombre: 'El Güero' }, paso: 'revision', version: 7, clientes_saltado: true,
    vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' },
    datos: [], archivos: [], faltantes: [], liga: '/negocios/el-guero', ...p,
  };
}
const sig = (p: Partial<SiguienteAlta> = {}): SiguienteAlta => ({ version: 7, paso: 'revision', accion: 'publicar', faltante: null, pregunta: null, responder_con: null, ...p });
const REVISION: RevisionAlta = {
  negocio: { nombre: 'El Güero', giro: 'Barbería', zona_horaria: 'America/Mexico_City', slug: 'el-guero' }, vocabulario: avance().vocabulario,
  equipo: [{ nombre: 'Toño' }], lugares: [], servicios: [{ nombre: 'Corte', precio_centavos: 15000, duracion_min: 30, personas: [] }],
  horarios: [{ persona: null, dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' }], clientes: 0, por_confirmar: 0, liga: '/negocios/el-guero',
};

type Falsa = { [K in keyof ApiAlta]: ReturnType<typeof vi.fn> & ApiAlta[K] };
function apiFalsa(): Falsa {
  return {
    empezar: vi.fn(async () => avance({ paso: 'negocio', version: 1 })),
    avance: vi.fn(async () => avance()),
    siguiente: vi.fn(async () => sig()),
    revision: vi.fn(async () => REVISION),
    guardar: vi.fn(async () => avance()),
    plantilla: vi.fn(),
    pedirArchivo: vi.fn(),
    subir: vi.fn(),
    decidir: vi.fn(async () => avance()),
    avanzar: vi.fn(async () => avance()),
    saltar: vi.fn(async () => avance()),
    volver: vi.fn(async () => avance({ paso: 'equipo' })),
    publicar: vi.fn(async (): Promise<PublicadoAlta> => ({ slug: 'el-guero', liga: '/negocios/el-guero', avance: avance({ paso: 'publicado', version: 8 }) })),
  } as never;
}

describe('publicar (lógica crítica)', () => {
  let api: ReturnType<typeof apiFalsa>;
  let f: FlujoAlta;
  beforeEach(async () => { api = apiFalsa(); f = new FlujoAlta(api); await f.iniciar(); });

  it('llega a revisión cuando /alta/siguiente dice publicar', () => {
    expect(f.estado.fase).toBe('revision');
    expect(f.estado.revision?.servicios).toHaveLength(1);
  });

  it('sin sí explícito NO llama a la API ni queda publicado', async () => {
    expect(await f.publicar(false)).toBe(false);
    expect(await f.publicar('si' as unknown as boolean)).toBe(false);
    expect(api.publicar).not.toHaveBeenCalled();
    expect(f.estado.fase).toBe('revision');
    expect(f.estado.publicado).toBeNull();
  });

  it('con el sí publica una vez, con la versión leída, y muestra la liga', async () => {
    expect(await f.publicar(true)).toBe(true);
    expect(api.publicar).toHaveBeenCalledTimes(1);
    expect(api.publicar).toHaveBeenCalledWith(7);
    expect(f.estado.fase).toBe('publicado');
    expect(f.estado.publicado?.liga).toBe('/negocios/el-guero');
  });

  it('si faltan datos (400) NO queda publicado y vuelve a la pregunta que falta', async () => {
    api.publicar.mockRejectedValueOnce(new ErrorAlta(400, 'DATOS_INVALIDOS', 'Todavía falta algo antes de publicar.'));
    api.avance.mockResolvedValueOnce(avance({ paso: 'servicios', faltantes: [{ paso: 'servicios', campo: 'duracion_min', tipo: 'vacio' }] }));
    api.siguiente.mockResolvedValueOnce(sig({ paso: 'servicios', accion: 'preguntar', pregunta: { campo: 'duracion_min', pregunta: '¿Cuánto dura "Corte"?' } }));
    expect(await f.publicar(true)).toBe(false);
    expect(f.estado.fase).toBe('platica');
    expect(f.estado.publicado).toBeNull();
    expect(f.estado.siguiente?.pregunta?.pregunta).toBe('¿Cuánto dura "Corte"?');
  });

  it('409 al publicar: relee, avisa sin jerga y NO reintenta solo', async () => {
    api.publicar.mockRejectedValueOnce(new ErrorAlta(409, 'CONFLICTO', 'Esto choca…'));
    expect(await f.publicar(true)).toBe(false);
    expect(api.publicar).toHaveBeenCalledTimes(1);
    expect(f.estado.aviso).toBe(AVISO_CHOQUE);
    expect(f.estado.publicado).toBeNull();
    expect(api.avance).toHaveBeenCalledTimes(2); // iniciar + releer
  });

  it('401 al publicar: regresa al inicio sin decir "publicado"', async () => {
    api.publicar.mockRejectedValueOnce(new ErrorAlta(401, 'NO_AUTORIZADO', 'Necesitas iniciar sesión'));
    expect(await f.publicar(true)).toBe(false);
    expect(f.estado.fase).toBe('empezar');
    expect(f.estado.publicado).toBeNull();
  });
});

describe('límite de personas del plan (403 de /alta/publicar)', () => {
  let api: ReturnType<typeof apiFalsa>;
  let f: FlujoAlta;
  const MENSAJE = 'Tu plan Gratis permite 3 personas.';
  const limite = () => new ErrorAlta(403, 'PROHIBIDO', MENSAJE, [{ campo: 'plan', mensaje: 'limite_personas' }]);
  beforeEach(async () => { api = apiFalsa(); f = new FlujoAlta(api); await f.iniciar(); });

  it('NO dice "falta algo" ni relee en círculo: muestra el mensaje de la API y se queda en revisión', async () => {
    api.publicar.mockRejectedValueOnce(limite());
    expect(await f.publicar(true)).toBe(false);
    expect(f.estado.limitePlan).toBe(MENSAJE);
    expect(f.estado.aviso).toBeNull();
    expect(f.estado.fase).toBe('revision');
    expect(f.estado.publicado).toBeNull();
    expect(api.avance).toHaveBeenCalledTimes(1); // solo iniciar
  });

  it('"Quitar personas" regresa al paso del equipo con la versión leída', async () => {
    api.publicar.mockRejectedValueOnce(limite());
    await f.publicar(true);
    api.siguiente.mockResolvedValueOnce(sig({ paso: 'equipo', accion: 'preguntar', pregunta: { campo: 'personas', pregunta: '¿Quiénes trabajan contigo?' } }));
    expect(await f.quitarPersonas()).toBe(true);
    expect(api.volver).toHaveBeenCalledWith('equipo', 7);
    expect(f.estado.fase).toBe('platica');
    expect(f.estado.avance?.paso).toBe('equipo');
    expect(f.estado.limitePlan).toBeNull();
  });

  it('otro 403 (sin campo plan) sigue el camino de siempre', async () => {
    api.publicar.mockRejectedValueOnce(new ErrorAlta(403, 'PROHIBIDO', 'No.'));
    await f.publicar(true);
    expect(f.estado.limitePlan).toBeNull();
  });

  it('la API manda la forma que el panel espera (403 + campos[0].campo = plan)', async () => {
    const pedir = vi.fn(async () => new Response(JSON.stringify({ error: { codigo: 'PROHIBIDO', mensaje: MENSAJE, rastreo: 'r1', campos: [{ campo: 'plan', mensaje: 'limite_personas' }] } }), { status: 403 }));
    const e = await crearApiAlta('https://api.x', pedir).publicar(7).catch((x: unknown) => x);
    expect(esLimitePlan(e)).toBe(true);
    expect((e as ErrorAlta).message).toBe(MENSAJE);
  });
});

describe('sesión, choque y guardado', () => {
  it('sin sesión (401) pide el nombre del negocio', async () => {
    const api = apiFalsa();
    api.avance.mockRejectedValueOnce(new ErrorAlta(401, 'NO_AUTORIZADO', 'x'));
    const f = new FlujoAlta(api);
    await f.iniciar();
    expect(f.estado.fase).toBe('empezar');
  });

  it('una respuesta se guarda con la versión leída y canal texto', async () => {
    const api = apiFalsa();
    api.avance.mockResolvedValue(avance({ paso: 'servicios', version: 3 }));
    api.siguiente.mockResolvedValue(sig({ paso: 'servicios', accion: 'preguntar', faltante: { paso: 'servicios', campo: 'duracion_min', tipo: 'vacio', ref: ID(9) },
      pregunta: { campo: 'duracion_min', pregunta: '¿Cuánto dura?' }, responder_con: { herramienta: 'guardar_dato', campo: 'servicio', base: { nombre: 'Corte' } } }));
    const f = new FlujoAlta(api);
    await f.iniciar();
    expect(await f.responder('30 min')).toBe(true);
    expect(api.guardar).toHaveBeenCalledWith({ campo: 'servicio', valor: { nombre: 'Corte', duracion_min: 30 }, version: 3, canal: 'texto' });
  });

  it('409 al guardar: relee una vez y no vuelve a mandar el dato (no duplica)', async () => {
    const api = apiFalsa();
    api.avance.mockResolvedValue(avance({ paso: 'equipo', version: 2 }));
    api.siguiente.mockResolvedValue(sig({ paso: 'equipo', accion: 'preguntar', faltante: { paso: 'equipo', campo: 'personas', tipo: 'vacio' },
      pregunta: { campo: 'personas', pregunta: '¿Quiénes?' }, responder_con: { herramienta: 'guardar_dato', campo: 'persona', base: {} } }));
    api.guardar.mockRejectedValueOnce(new ErrorAlta(409, 'CONFLICTO', 'x'));
    const f = new FlujoAlta(api);
    await f.iniciar();
    expect(await f.responder('Toño')).toBe(false);
    await vi.waitFor(() => expect(api.avance).toHaveBeenCalledTimes(2));
    expect(api.guardar).toHaveBeenCalledTimes(1);
    expect(f.estado.aviso).toBe(AVISO_CHOQUE);
  });

  it('archivo de más de 10 MB o de otro tipo NO se manda', async () => {
    const api = apiFalsa();
    const f = new FlujoAlta(api, async () => 'AAAA');
    await f.iniciar();
    const grande = ({ name: 'lista.jpg', size: MAX_BYTES + 1, type: 'image/jpeg' }) as never;
    expect(await f.subir(grande)).toBe(false);
    expect(f.estado.aviso).toMatch(/10 MB/);
    const raro = ({ name: 'virus.exe', size: 10, type: 'application/x-msdownload' }) as never;
    expect(await f.subir(raro)).toBe(false);
    expect(api.subir).not.toHaveBeenCalled();
  });
});

describe('archivo y cliente de API', () => {
  it('revisa tipo y tamaño', () => {
    expect(revisarArchivo({ name: 'precios.PDF', size: 1000, type: '' })).toBeNull();
    expect(revisarArchivo({ name: 'foto.heic', size: 1000, type: 'image/heic' })).toBeNull();
    expect(revisarArchivo({ name: 'lista.csv', size: MAX_BYTES, type: 'text/csv' })).toBeNull();
    expect(revisarArchivo({ name: 'lista.csv', size: MAX_BYTES + 1, type: 'text/csv' })).toMatch(/MB/);
    expect(revisarArchivo({ name: 'a.docx', size: 10, type: '' })).toMatch(/foto, PDF/);
  });
  it('base64 igual que btoa', () => {
    const b = new TextEncoder().encode('Hola ¡YAKéDO!');
    expect(bytesABase64(b)).toBe(Buffer.from(b).toString('base64'));
  });
  it('manda cookie, JSON y traduce el error del contrato', async () => {
    const pedir = vi.fn(async () => new Response(JSON.stringify({ error: { codigo: 'CONFLICTO', mensaje: 'Choque', rastreo: 'r' } }), { status: 409 }));
    const api = crearApiAlta('https://api.x', pedir);
    const e = await api.avanzar(4).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorAlta);
    expect(e.choque).toBe(true);
    expect(pedir).toHaveBeenCalledWith('https://api.x/alta/avanzar', expect.objectContaining({ method: 'POST', credentials: 'include', body: '{"version":4}' }));
  });
});

describe('respaldo por escritura (interpretar)', () => {
  it('cifras y nombres', () => {
    expect(centavos('$150')).toBe(15000);
    expect(centavos('1,250 pesos')).toBe(125000);
    expect(minutos('hora y media')).toBe(90);
    expect(minutos('1 hora')).toBe(60);
    expect(minutos('45')).toBe(45);
    expect(nombres('toño, Luis y Beto')).toEqual(['Toño', 'Luis', 'Beto']);
  });
  it('horarios hablados', () => {
    expect(horario('lunes a sábado de 10 a 8')).toEqual({ dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' });
    expect(horario('todos los días 9:00 a 19:30')).toEqual({ dias: [0, 1, 2, 3, 4, 5, 6], abre: '09:00', cierra: '19:30' });
    expect(horario('lun, mié y vie 10am a 6pm')).toEqual({ dias: [1, 3, 5], abre: '10:00', cierra: '18:00' });
    expect(horario('mañana')).toBeNull();
  });
  it('servicios en una línea', () => {
    expect(servicios('Básico 150, 30 min; Completo $220 1 hora')).toEqual([
      { nombre: 'Básico', precio_centavos: 15000, duracion_min: 30 },
      { nombre: 'Completo', precio_centavos: 22000, duracion_min: 60 },
    ]);
  });
  it('confirmar = decidir, sí o no', () => {
    const s = sig({ accion: 'preguntar', faltante: { paso: 'servicios', campo: 'servicio', tipo: 'confirmar', ref: ID(5) }, pregunta: { campo: 'servicio', pregunta: '¿Confirmo?', opciones: ['Sí', 'No'] } });
    expect(interpretar(s, 'Sí')).toEqual({ ok: true, acciones: [{ tipo: 'decidir', confirmar: [ID(5)], descartar: [] }] });
    expect(interpretar(s, 'no, quítalo')).toEqual({ ok: true, acciones: [{ tipo: 'decidir', confirmar: [], descartar: [ID(5)] }] });
    expect(interpretar(s, 'quizá').ok).toBe(false);
  });
  it('giro por botón bonito', () => {
    const s = sig({ accion: 'preguntar', faltante: { paso: 'negocio', campo: 'giro', tipo: 'vacio' }, pregunta: { campo: 'giro', pregunta: '¿A qué?', opciones: ['barberia', 'pestanas_cejas'] }, responder_con: { herramienta: 'aplicar_plantilla', base: {} } });
    expect(opcionesVisibles(s)).toEqual(['Barbería', 'Pestañas y cejas']);
    expect(interpretar(s, 'Pestañas y cejas')).toEqual({ ok: true, acciones: [{ tipo: 'plantilla', giro: 'pestanas_cejas' }] });
  });
  it('equipo: un guardar por persona', () => {
    const s = sig({ accion: 'preguntar', faltante: { paso: 'equipo', campo: 'personas', tipo: 'vacio' }, pregunta: { campo: 'personas', pregunta: '¿Quiénes?' }, responder_con: { herramienta: 'guardar_dato', campo: 'persona', base: {} } });
    const r = interpretar(s, 'Toño y Beto');
    expect(r.ok && r.acciones).toEqual([{ tipo: 'guardar', campo: 'persona', valor: { nombre: 'Toño' } }, { tipo: 'guardar', campo: 'persona', valor: { nombre: 'Beto' } }]);
  });
});
