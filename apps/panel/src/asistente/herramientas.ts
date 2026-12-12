/**
 * Herramientas del asistente en el navegador (adr/0006, client tools de ElevenLabs).
 * El asistente solo ELIGE qué consulta; aquí se corre sobre los datos y se arma la pantalla.
 * Lo que se regresa al asistente son cifras ya calculadas para que las diga en voz: nunca las inventa.
 *
 * T-044: más consultas (ayer y días concretos, servicios y precios, equipo, horario, un cliente por nombre,
 * ticket promedio, mejor día, lo más vendido, próximas citas, ocupación, clientes nuevos, resumen) y
 * `datos_negocio`: el respaldo con el resumen del negocio para lo que no encaje (así nunca dice "no puedo").
 * T-050: finanzas (gastos, margen, utilidad, resumen del negocio, punto de equilibrio) y "los últimos 30 días".
 * La definición que ve ElevenLabs (nombres, enums y descripciones) está en `DEFINICION_RESPONDER` / `DEFINICION_DATOS_NEGOCIO`.
 */
import type { Datos } from '../datos/ejemplo';
import { rubroPorNombre, type PeriodoFin } from '../datos/consultas';
import type { Periodo, RespuestaCompleta } from '../datos/esquemas';
import { fechaDiaSemana, normalizar, responder, resumenNegocio, type Intencion } from '../orbe/catalogo';
import { dinero, numero } from '../palabras';

export const CONSULTAS_ASISTENTE = [
  'ventas', 'citas', 'huecos', 'cancelaciones', 'clientes_frecuentes', 'no_han_vuelto', 'lista_espera',
  'servicios', 'equipo', 'horario', 'cliente', 'ticket_promedio', 'mejor_dia', 'servicio_mas_vendido',
  'proximas_citas', 'ocupacion', 'clientes_nuevos', 'resumen',
  'gastos', 'margen', 'utilidad', 'resumen_negocio', 'punto_equilibrio',
] as const;
export type ConsultaAsistente = (typeof CONSULTAS_ASISTENTE)[number];
export const PERIODOS_ASISTENTE: Periodo[] = ['hoy', 'ayer', 'semana', 'semana_pasada', 'mes', 'mes_pasado'];
/** T-050 · En finanzas también "los últimos 30 días" ("¿cómo va el negocio en el último mes?"). */
export const PERIODOS_FIN: PeriodoFin[] = [...PERIODOS_ASISTENTE, 'ultimos_30'];
export const DIAS_SEMANA = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'] as const;

export interface ParamsResponder {
  consulta: ConsultaAsistente;
  periodo?: PeriodoFin;
  agrupar_por?: 'total' | 'persona' | 'servicio' | 'dia';
  /** Días desde hoy: 0 hoy, 1 mañana, -1 ayer (de -60 a 14). */
  dia?: number;
  /** Un día de la semana ("viernes"): en ventas/cancelaciones/citas que ya pasaron, el más reciente; en citas/huecos, el próximo. */
  dia_semana?: string;
  /** Fecha exacta YYYY-MM-DD. */
  fecha?: string;
  persona?: string;
  cliente?: string;
  servicio?: string;
  /** T-050 · Solo `gastos`: un gasto en particular ("luz", "renta", "insumos"). */
  gasto?: string;
}

export function personaPorNombre(d: Datos, nombre?: string): string | undefined {
  if (!nombre?.trim()) return undefined;
  const n = normalizar(nombre);
  return d.personas.find((p) => normalizar(p.nombre) === n || n.includes(normalizar(p.nombre)))?.id;
}

const iso = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
// "Los últimos 30 días" en una consulta que no es de finanzas = el mes.
const periodoValido = (p?: string): Periodo | undefined => p === 'ultimos_30' ? 'mes' : (PERIODOS_ASISTENTE as string[]).includes(p ?? '') ? (p as Periodo) : undefined;
const periodoFinValido = (p?: string): PeriodoFin | undefined => (PERIODOS_FIN as string[]).includes(p ?? '') ? (p as PeriodoFin) : undefined;

