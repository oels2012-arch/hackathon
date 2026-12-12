// Qué falta en cada paso (R6, R10). Pura y SIN IA: la IA nunca decide qué falta (R11).
// Orden fijo: primero propuestos por confirmar (menor confianza primero), luego lo vacío en el orden de la tabla.
import { PASOS_ALTA, type DatoAlta, type Faltante, type PasoAlta, type TipoDato } from './tipos';
import { normalizarTexto } from './slug';

/** Tipos de dato que pertenecen a cada paso (revisión los ve todos). */
export const TIPOS_DEL_PASO: Record<PasoAlta, TipoDato[]> = {
  negocio: ['negocio'],
  equipo: ['persona', 'lugar'],
  servicios: ['servicio'],
  horarios: ['horario'],
  clientes: ['cliente'],
  revision: ['negocio', 'vocabulario', 'persona', 'lugar', 'servicio', 'horario', 'cliente'],
  publicado: [],
};

const PASO_DEL_TIPO: Record<TipoDato, PasoAlta> = {
  negocio: 'negocio', vocabulario: 'revision', persona: 'equipo', lugar: 'equipo', servicio: 'servicios', horario: 'horarios', cliente: 'clientes',
};

type D = Record<string, unknown>;
const confirmados = (datos: DatoAlta[], tipo: TipoDato) => datos.filter((d) => d.tipo === tipo && d.estado === 'confirmado');

function propuestosPendientes(paso: PasoAlta, datos: DatoAlta[]): Faltante[] {
  const tipos = TIPOS_DEL_PASO[paso];
  return datos
    .filter((d) => d.estado === 'propuesto' && tipos.includes(d.tipo))
    .sort((a, b) => (a.confianza ?? 0) - (b.confianza ?? 0))
    .map((d) => ({ paso, campo: d.tipo, tipo: 'confirmar' as const, ref: d.id }));
}

function vacios(paso: PasoAlta, datos: DatoAlta[]): Faltante[] {
  const v = (campo: string, ref?: string): Faltante => ({ paso, campo, tipo: 'vacio', ...(ref ? { ref } : {}) });
  switch (paso) {
    case 'negocio': {
      const n = confirmados(datos, 'negocio').at(-1)?.datos as D | undefined;
      if (!n || !String(n.nombre ?? '').trim()) return [v('nombre')];
      if (!String(n.giro ?? '').trim()) return [v('giro')];
      return [];
    }
    case 'equipo':
      return confirmados(datos, 'persona').length ? [] : [v('personas')];
    case 'servicios': {
      const servicios = confirmados(datos, 'servicio');
      if (!servicios.length) return [v('servicios')];
      const variasPersonas = confirmados(datos, 'persona').length > 1;
      const out: Faltante[] = [];
      for (const s of servicios) {
        const d = s.datos as D;
        if (d.precio_centavos === undefined || d.precio_centavos === null) out.push(v('precio_centavos', s.id));
        if (d.duracion_min === undefined || d.duracion_min === null) out.push(v('duracion_min', s.id));
        if (variasPersonas && d.personas === undefined) out.push(v('personas', s.id));
      }
      return out;
    }
    case 'horarios': {
      const bloques = confirmados(datos, 'horario').map((h) => (h.datos as D).persona);
      if (bloques.some((p) => p === null || p === undefined)) return []; // "todos igual"
      const conHorario = new Set(bloques.map((p) => normalizarTexto(String(p))));
      return confirmados(datos, 'persona')
        .filter((p) => !conHorario.has(normalizarTexto(String((p.datos as D).nombre))))
        .map((p) => v('horario', p.id));
    }
    default:
      return []; // clientes es opcional; revisión solo pide confirmar
  }
}

export function faltantes(paso: PasoAlta, datos: DatoAlta[]): Faltante[] {
  return [...propuestosPendientes(paso, datos), ...vacios(paso, datos)];
}

/** Para publicar: lo vacío de todos los pasos + cualquier propuesto pendiente (R25). */
export function faltantesParaPublicar(datos: DatoAlta[]): Faltante[] {
  const pasos = PASOS_ALTA.filter((p) => p !== 'revision' && p !== 'publicado');
  return [...propuestosPendientes('revision', datos), ...pasos.flatMap((p) => vacios(p, datos))];
}

export const pasoDelTipo = (t: TipoDato): PasoAlta => PASO_DEL_TIPO[t];
