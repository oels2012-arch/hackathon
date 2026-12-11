import { describe, expect, it } from 'vitest';
import {
  CATALOGO_ERRORES,
  ClienteEsquema,
  ErrorApiEsquema,
  HoraEsquema,
  HorarioEsquema,
  LugarEsquema,
  LISTA_RUTAS,
  NegocioEsquema,
  NegocioPublicoEsquema,
  RespuestaPanelEsquema,
  ServicioEsquema,
  VocabularioEsquema,
  camposDesdeZod,
  crearErrorApi,
  estadoHttp,
  type Negocio,
} from '../src/index';

const NEGOCIO_ID = '00000000-0000-0000-0000-000000000001';

const vocabularioBarberia = {
  cliente: 'cliente', clientes: 'clientes',
  persona: 'barbero', personas: 'barberos',
  lugar: 'silla', lugares: 'sillas',
  servicio: 'corte', servicios: 'cortes',
};
const vocabularioConsultorio = {
  cliente: 'paciente', clientes: 'pacientes',
  persona: 'doctora', personas: 'doctoras',
  lugar: 'consultorio', lugares: 'consultorios',
  servicio: 'consulta', servicios: 'consultas',
};

const negocioValido: Negocio = {
  id: NEGOCIO_ID,
  slug: 'el-guero-barberia',
  nombre: 'El Güero Barbería',
  giro: 'barbería',
  zona_horaria: 'America/Mexico_City',
  vocabulario: vocabularioBarberia,
};

describe('Negocio', () => {
  it('un negocio válido pasa', () => {
    expect(NegocioEsquema.safeParse(negocioValido).success).toBe(true);
  });

  it('un negocio sin slug falla con mensaje en español', () => {
    const { slug: _sinSlug, ...sinSlug } = negocioValido;
    const r = NegocioEsquema.safeParse(sinSlug);
    expect(r.success).toBe(false);
    if (!r.success) {
      const campos = camposDesdeZod(r.error);
      expect(campos.some((c) => c.campo === 'slug')).toBe(true);
    }
  });

  it('rechaza un slug con espacios o acentos', () => {
    expect(NegocioEsquema.safeParse({ ...negocioValido, slug: 'El Güero' }).success).toBe(false);
  });

  it('el vocabulario de un consultorio y el de una barbería validan igual', () => {
    expect(VocabularioEsquema.safeParse(vocabularioBarberia).success).toBe(true);
    expect(VocabularioEsquema.safeParse(vocabularioConsultorio).success).toBe(true);
    const consultorio = { ...negocioValido, slug: 'consultorio-dra-luz', nombre: 'Consultorio Dra. Luz', giro: 'consultorio dental', vocabulario: vocabularioConsultorio };
    expect(NegocioEsquema.safeParse(consultorio).success).toBe(true);
  });

  it('un vocabulario incompleto falla', () => {
    const { lugares: _x, ...incompleto } = vocabularioConsultorio;
    expect(VocabularioEsquema.safeParse(incompleto).success).toBe(false);
  });
});

describe('Servicio, horario y cliente', () => {
  const base = { id: '00000000-0000-0000-0000-000000000010', negocio_id: NEGOCIO_ID };

  it('el precio va en centavos enteros y la duración es positiva', () => {
    expect(ServicioEsquema.safeParse({ ...base, nombre: 'Corte', duracion_min: 30, precio_centavos: 15000, moneda: 'MXN', activo: true }).success).toBe(true);
    expect(ServicioEsquema.safeParse({ ...base, nombre: 'Corte', duracion_min: 30, precio_centavos: 150.5, moneda: 'MXN', activo: true }).success).toBe(false);
    expect(ServicioEsquema.safeParse({ ...base, nombre: 'Corte', duracion_min: 0, precio_centavos: 15000, moneda: 'MXN', activo: true }).success).toBe(false);
  });

  it('el horario exige HH:MM, día 0–6 y cierre después de apertura', () => {
    const h = { ...base, persona_id: '00000000-0000-0000-0000-000000000020', dia_semana: 1, abre: '09:00', cierra: '18:00' };
    expect(HorarioEsquema.safeParse(h).success).toBe(true);
    expect(HorarioEsquema.safeParse({ ...h, dia_semana: 7 }).success).toBe(false);
    expect(HorarioEsquema.safeParse({ ...h, abre: '9:00' }).success).toBe(false);
    expect(HorarioEsquema.safeParse({ ...h, abre: '18:00', cierra: '09:00' }).success).toBe(false);
  });

  it('la hora acepta HH:MM y HH:MM:SS (como la da Postgres)', () => {
    expect(HoraEsquema.safeParse('09:30').success).toBe(true);
    expect(HoraEsquema.safeParse('09:30:00').success).toBe(true);
    expect(HoraEsquema.safeParse('09:30:60').success).toBe(false);
    expect(HoraEsquema.safeParse('24:00').success).toBe(false);
  });

  it('lugar y servicio llevan activo, como persona', () => {
    expect(LugarEsquema.safeParse({ ...base, nombre: 'Silla 1' }).success).toBe(false);
    expect(LugarEsquema.safeParse({ ...base, nombre: 'Silla 1', activo: true }).success).toBe(true);
    expect(ServicioEsquema.safeParse({ ...base, nombre: 'Corte', duracion_min: 30, precio_centavos: 15000, moneda: 'MXN' }).success).toBe(false);
  });

  it('dueno_nombre es opcional en Negocio y nunca sale en NegocioPublico', () => {
    expect(Object.keys(NegocioEsquema.shape)).toContain('dueno_nombre');
    expect(Object.keys(NegocioPublicoEsquema.shape.negocio.shape)).not.toContain('dueno_nombre');
    expect(Object.keys(NegocioPublicoEsquema.shape.servicios.element.shape)).not.toContain('activo');
  });

  it('un cliente sin teléfono ni correo es válido; con correo malo no', () => {
    const c = { ...base, nombre: 'Ana', telefono: null, email: null, notas: null };
    expect(ClienteEsquema.safeParse(c).success).toBe(true);
    expect(ClienteEsquema.safeParse({ ...c, email: 'no-es-correo' }).success).toBe(false);
  });
});

describe('Errores', () => {
  it('crearErrorApi produce la forma única con mensaje del catálogo', () => {
    const e = crearErrorApi('NO_ENCONTRADO', 'rastreo-123');
    expect(ErrorApiEsquema.safeParse(e).success).toBe(true);
    expect(e.error.mensaje).toBe(CATALOGO_ERRORES.NO_ENCONTRADO.mensaje);
    expect(estadoHttp('NO_AUTORIZADO')).toBe(401);
  });

  it('rechaza un código que no está en el catálogo', () => {
    expect(ErrorApiEsquema.safeParse({ error: { codigo: 'OOPS', mensaje: 'x', rastreo: 'r' } }).success).toBe(false);
  });
});

describe('Rutas y vistas', () => {
  it('no hay dos rutas con el mismo método y ruta', () => {
    const claves = LISTA_RUTAS.map((r) => `${r.metodo} ${r.ruta}`);
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('la respuesta del orbe valida su tipo', () => {
    expect(RespuestaPanelEsquema.safeParse({ tipo: 'cifra', titulo: 'Ventas de hoy', frase: 'Vas 20% arriba del martes pasado.', datos: { valor: 345000 } }).success).toBe(true);
    expect(RespuestaPanelEsquema.safeParse({ tipo: 'parrafo', titulo: 'x', frase: 'y', datos: null }).success).toBe(false);
  });
});