/** El día pedido: fecha > día de la semana > días desde hoy > periodo "ayer"/"hoy". */
function cuandoDe(p: ParamsResponder, ahora: Date, pasado: boolean): { dia?: number; fecha?: string } {
  if (p.fecha && /^\d{4}-\d{2}-\d{2}$/.test(p.fecha)) return { fecha: p.fecha };
  if (p.dia_semana) { const f = fechaDiaSemana(p.dia_semana, ahora, pasado); if (f) return { fecha: iso(f) }; }
  if (typeof p.dia === 'number' && Number.isFinite(p.dia)) return { dia: Math.max(-60, Math.min(14, Math.round(p.dia))) };
  if (p.periodo === 'ayer') return { dia: -1 };
  return {};
}

export function intencionDe(p: ParamsResponder, d: Datos, ahora = new Date()): Intencion {
  const persona_id = personaPorNombre(d, p.persona);
  const periodo = periodoValido(p.periodo);
  switch (p.consulta) {
    case 'ventas': {
      const dia = cuandoDe(p, ahora, true);
      const esDia = dia.fecha !== undefined || (dia.dia !== undefined && dia.dia !== 0);
      if (p.agrupar_por && p.agrupar_por !== 'total' && !esDia) return { consulta: 'ventas_por', por: p.agrupar_por, periodo: periodo === 'ayer' ? 'semana' : periodo ?? 'semana' };
      if (esDia) return { consulta: 'ventas_dia', ...dia, persona_id };
      return { consulta: 'ventas_total', periodo: periodo ?? 'hoy', persona_id };
    }
    case 'citas': {
      const dia = cuandoDe(p, ahora, false);
      return { consulta: 'citas_del_dia', ...(dia.fecha || dia.dia !== undefined ? dia : { dia: 0 }), persona_id };
    }
    case 'huecos': {
      const dia = cuandoDe(p, ahora, false);
      return { consulta: 'huecos_libres', ...(dia.fecha || dia.dia !== undefined ? { ...dia, ...(dia.dia !== undefined ? { dia: Math.max(0, dia.dia) } : {}) } : { dia: 0 }), persona_id };
    }
    case 'cancelaciones': {
      const dia = cuandoDe({ ...p, periodo: undefined }, ahora, true);
      if (dia.fecha || (dia.dia !== undefined && dia.dia !== 0)) return { consulta: 'cancelaciones', ...dia };
      if (periodo === 'ayer') return { consulta: 'cancelaciones', dia: -1 };
      return { consulta: 'cancelaciones', periodo: periodo ?? 'semana' };
    }
    case 'clientes_frecuentes': return { consulta: 'clientes_frecuentes' };
    case 'no_han_vuelto': return { consulta: 'no_han_vuelto' };
    case 'lista_espera': return { consulta: 'lista_espera' };
    case 'servicios': return { consulta: 'servicios', servicio: p.servicio };
    case 'equipo': return { consulta: 'equipo' };
    case 'horario': return { consulta: 'horario' };
    case 'cliente': return { consulta: 'cliente', cliente: p.cliente ?? p.persona };
    case 'ticket_promedio': return { consulta: 'ticket_promedio', periodo: periodo ?? 'mes' };
    case 'mejor_dia': return { consulta: 'mejor_dia', ...(periodo && periodo !== 'hoy' && periodo !== 'ayer' ? { periodo } : {}) };
    case 'servicio_mas_vendido': return { consulta: 'servicio_top', periodo: periodo ?? 'mes' };
    case 'proximas_citas': return { consulta: 'proximas_citas', persona_id };
    case 'ocupacion': return { consulta: 'ocupacion', periodo: periodo === 'ayer' ? 'semana' : periodo ?? 'semana' };
    case 'clientes_nuevos': return { consulta: 'clientes_nuevos', periodo: periodo ?? 'semana' };
    case 'resumen': return { consulta: 'resumen' };
    case 'gastos': {
      const rubro = rubroPorNombre(d, p.gasto);
      return { consulta: 'gastos', periodo_fin: periodoFinValido(p.periodo) ?? 'mes', ...(rubro ? { rubro } : {}) };
    }
    case 'margen': return { consulta: 'margen', periodo_fin: periodoFinValido(p.periodo) ?? 'mes' };
    case 'utilidad': return { consulta: 'utilidad', periodo_fin: periodoFinValido(p.periodo) ?? 'mes' };
    case 'resumen_negocio': return { consulta: 'resumen_negocio', periodo_fin: periodoFinValido(p.periodo) ?? 'ultimos_30' };
    case 'punto_equilibrio': return { consulta: 'equilibrio' };
    default: return { consulta: 'resumen' };
  }
}

/**
 * Resumen corto (texto) que recibe el asistente para decirlo en voz alta.
 * El dinero va YA escrito en pesos ("$5,850"): si le pasamos centavos, el modelo se equivoca al convertir.
 */
export function resumenParaVoz(r: RespuestaCompleta): string {
  const base = { titulo: r.titulo, frase: r.frase, ...(r.voz ? { datos: r.voz } : {}) };
  const fmt = (v: number, unidad: string, moneda?: string) => (unidad === 'dinero' ? dinero(v, moneda) : unidad === 'porcentaje' ? `${numero(v)}%` : numero(v));
  if (r.sugeridas) return JSON.stringify({ ...base, nota: 'No encontré eso. Usa datos_negocio o sugiere una de estas.', sugeridas: r.sugeridas });
  if (r.tipo === 'cifra') {
    const { valor, unidad, moneda, comparacion } = r.datos;
    return JSON.stringify({ ...base, valor: fmt(valor, unidad, moneda), antes: comparacion ? fmt(comparacion.valor, unidad, moneda) : undefined });
  }
  if (r.tipo === 'grafica') {
    const { unidad, moneda, destacado } = r.datos;
    return JSON.stringify({
      ...base,
      ...(destacado ? { valor: dinero(destacado.valor, moneda), antes: destacado.comparacion ? dinero(destacado.comparacion.valor, moneda) : undefined } : {}),
      puntos: r.datos.puntos.slice(0, 12).map((p) => `${p.etiqueta}: ${fmt(p.valor, unidad, moneda)}${p.resaltar ? ' (el que preguntó)' : ''}`),
    });
  }
  return JSON.stringify({ ...base, ...(r.voz ? {} : { primeros: r.datos.filas.slice(0, 8).map((f) => (f.detalle ? `${f.texto}: ${f.detalle}` : f.texto)) }) });
}

export function ejecutarResponder(p: ParamsResponder, d: Datos, ahora = new Date()): RespuestaCompleta {
  return responder(intencionDe(p, d, ahora), d, ahora);
}

/** `datos_negocio`: resumen compacto del negocio, ya en palabras y pesos (no cambia la pantalla). */
export function datosNegocio(d: Datos, ahora = new Date()): string {
  return JSON.stringify(resumenNegocio(d, ahora));
}

// ── Definición de las herramientas para ElevenLabs (lo que el modelo ve) ───────────────────────────────────
const prop = (type: string, description: string, extra: Record<string, unknown> = {}) => ({ type, description, ...extra });

export const DESCRIPCION_RESPONDER =
  'Arma en la pantalla la respuesta a una pregunta del dueño (cifra, gráfica o tabla) con datos reales del negocio y regresa un resumen ' +
  'con las cifras YA en pesos para decirlas en voz alta. Úsala para CUALQUIER pregunta del negocio: ventas (hoy, ayer, un día, semana, mes), ' +
  'citas, huecos, cancelaciones, clientes, un cliente por nombre, servicios y precios, equipo, horario, ticket promedio, mejor día, ' +
  'lo más vendido, próximas citas, ocupación, clientes nuevos o un resumen; y FINANZAS: gastos (todos o uno: luz, renta, insumos…), ' +
  'margen neto, utilidad (lo que queda después de gastos), cómo va el negocio (ventas, gastos, utilidad, margen y tendencia) y punto de equilibrio.';

export const DEFINICION_RESPONDER = {
  type: 'object',
  required: ['consulta'],
  properties: {
    consulta: prop('string',
      'Qué quiere saber. ventas = dinero (cuánto vendí, cómo nos fue); citas = quién viene un día (o cómo le fue a la agenda un día pasado); ' +
      'huecos = espacios libres; cancelaciones = quién canceló o no vino; clientes_frecuentes = los más fieles; no_han_vuelto = los que dejaron de venir; ' +
      'lista_espera; servicios = servicios y precios ("¿cuánto cuesta…?"); equipo = quién trabaja y cuánto vendió cada uno; horario = días y horas; ' +
      'cliente = todo de un cliente por su nombre (última visita, cuántas veces, favorito); ticket_promedio = cuánto deja cada cliente en promedio; ' +
      'mejor_dia = día más fuerte o más flojo; servicio_mas_vendido; proximas_citas = las siguientes citas (de alguien del equipo o de todos); ' +
      'ocupacion = qué tan llena está la agenda de cada quien; clientes_nuevos; resumen = panorama del día (citas, ventas, lista de espera); ' +
      'gastos = cuánto se gastó (por rubro, o uno con el parámetro gasto); margen = margen neto en %; utilidad = lo que queda después de gastos (ganancia); ' +
      'resumen_negocio = "¿cómo va el negocio?": ventas, gastos, utilidad, margen y tendencia; punto_equilibrio = cuánto hay que vender al mes para cubrir gastos.',
      { enum: [...CONSULTAS_ASISTENTE] }),
    periodo: prop('string',
      "Periodo para ventas, cancelaciones, ticket_promedio, mejor_dia, servicio_mas_vendido, ocupacion, clientes_nuevos, gastos, margen, utilidad o resumen_negocio. " +
      "'ayer' = solo el día de ayer. 'ultimos_30' = los últimos 30 días ('el último mes'), solo para finanzas. " +
      "Si no dice: ventas = hoy ('cómo nos fue' = semana); ticket, lo más vendido, gastos, margen y utilidad = mes; resumen_negocio = ultimos_30.",
      { enum: PERIODOS_FIN }),
    agrupar_por: prop('string', "Solo ventas de un periodo: total, o repartido por persona del equipo, por servicio o día por día. 'cómo nos fue' = persona.", { enum: ['total', 'persona', 'servicio', 'dia'] }),
    dia: prop('integer', 'Un día contado desde hoy: 0 = hoy, 1 = mañana, -1 = ayer, -2 = antier. Sirve para ventas, citas, huecos y cancelaciones.'),
    dia_semana: prop('string', "Un día de la semana sin acento ('viernes'). Para ventas o cancelaciones es el más reciente que ya pasó; para citas y huecos, el próximo.", { enum: [...DIAS_SEMANA] }),
    fecha: prop('string', 'Fecha exacta YYYY-MM-DD, solo si el dueño dice una fecha ("el 3 de diciembre").'),
    persona: prop('string', 'Nombre de la persona del equipo si pregunta por alguien en particular; vacío si no.'),
    cliente: prop('string', "Solo consulta 'cliente': el nombre del cliente tal como lo dijo el dueño."),
    servicio: prop('string', "Solo consulta 'servicios': el servicio por el que pregunta tal como lo dijo; vacío para la lista completa."),
    gasto: prop('string', "Solo consulta 'gastos': el gasto por el que pregunta tal como lo dijo ('luz', 'renta', 'agua', 'gas', 'insumos', 'publicidad', 'comisiones', 'contador', 'internet', 'terminal'); vacío para todos."),
  },
} as const;

export const DESCRIPCION_DATOS_NEGOCIO =
  'Respaldo: regresa un resumen compacto del negocio (servicios y precios, equipo y horarios, dirección, ventas de hoy/ayer/semana/mes, ' +
  'ticket promedio, quién vendió más, día más fuerte, cliente más fiel, cancelaciones, lista de espera, y FINANZAS: gastos por rubro de este mes y del pasado, ' +
  'utilidad, margen neto, mes por mes y punto de equilibrio). No cambia la pantalla. ' +
  'Úsala cuando la pregunta no encaje en responder_en_pantalla o para completar un dato; nunca digas que no puedes sin antes llamarla.';
