/**
 * Agente del panel — catálogo cerrado (R19, design §4).
 * Paso 1 `entender`: pregunta → UNA consulta del catálogo + parámetros. Hoy es por palabras clave (funciona sin red);
 *   con IA (Pro) el asistente de ElevenLabs elige la consulta con la herramienta `responder_en_pantalla` (asistente/herramientas.ts).
 * Paso 2 `responder`: corre la consulta sobre los datos y arma la pantalla. Las cifras salen de los datos, nunca de la IA.
 * T-044: ventas de un día (ayer, el viernes) con la semana tenue y ese día resaltado, servicios y precios, equipo,
 *   horario, un cliente por nombre, ticket promedio, mejor día, servicio más vendido, próximas citas, ocupación,
 *   clientes nuevos y un resumen del negocio para lo que no encaje.
 */
import type { Vocabulario } from '@deskathon/shared';
import type { Datos } from '../datos/ejemplo';
import {
  agenda, buscarClientes, cancelaciones, cancelacionesDeUnDia, clienteInfo, clientes, clientesNuevos, DIAS_LARGOS, equipo, horario,
  inicioSemana, listaEspera, mejorDia, ocupacion, proximasCitas, servicioPorNombre, servicios, serviciosMasVendidos, ticketPromedio,
  ventas, ventasDeUnDia, finanzas, finanzasPorMes, gastosEntre, puntoEquilibrio, rangoFin, rubroPorNombre, type PeriodoFin,
} from '../datos/consultas';
import { RespuestaCompletaEsquema, type Periodo, type RespuestaCompleta, type Tono } from '../datos/esquemas';
import { cambio, cuando, dinero, haceDias, hora, mayuscula, numero, palabras } from '../palabras';
import { inicioDelDia, sumarDias } from '../datos/ejemplo';

export const CONSULTAS = [
  'ventas_total', 'ventas_por', 'ventas_dia', 'citas_del_dia', 'huecos_libres', 'cancelaciones',
  'clientes_frecuentes', 'no_han_vuelto', 'lista_espera',
  'servicios', 'equipo', 'horario', 'cliente', 'ticket_promedio', 'mejor_dia', 'servicio_top', 'proximas_citas',
  'ocupacion', 'clientes_nuevos', 'resumen',
  // T-050 · finanzas
  'gastos', 'margen', 'utilidad', 'resumen_negocio', 'equilibrio',
  'fuera_de_catalogo',
] as const;
export type Consulta = (typeof CONSULTAS)[number];

export interface Intencion {
  consulta: Consulta;
  periodo?: Periodo;
  por?: 'persona' | 'servicio' | 'dia';
  /** Días desde hoy: 0 = hoy, 1 = mañana, -1 = ayer… */
  dia?: number;
  /** Un día concreto (YYYY-MM-DD). Gana sobre `dia`. */
  fecha?: string;
  persona_id?: string;
  /** Cómo dijo el dueño el nombre del cliente ("Arturo"). */
  cliente?: string;
  /** Cómo dijo el servicio el dueño. */
  servicio?: string;
  /** T-050 · Periodo de finanzas (gana sobre `periodo`): también "los últimos 30 días". */
  periodo_fin?: PeriodoFin;
  /** T-050 · Un gasto en particular ("luz", "renta"): el rubro tal como está en los datos. */
  rubro?: string;
}

export const normalizar = (s: string) =>
  s.toLocaleLowerCase('es-MX').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();

const tiene = (t: string, ...xs: string[]) => xs.some((x) => t.includes(x));
const DIAS_SIN_ACENTO = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

function periodoDe(t: string, porDefecto: Periodo): Periodo {
  if (tiene(t, 'semana pasada', 'la otra semana')) return 'semana_pasada';
  if (tiene(t, 'mes pasado')) return 'mes_pasado';
  if (/\bayer\b/.test(t)) return 'ayer';
  if (tiene(t, 'hoy', 'dia de hoy')) return 'hoy';
  if (tiene(t, 'mes')) return 'mes';
  if (tiene(t, 'semana')) return 'semana';
  return porDefecto;
}

/** "El viernes" en una pregunta de algo que ya pasó → la fecha de ese viernes (el más reciente; hoy cuenta). */
export function fechaDiaSemana(nombre: string, ahora: Date, pasado: boolean): Date | undefined {
  const n = DIAS_SIN_ACENTO.indexOf(normalizar(nombre).replace(/^el /, ''));
  if (n < 0) return undefined;
  const hoy = inicioDelDia(ahora);
  const dif = pasado ? -((hoy.getDay() - n + 7) % 7) : (n - hoy.getDay() + 7) % 7;
  return sumarDias(hoy, dif);
}

const iso = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;

/** Día de la pregunta (citas: hacia adelante; ventas/cancelaciones: hacia atrás). */
function diaDe(t: string, ahora: Date, pasado: boolean): { dia?: number; fecha?: string } {
  if (tiene(t, 'pasado manana')) return { dia: 2 };
  if (/\b(?:antier|anteayer|antes de ayer)\b/.test(t)) return { dia: -2 };
  if (/\bayer\b/.test(t)) return { dia: -1 };
  if (/(?<!\b(?:la|en la|por la|de la|esta) )\bmanana\b/.test(t)) return { dia: 1 };
  const m = t.match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/);
  if (m) { const f = fechaDiaSemana(m[1]!, ahora, pasado); if (f) return { fecha: iso(f) }; }
  return {};
}

/** T-050 · Periodo de una pregunta de finanzas ("el último mes" = los últimos 30 días). */
function periodoFinDe(t: string, porDefecto: PeriodoFin): PeriodoFin {
  if (tiene(t, 'ultimo mes', 'ultimos 30', 'ultimos treinta', 'ultimas 4 semanas', 'ultimas cuatro semanas')) return 'ultimos_30';
  return /\b(?:hoy|ayer|semana|mes)\b/.test(t) ? periodoDe(t, 'mes') : porDefecto;
}
const FIN_EQUILIBRIO = ['punto de equilibrio', 'para no perder', 'salir tablas', 'salir a mano', 'cuanto necesito vender', 'cuanto tengo que vender', 'cubrir mis gastos', 'cubrir los gastos'];
const FIN_UTILIDAD = ['utilidad', 'ganancia', 'me queda', 'nos queda', 'me quedo', 'nos quedo', 'me quedan', 'me quedaron', 'gane limpio', 'ganamos limpio', 'gane de verdad', 'gane en realidad', 'despues de gastos', 'libre de gastos', 'neto', 'neta', 'en limpio'];
const FIN_RESUMEN = ['como va el negocio', 'como esta el negocio', 'como anda el negocio', 'como vamos de dinero', 'como van las finanzas', 'mis finanzas', 'las finanzas', 'como van los numeros', 'numeros del negocio', 'estado de resultados', 'salud del negocio'];

/** T-050 · Preguntas de dinero que no son ventas: gastos, margen, utilidad, punto de equilibrio y "¿cómo va el negocio?". */
function entenderFinanzas(t: string, d: Datos): Intencion | undefined {
  if (tiene(t, ...FIN_EQUILIBRIO)) return { consulta: 'equilibrio' };
  if (tiene(t, 'margen', 'rentab')) return { consulta: 'margen', periodo_fin: periodoFinDe(t, 'mes') };
  if (tiene(t, ...FIN_RESUMEN)) return { consulta: 'resumen_negocio', periodo_fin: periodoFinDe(t, 'ultimos_30') };
  const rubro = rubroPorNombre(d, t);
  const esGasto = tiene(t, 'gast', 'egreso', 'en que se me va', 'en que se va el dinero', 'en que se fue') ||
    (!!rubro && /\b(?:pague|pagamos|pago|pagar|cuesta|cuestan|se fue|recibo)\b/.test(t));
  if (esGasto) return { consulta: 'gastos', periodo_fin: periodoFinDe(t, 'mes'), ...(rubro ? { rubro } : {}) };
  if (tiene(t, ...FIN_UTILIDAD)) return { consulta: 'utilidad', periodo_fin: periodoFinDe(t, 'mes') };
  return undefined;
}

const PASADO = /\b(?:vendi|vendimos|vendio|gane|ganamos|gano|saque|sacamos|cobre|cobramos|hice|hicimos|fue|fueron|estuvo|tuve|tuvimos|cancelaron|cancelo|vino|vinieron|falto|faltaron|nos fue|me fue|le fue)\b/;

export function entender(pregunta: string, d: Datos, ahora: Date = new Date()): Intencion {
  const t = normalizar(pregunta);
  const v = palabras(d.negocio.vocabulario);
  const persona = d.personas.find((p) => new RegExp(`\\b${normalizar(p.nombre)}\\b`).test(t));
  const pPersona = [normalizar(v.persona), normalizar(v.personas), 'quien', 'cada uno', 'equipo'];
  const pServicio = [normalizar(v.servicio), normalizar(v.servicios), 'que se vende', 'que mas', 'que piden'];
  const pasado = PASADO.test(t);
  const cuandoEs = diaDe(t, ahora, pasado || /\b(?:ventas?|cancel)/.test(t));
  // Un cliente por su nombre (con mayúscula en la pregunta, para no confundir un servicio con un apellido).
  const conMayuscula = pregunta.match(/\b[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,})*/g) ?? [];
  const cliente = conMayuscula.map((x) => buscarClientes(d, x)[0]).find(Boolean);

  const fin = entenderFinanzas(t, d);
  if (fin) return fin;
  if (tiene(t, 'lista de espera', 'en espera', 'esperando')) return { consulta: 'lista_espera' };
  if (tiene(t, 'no han vuelto', 'no ha vuelto', 'no han regresado', 'no ha regresado', 'dejaron de venir', 'perdi', 'hace mucho')) return { consulta: 'no_han_vuelto' };
  if (tiene(t, 'frecuente', 'fiel', 'mejores clientes', 'mas vienen', 'mas viene', 'consentid')) return { consulta: 'clientes_frecuentes' };
  if (tiene(t, 'nuevos', 'nuevas', 'primera vez', 'caras nuevas')) return { consulta: 'clientes_nuevos', periodo: periodoDe(t, 'semana') };
  if (tiene(t, 'cancel', 'no vino', 'no vinieron', 'faltaron', 'falto')) {
    return { consulta: 'cancelaciones', periodo: periodoDe(t, 'semana'), ...(cuandoEs.fecha || (cuandoEs.dia !== undefined && cuandoEs.dia < 0) ? cuandoEs : {}) };
  }
  if (tiene(t, 'cuesta', 'precio', 'cuanto cobr', 'cuanto sale', 'cuanto vale', 'tarifa', 'que servicios', 'servicios tengo', 'servicios hay', 'que ofrezco', 'que ofrecemos')) {
    const s = d.servicios.find((x) => new RegExp(`\\b${normalizar(x.nombre).split(' ')[0]}`).test(t));
    return { consulta: 'servicios', servicio: s?.nombre };
  }
  if (tiene(t, 'horario', 'a que hora abr', 'a que hora cierr', 'que dias abr', 'abrimos', 'cerramos', 'abren', 'cierran', 'que hora entra', 'a que hora entra', 'a que hora sale', 'turno')) return { consulta: 'horario' };
  if (tiene(t, 'ticket', 'promedio', 'en promedio')) return { consulta: 'ticket_promedio', periodo: periodoDe(t, 'mes') };
  if (tiene(t, 'mejor dia', 'peor dia', 'dia vendo mas', 'dia se vende mas', 'que dia vend', 'dia mas fuerte', 'dia mas flojo', 'dia mas bajo')) {
    return { consulta: 'mejor_dia', ...(tiene(t, 'semana', 'mes') ? { periodo: periodoDe(t, 'semana') } : {}) };
  }
  if (tiene(t, 'mas vendido', 'mas se vende', 'mas me piden', 'mas piden')) return { consulta: 'servicio_top', periodo: periodoDe(t, 'mes') };
  if (tiene(t, 'ocupad', 'ocupacion', 'que tan llen', 'mas chamba', 'mas trabajo')) return { consulta: 'ocupacion', periodo: periodoDe(t, 'semana') };
  if (tiene(t, 'resumen', 'como esta el negocio', 'como va el negocio', 'dame todo', 'panorama')) return { consulta: 'resumen' };
  if (cliente && !persona) return { consulta: 'cliente', cliente: cliente.nombre };
  if (tiene(t, 'hueco', 'libre', 'disponib', 'espacio', 'lugar para')) return { consulta: 'huecos_libres', ...cuandoEs, persona_id: persona?.id };
  if (persona && tiene(t, 'proxima', 'siguiente', 'le toca', 'que sigue')) return { consulta: 'proximas_citas', persona_id: persona.id };
  if (tiene(t, 'cita', 'agenda', 'quien viene', 'que tengo', 'a quien', 'pendiente')) return { consulta: 'citas_del_dia', ...cuandoEs, persona_id: persona?.id };
  if (!persona && tiene(t, 'quien trabaja', 'mi equipo', 'quienes trabajan', `mis ${normalizar(v.personas)}`, `cuantos ${normalizar(v.personas)}`)) return { consulta: 'equipo' };

  const esDinero = tiene(t, 'vend', 'gan', 'lleva', 'cuanto', 'dinero', 'ingres', 'cobr', 'llevamos', 'factur', 'como nos fue', 'como vamos', 'como va', 'como me fue', 'como le fue', 'venta', 'como fue', 'como fueron', 'como estuvo');
  if (esDinero) {
    // Un día concreto que ya pasó (ayer, el viernes): la semana con ese día resaltado.
    if (cuandoEs.fecha || (cuandoEs.dia !== undefined && cuandoEs.dia < 0)) return { consulta: 'ventas_dia', ...cuandoEs, persona_id: persona?.id };
    const periodo = periodoDe(t, tiene(t, 'como nos fue', 'como vamos') ? 'semana' : 'hoy');
    if (tiene(t, ...pServicio)) return { consulta: 'ventas_por', por: 'servicio', periodo };
    if (persona) return { consulta: 'ventas_total', periodo, persona_id: persona.id };
    if (tiene(t, ...pPersona) || tiene(t, 'como nos fue')) return { consulta: 'ventas_por', por: 'persona', periodo };
    if (tiene(t, 'por dia', 'grafica', 'cada dia', 'dia por dia')) return { consulta: 'ventas_por', por: 'dia', periodo: periodo === 'hoy' || periodo === 'ayer' ? 'semana' : periodo };
    return { consulta: 'ventas_total', periodo };
  }
  if (tiene(t, ...pPersona.slice(0, 2))) return { consulta: 'equipo' };
  return { consulta: 'fuera_de_catalogo' };
}

export function sugeridas(v: Vocabulario): string[] {
  return [
    '¿Cómo nos fue esta semana?',
    `¿Qué lugares libres tengo hoy?`,
    `¿Qué ${v.clientes} no han vuelto?`,
  ];
}

const etiquetaPeriodo: Record<Periodo, string> = { hoy: 'hoy', ayer: 'ayer', semana: 'esta semana', semana_pasada: 'la semana pasada', mes: 'este mes', mes_pasado: 'el mes pasado' };
const dePeriodo: Record<Periodo, string> = { hoy: 'de hoy', ayer: 'de ayer', semana: 'de esta semana', semana_pasada: 'de la semana pasada', mes: 'de este mes', mes_pasado: 'del mes pasado' };
const contraPeriodo: Record<Periodo, string> = {
  hoy: 'vs. el mismo día la semana pasada', ayer: 'vs. el mismo día la semana anterior', semana: 'vs. la semana pasada',
  semana_pasada: 'vs. la semana anterior', mes: 'vs. el mes pasado', mes_pasado: 'vs. el mes anterior',
};
const etiquetaFin: Record<PeriodoFin, string> = { ...etiquetaPeriodo, ultimos_30: 'en los últimos 30 días' };
const deFin: Record<PeriodoFin, string> = { ...dePeriodo, ultimos_30: 'de los últimos 30 días' };
const contraFin: Record<PeriodoFin, string> = { ...contraPeriodo, mes: 'vs. el mes pasado a estas alturas', ultimos_30: 'vs. los 30 días anteriores' };

function fraseCambio(pct: number | null, que: string): string {
  if (pct === null) return `Primer periodo con ${que}.`;
  if (pct === 0) return `Igual que el periodo anterior.`;
  return pct > 0 ? `${pct}% más que el periodo anterior.` : `${Math.abs(pct)}% menos que el periodo anterior.`;
}

/** La fecha de la intención (si trae `fecha` o `dia`). */
function fechaDe(i: Intencion, ahora: Date): Date {
  if (i.fecha) {
    const [y, m, dd] = i.fecha.split('-').map(Number);
    if (y && m && dd) return new Date(y, m - 1, dd);
  }
  return sumarDias(inicioDelDia(ahora), i.dia ?? 0);
}

/** "hoy", "ayer", "mañana", "el viernes" (esta semana) o "el viernes 4". */
export function diaDicho(f: Date, ahora: Date): string {
  const n = Math.round((inicioDelDia(f).getTime() - inicioDelDia(ahora).getTime()) / 86400000);
  if (n === 0) return 'hoy';
  if (n === -1) return 'ayer';
  if (n === 1) return 'mañana';
  if (n === -2) return 'antier';
  const nombre = DIAS_LARGOS[f.getDay()]!;
  return Math.abs(n) <= 6 ? `el ${nombre}` : `el ${nombre} ${f.getDate()}`;
}

const horas = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
function diasAbiertos(dias: number[]): string {
  const orden = [1, 2, 3, 4, 5, 6, 0].filter((x) => dias.includes(x));
  if (!orden.length) return 'ningún día';
  const seguidos = orden.every((x, k) => k === 0 || x === (orden[k - 1]! + 1) % 7);
  return seguidos && orden.length > 2 ? `${DIAS_LARGOS[orden[0]!]} a ${DIAS_LARGOS[orden[orden.length - 1]!]}` : orden.map((x) => DIAS_LARGOS[x]).join(', ');
}

export function responder(i: Intencion, d: Datos, ahora: Date = new Date()): RespuestaCompleta {
  const r = responderSinTono(i, d, ahora);
  // T-050: si las finanzas van en negativo, el color avisa.
  const enRojo = (i.consulta === 'margen' || i.consulta === 'utilidad' || i.consulta === 'resumen_negocio') &&
    ((r.tipo === 'cifra' && r.datos.valor < 0) || (r.tipo === 'grafica' && (r.datos.destacado?.valor ?? 0) < 0));
  return { ...r, tono: enRojo ? 'alerta' : TONO[i.consulta] };
}

function noEncontrado(titulo: string, frase: string, v: Vocabulario): RespuestaCompleta {
  return { tipo: 'lista', titulo, frase, datos: { filas: sugeridas(v).map((s) => ({ texto: s })) }, sugeridas: sugeridas(v) };
}

function responderSinTono(i: Intencion, d: Datos, ahora: Date): RespuestaCompleta {
  const v = palabras(d.negocio.vocabulario);
  const moneda = d.negocio.moneda;
  const persona = i.persona_id ? d.personas.find((p) => p.id === i.persona_id) : undefined;
  const $ = (c: number) => dinero(c, moneda);

  switch (i.consulta) {
    case 'ventas_total': {
      const periodo = i.periodo ?? 'hoy';
      if (periodo === 'ayer') return responderSinTono({ ...i, consulta: 'ventas_dia', dia: -1 }, d, ahora);
      const x = ventas(d, periodo, ahora, persona?.id);
      const pct = cambio(x.total, x.total_anterior);
      return {
        tipo: 'cifra',
        titulo: persona ? `Lo que lleva ${persona.nombre} ${etiquetaPeriodo[periodo]}` : `Ventas ${dePeriodo[periodo]}`,
        frase: x.citas
          ? `${numero(x.citas)} ${x.citas === 1 ? v.servicio : v.servicios} cobrados. ${fraseCambio(pct, 'ventas')}`
          : `Aún no hay ventas ${etiquetaPeriodo[periodo]}.`,
        datos: { valor: x.total, unidad: 'dinero', moneda, comparacion: { valor: x.total_anterior, etiqueta: contraPeriodo[periodo] } },
        voz: { periodo: etiquetaPeriodo[periodo], vendido: $(x.total), servicios_cobrados: x.citas, antes: $(x.total_anterior), cambio_pct: pct },
      };
    }
    case 'ventas_dia': {
      const f = fechaDe({ ...i, dia: i.dia ?? -1 }, ahora);
      const dicho = diaDicho(f, ahora);
      const x = ventasDeUnDia(d, f, ahora, persona?.id);
      const abrio = d.dias.includes(f.getDay());
      const pct = cambio(x.total, x.total_anterior);
      const nombreDia = DIAS_LARGOS[f.getDay()]!;
      const frase = !abrio
        ? `${mayuscula(dicho)} no abriste: es tu día de descanso.`
        : x.citas
          ? `${numero(x.citas)} ${x.citas === 1 ? v.servicio : v.servicios} cobrados${persona ? ` por ${persona.nombre}` : ''}. ${pct === null ? '' : pct === 0 ? `Igual que el ${nombreDia} anterior.` : `${Math.abs(pct)}% ${pct > 0 ? 'más' : 'menos'} que el ${nombreDia} anterior.`}`.trim()
          : `${mayuscula(dicho)} no hubo ventas${persona ? ` de ${persona.nombre}` : ''}.`;
      return {
        tipo: 'grafica',
        titulo: `${persona ? `Lo que vendió ${persona.nombre}` : 'Ventas'} ${dicho === 'hoy' ? 'de hoy' : dicho === 'ayer' ? 'de ayer' : dicho === 'antier' ? 'de antier' : `del ${dicho.replace(/^el /, '')}`}`,
        frase,
        datos: {
          forma: 'barras', unidad: 'dinero', moneda, puntos: x.por_dia,
          destacado: { valor: x.total, comparacion: { valor: x.total_anterior, etiqueta: `vs. el ${nombreDia} anterior` } },
        },
        voz: { dia: dicho, fecha: f.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }), abrio, vendido: $(x.total), servicios_cobrados: x.citas, mismo_dia_semana_anterior: $(x.total_anterior), cambio_pct: pct, quien_vendio_mas: x.por_persona[0]?.valor ? `${x.por_persona[0].etiqueta} (${$(x.por_persona[0].valor)})` : undefined },
      };
    }
    case 'ventas_por': {
      const periodo = i.periodo ?? 'semana';
      const x = ventas(d, periodo, ahora);
      const por = i.por ?? 'persona';
      const puntos = por === 'persona' ? x.por_persona : por === 'servicio' ? x.por_servicio : x.por_dia;
      const top = [...puntos].sort((a, b) => b.valor - a.valor)[0];
      const quien = por === 'persona' ? v.persona : por === 'servicio' ? v.servicio : 'día';
      const titulo = por === 'dia' ? `Ventas día por día, ${etiquetaPeriodo[periodo]}` : `Ventas por ${quien}, ${etiquetaPeriodo[periodo]}`;
      const pct = cambio(x.total, x.total_anterior);
      const frase = !x.total
        ? `Aún no hay ventas ${etiquetaPeriodo[periodo]}.`
        : por === 'dia'
          ? `${$(x.total)} en total. ${fraseCambio(pct, 'ventas')}`
          : `${top!.etiqueta} va arriba con ${$(top!.valor)} de ${$(x.total)}.`;
      return { tipo: 'grafica', titulo, frase, datos: { forma: 'barras', unidad: 'dinero', moneda, puntos: puntos.length ? puntos : [{ etiqueta: '—', valor: 0 }] }, voz: { total: $(x.total) } };
    }
    case 'citas_del_dia': {
      const dia = fechaDe(i, ahora);
      const dicho = diaDicho(dia, ahora);
      const yaPaso = dia < inicioDelDia(ahora);
      const esHoy = dicho === 'hoy';
      const a = agenda(d, dia);
      const ESTADO: Record<string, string> = { atendida: 'Atendida', confirmada: 'Confirmada', cancelada: 'Canceló', no_vino: 'No vino' };
      const filas = a.personas
        .filter((p) => !persona || p.id === persona.id)
        .flatMap((p) => p.citas.filter((c) => yaPaso || c.estado !== 'cancelada').map((c) => ({ ...c, persona: p.nombre })))
        .filter((c) => !esHoy || new Date(c.fin) > ahora)
        .sort((x, y) => x.inicio.localeCompare(y.inicio));
      const titulo = `${mayuscula(dicho)}${persona ? ` con ${persona.nombre}` : ''}: ${numero(filas.length)} ${filas.length === 1 ? 'cita' : 'citas'}${esHoy ? ' por delante' : ''}`;
      const frase = !d.dias.includes(dia.getDay())
        ? `${mayuscula(dicho)} no abres.`
        : yaPaso
          ? `${numero(filas.filter((c) => c.estado === 'atendida').length)} atendidas, ${numero(filas.filter((c) => c.estado === 'cancelada' || c.estado === 'no_vino').length)} que no se hicieron.`
          : filas.length ? `La siguiente: ${filas[0]!.cliente} a las ${hora(filas[0]!.inicio)}.` : `No hay citas ${dicho}${esHoy ? ' por delante' : ''}.`;
      return {
        tipo: 'lista', titulo, frase,
        datos: {
          filas: filas.slice(0, 12).map((c) => ({ texto: `${hora(c.inicio)} · ${c.cliente}`, detalle: `${c.servicio} con ${c.persona}` })),
          tabla: yaPaso
            ? { encabezados: ['Hora', mayuscula(v.cliente), mayuscula(v.servicio), mayuscula(v.persona), 'Cómo quedó'], filas: filas.slice(0, 14).map((c) => [hora(c.inicio), c.cliente, c.servicio, c.persona, ESTADO[c.estado] ?? c.estado]) }
            : { encabezados: ['Hora', mayuscula(v.cliente), mayuscula(v.servicio), mayuscula(v.persona)], filas: filas.slice(0, 12).map((c) => [hora(c.inicio), c.cliente, c.servicio, c.persona]) },
        },
        voz: { dia: dicho, total: filas.length, citas: filas.slice(0, 10).map((c) => `${hora(c.inicio)} ${c.cliente} (${c.servicio} con ${c.persona})`) },
      };
    }
    case 'huecos_libres': {
      const dia = fechaDe(i, ahora);
      const esHoy = inicioDelDia(dia).getTime() === inicioDelDia(ahora).getTime();
      const a = agenda(d, dia);
      const filas = a.personas
        .filter((p) => !persona || p.id === persona.id)
        .flatMap((p) => p.huecos.map((h) => ({ ...h, persona: p.nombre })))
        .map((h) => ({ ...h, inicio: esHoy && new Date(h.inicio) < ahora ? ahora.toISOString() : h.inicio }))
        .filter((h) => new Date(h.fin).getTime() - new Date(h.inicio).getTime() >= 20 * 60000)
        .sort((x, y) => x.inicio.localeCompare(y.inicio));
      const min = filas.reduce((s, h) => s + (new Date(h.fin).getTime() - new Date(h.inicio).getTime()) / 60000, 0);
      const cuandoTxt = cuando(dia, ahora);
      return {
        tipo: 'lista',
        titulo: `Lugares libres ${cuandoTxt}: ${numero(filas.length)}`,
        frase: filas.length ? `${numero(Math.round(min / 6) / 10)} horas libres en total. ¿Actualizo la lista de espera?` : `Sin lugares libres ${cuandoTxt}: todo lleno.`,
        datos: {
          filas: filas.slice(0, 12).map((h) => ({ texto: `${hora(h.inicio)} – ${hora(h.fin)}`, detalle: `con ${h.persona}` })),
          tabla: {
            encabezados: ['Desde', 'Hasta', mayuscula(v.persona), 'Libre'],
            filas: filas.slice(0, 12).map((h) => [hora(h.inicio), hora(h.fin), h.persona, `${Math.round((new Date(h.fin).getTime() - new Date(h.inicio).getTime()) / 60000)} min`]),
          },
        },
        voz: { horas_libres: Math.round(min / 6) / 10, espacios: filas.slice(0, 8).map((h) => `${hora(h.inicio)} a ${hora(h.fin)} con ${h.persona}`) },
      };
    }
    case 'cancelaciones': {
      const unDia = i.fecha || (i.dia !== undefined && i.dia !== 0);
      const periodo = i.periodo ?? 'semana';
      const f = unDia ? fechaDe(i, ahora) : undefined;
      const x = f ? cancelacionesDeUnDia(d, f) : cancelaciones(d, periodo, ahora);
      const cuandoTxt = f ? diaDicho(f, ahora) : etiquetaPeriodo[periodo];
      const contra = f ? `vs. el ${DIAS_LARGOS[f.getDay()]} anterior` : contraPeriodo[periodo];
      return {
        tipo: 'cifra',
        titulo: `Cancelaciones ${f ? `de ${cuandoTxt.replace(/^el /, 'el ')}` : dePeriodo[periodo]}`,
        frase: x.total
          ? `${numero(x.canceladas)} ${x.canceladas === 1 ? 'canceló' : 'cancelaron'} y ${numero(x.no_vinieron)} no ${x.no_vinieron === 1 ? 'llegó' : 'llegaron'}: ${$(x.perdido)} que se iban a perder. El reagendamiento ya busca quién los ocupe.`
          : `Nadie ha cancelado ${cuandoTxt}.`,
        datos: { valor: x.total, unidad: 'numero', comparacion: { valor: x.anterior, etiqueta: contra } },
        voz: { cuando: cuandoTxt, cancelaron: x.canceladas, no_vinieron: x.no_vinieron, dinero_en_riesgo: $(x.perdido), quienes: x.filas.slice(0, 6).map((c) => `${c.cliente} (${c.estado === 'cancelada' ? 'canceló' : 'no vino'}, ${diaDicho(c.cuando, ahora)} ${hora(c.cuando)}, con ${c.persona})`) },
      };
    }
    case 'clientes_frecuentes': {
      const x = clientes(d, ahora);
      const top = x.frecuentes[0];
      return {
        tipo: 'lista',
        titulo: `Tus ${v.clientes} más fieles`,
        frase: top ? `${top.nombre} ha venido ${top.visitas} veces en los últimos 3 meses. Vale un detalle.` : `Aún no hay ${v.clientes} frecuentes.`,
        datos: {
          filas: x.frecuentes.map((f) => ({ texto: f.nombre, detalle: `${f.visitas} visitas` })),
          tabla: { encabezados: [mayuscula(v.cliente), 'Visitas', 'Última vez'], filas: x.frecuentes.map((f) => [f.nombre, String(f.visitas), haceDias(f.ultima, ahora)]) },
        },
        voz: { periodo: 'últimos 3 meses', ranking: x.frecuentes.map((f) => `${f.nombre}: ${f.visitas} visitas, última ${haceDias(f.ultima, ahora)}`) },
      };
    }
    case 'no_han_vuelto': {
      const x = clientes(d, ahora);
      return {
        tipo: 'lista',
        titulo: `${mayuscula(v.clientes)} que no han vuelto`,
        frase: x.no_han_vuelto.length ? `${x.no_han_vuelto.length} con más de un mes sin venir. Un mensaje los puede traer de regreso.` : `Todos tus ${v.clientes} han vuelto este mes.`,
        datos: {
          filas: x.no_han_vuelto.map((f) => ({ texto: f.nombre, detalle: `${f.dias} días sin venir` })),
          tabla: { encabezados: [mayuscula(v.cliente), 'Sin venir'], filas: x.no_han_vuelto.map((f) => [f.nombre, `${f.dias} días`]) },
        },
        voz: { quienes: x.no_han_vuelto.map((f) => `${f.nombre}: ${f.dias} días sin venir`) },
      };
    }
    case 'lista_espera': {
      const x = listaEspera(d);
      return {
        tipo: 'lista',
        titulo: `En espera de un lugar: ${x.personas.length}`,
        frase: x.ofertas_pendientes.length ? `${x.ofertas_pendientes.length === 1 ? 'Se liberó un lugar' : `Se liberaron ${x.ofertas_pendientes.length} lugares`} que alguien de aquí puede tomar.` : `Nadie espera por ahora.`,
        datos: {
          filas: x.personas.map((p) => ({ texto: p.nombre, detalle: `${p.servicio}${p.preferencia ? ` · ${p.preferencia}` : ''}` })),
          tabla: { encabezados: [mayuscula(v.cliente), mayuscula(v.servicio), 'Prefiere', 'Espera'], filas: x.personas.map((p) => [p.nombre, p.servicio, p.preferencia ?? '—', haceDias(p.desde, ahora)]) },
        },
        voz: { quienes: x.personas.map((p) => `${p.nombre}: ${p.servicio}${p.preferencia ? `, prefiere ${p.preferencia}` : ''}`) },
      };
    }
    case 'servicios': {
      const lista = servicios(d, ahora);
      const s = servicioPorNombre(d, i.servicio);
      const uno = s ? lista.find((x) => x.id === s.id) : undefined;
      if (uno) {
        return {
          tipo: 'cifra',
          titulo: `${uno.nombre}: ${$(uno.precio)}`,
          frase: `Dura ${uno.duracion_min} minutos. Este mes se han cobrado ${numero(uno.vendidos_mes)}.`,
          datos: { valor: uno.precio, unidad: 'dinero', moneda },
          voz: { servicio: uno.nombre, precio: $(uno.precio), duracion_min: uno.duracion_min, lo_hacen: uno.quienes.join(', '), cobrados_este_mes: uno.vendidos_mes },
        };
      }
      const orden = [...lista].sort((a, b) => a.precio - b.precio);
      return {
        tipo: 'lista',
        titulo: `Tus ${v.servicios} y precios`,
        frase: `${numero(lista.length)} ${v.servicios}, de ${$(orden[0]!.precio)} a ${$(orden[orden.length - 1]!.precio)}.`,
        datos: {
          filas: lista.map((x) => ({ texto: x.nombre, detalle: `${$(x.precio)} · ${x.duracion_min} min` })),
          tabla: { encabezados: [mayuscula(v.servicio), 'Precio', 'Dura', 'Este mes'], filas: lista.map((x) => [x.nombre, $(x.precio), `${x.duracion_min} min`, numero(x.vendidos_mes)]) },
        },
        voz: { servicios: lista.map((x) => `${x.nombre}: ${$(x.precio)} (${x.duracion_min} min)`) },
      };
    }
    case 'equipo': {
      const eq = equipo(d, ahora);
      const top = eq[0];
      return {
        tipo: 'lista',
        titulo: `Tu equipo: ${numero(eq.length)} ${eq.length === 1 ? v.persona : v.personas}`,
        frase: top ? `${top.nombre} va arriba este mes con ${$(top.ventas_mes)}.` : '',
        datos: {
          filas: eq.map((p) => ({ texto: p.nombre, detalle: `${horas(p.entra)} a ${horas(p.sale)} · ${$(p.ventas_mes)} este mes` })),
          tabla: { encabezados: [mayuscula(v.persona), 'Horario', 'Vendió este mes', 'Agenda esta semana'], filas: eq.map((p) => [p.nombre, `${horas(p.entra)} – ${horas(p.sale)}`, $(p.ventas_mes), `${p.ocupacion_semana}%`]) },
        },
        voz: { equipo: eq.map((p) => `${p.nombre}: entra ${horas(p.entra)}, sale ${horas(p.sale)}; este mes vendió ${$(p.ventas_mes)} en ${p.citas_mes} ${v.servicios}; agenda de la semana ${p.ocupacion_semana}% llena; hace ${p.servicios.join(', ')}${p.proxima ? `; su próxima cita: ${diaDicho(p.proxima.inicio, ahora)} ${hora(p.proxima.inicio)} con ${p.proxima.cliente}` : ''}`) },
      };
    }
    case 'horario': {
      const hz = horario(d, ahora);
      const dias = diasAbiertos(hz.dias);
      const cerrados = [0, 1, 2, 3, 4, 5, 6].filter((x) => !hz.dias.includes(x)).map((x) => DIAS_LARGOS[x]);
      return {
        tipo: 'lista',
        titulo: `Abres de ${dias}, de ${horas(hz.abre)} a ${horas(hz.cierra)}`,
        frase: `${hz.abierto_ahora ? 'Ahorita estás abierto.' : 'Ahorita está cerrado.'}${cerrados.length ? ` Descansas el ${cerrados.join(' y el ')}.` : ''}${hz.distintos.map((x) => ` El ${DIAS_LARGOS[x.dia]} de ${horas(x.abre)} a ${horas(x.cierra)}.`).join('')}`,
        datos: {
          filas: hz.turnos.map((p) => ({ texto: p.nombre, detalle: `${horas(p.entra)} a ${horas(p.sale)}` })),
          tabla: { encabezados: [mayuscula(v.persona), 'Entra', 'Sale'], filas: hz.turnos.map((p) => [p.nombre, horas(p.entra), horas(p.sale)]) },
        },
        voz: { dias: dias, abre: horas(hz.abre), cierra: horas(hz.cierra), cerrado: cerrados.join(', ') || 'ninguno', distintos: hz.distintos.map((x) => `${DIAS_LARGOS[x.dia]} de ${horas(x.abre)} a ${horas(x.cierra)}`), abierto_ahora: hz.abierto_ahora, turnos: hz.turnos.map((p) => `${p.nombre} de ${horas(p.entra)} a ${horas(p.sale)}`) },
      };
    }
    case 'cliente': {
      const encontrados = buscarClientes(d, i.cliente);
      const c = encontrados[0] ? clienteInfo(d, encontrados[0].id, ahora) : undefined;
      if (!c) return noEncontrado(`No encuentro a ${i.cliente ?? 'ese cliente'}`, `Revisa el nombre o prueba con una de estas:`, v);
      const filas: [string, string][] = [
        ['Visitas', `${numero(c.visitas)} en 3 meses`],
        ['Última vez', c.ultima ? `${haceDias(c.ultima, ahora)} · ${c.ultima.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}` : '—'],
        ['Viene cada', c.cada_cuanto ? `${c.cada_cuanto} días` : '—'],
        [`${mayuscula(v.servicio)} favorito`, c.servicio_favorito ?? '—'],
        [`Con quién`, c.persona_favorita ?? '—'],
        ['Ha gastado', $(c.gastado)],
        ['Próxima cita', c.proxima ? `${diaDicho(c.proxima.inicio, ahora)} ${hora(c.proxima.inicio)} · ${c.proxima.servicio} con ${c.proxima.persona}` : 'Sin cita'],
        ...(c.nota ? [['Nota', c.nota] as [string, string]] : []),
      ];
      return {
        tipo: 'lista',
        titulo: c.nombre,
        frase: c.visitas ? `Ha venido ${numero(c.visitas)} ${c.visitas === 1 ? 'vez' : 'veces'}; la última, ${c.ultima ? haceDias(c.ultima, ahora) : '—'}.` : `Todavía no tiene visitas.`,
        datos: { filas: filas.map(([a, b]) => ({ texto: a, detalle: b })), tabla: { encabezados: ['Dato', 'Valor'], filas } },
        voz: {
          cliente: c.nombre, visitas_3_meses: c.visitas, ultima_visita: c.ultima ? `${haceDias(c.ultima, ahora)} (${c.ultima.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })})` : 'nunca',
          primera_visita: c.primera?.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }), viene_cada_dias: c.cada_cuanto, servicio_favorito: c.servicio_favorito,
          con_quien: c.persona_favorita, ha_gastado: $(c.gastado), proxima_cita: c.proxima ? `${diaDicho(c.proxima.inicio, ahora)} ${hora(c.proxima.inicio)}, ${c.proxima.servicio} con ${c.proxima.persona}` : 'ninguna',
          cancelo: c.cancelo, no_vino: c.no_vino, nota: c.nota, en_lista_de_espera: c.en_espera,
          ...(encontrados.length > 1 ? { otros_con_nombre_parecido: encontrados.slice(1, 4).map((x) => x.nombre) } : {}),
        },
      };
    }
    case 'ticket_promedio': {
      const periodo = i.periodo ?? 'mes';
      const x = ticketPromedio(d, periodo, ahora);
      const pct = cambio(x.promedio, x.anterior);
      return {
        tipo: 'cifra',
        titulo: `Ticket promedio ${dePeriodo[periodo]}`,
        frase: x.citas ? `Cada ${v.cliente} deja en promedio ${$(x.promedio)}. ${fraseCambio(pct, 'ventas')}` : `Aún no hay ventas ${etiquetaPeriodo[periodo]}.`,
        datos: { valor: x.promedio, unidad: 'dinero', moneda, comparacion: { valor: x.anterior, etiqueta: contraPeriodo[periodo] } },
        voz: { periodo: etiquetaPeriodo[periodo], ticket_promedio: $(x.promedio), antes: $(x.anterior), servicios_cobrados: x.citas, vendido: $(x.total) },
      };
    }
    case 'mejor_dia': {
      const x = mejorDia(d, i.periodo, ahora);
      const nombre = (p: { etiqueta: string; fecha?: Date }) => (p.fecha ? diaDicho(p.fecha, ahora) : `el ${DIAS_LARGOS[['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'].indexOf(p.etiqueta)] ?? p.etiqueta}`);
      const puntos = x.puntos.map((p) => ({ etiqueta: p.etiqueta, valor: p.valor, ...(p === x.mejor ? { resaltar: true } : {}) }));
      return {
        tipo: 'grafica',
        titulo: x.promedio ? 'Tu día más fuerte' : `Tu mejor día ${etiquetaPeriodo[i.periodo!]}`,
        frase: x.promedio
          ? `${mayuscula(nombre(x.mejor))} vendes ${$(x.mejor.valor)} en promedio; ${nombre(x.peor)}, ${$(x.peor.valor)}.`
          : `${mayuscula(nombre(x.mejor))}: ${$(x.mejor.valor)}. El más flojo, ${nombre(x.peor)}: ${$(x.peor.valor)}.`,
        datos: { forma: 'barras', unidad: 'dinero', moneda, puntos },
        voz: { cuenta: x.promedio ? 'promedio por día de la semana, últimas 8 semanas' : etiquetaPeriodo[i.periodo!], mejor: `${nombre(x.mejor)}: ${$(x.mejor.valor)}`, peor: `${nombre(x.peor)}: ${$(x.peor.valor)}` },
      };
    }
    case 'servicio_top': {
      const periodo = i.periodo ?? 'mes';
      const lista = serviciosMasVendidos(d, periodo, ahora);
      const top = lista[0];
      return {
        tipo: 'grafica',
        titulo: `Lo más vendido ${etiquetaPeriodo[periodo]}`,
        frase: top?.veces ? `${top.nombre}: ${numero(top.veces)} veces, ${$(top.dinero)}.` : `Aún no hay ventas ${etiquetaPeriodo[periodo]}.`,
        datos: { forma: 'barras', unidad: 'numero', puntos: lista.map((s, k) => ({ etiqueta: s.nombre, valor: s.veces, ...(k === 0 ? { resaltar: true } : {}) })) },
        voz: { periodo: etiquetaPeriodo[periodo], ranking: lista.map((s) => `${s.nombre}: ${s.veces} veces, ${$(s.dinero)}`) },
      };
    }
    case 'proximas_citas': {
      const cs = proximasCitas(d, ahora, persona?.id, 10);
      return {
        tipo: 'lista',
        titulo: `Próximas citas${persona ? ` de ${persona.nombre}` : ''}`,
        frase: cs.length ? `La siguiente: ${cs[0]!.cliente}, ${diaDicho(cs[0]!.inicio, ahora)} a las ${hora(cs[0]!.inicio)}.` : `No hay citas por delante${persona ? ` para ${persona.nombre}` : ''}.`,
        datos: {
          filas: cs.map((c) => ({ texto: `${diaDicho(c.inicio, ahora)} ${hora(c.inicio)} · ${c.cliente}`, detalle: `${c.servicio} con ${c.persona}` })),
          tabla: { encabezados: ['Cuándo', mayuscula(v.cliente), mayuscula(v.servicio), mayuscula(v.persona)], filas: cs.map((c) => [`${mayuscula(diaDicho(c.inicio, ahora))} ${hora(c.inicio)}`, c.cliente, c.servicio, c.persona]) },
        },
        voz: { citas: cs.map((c) => `${diaDicho(c.inicio, ahora)} ${hora(c.inicio)}: ${c.cliente}, ${c.servicio} con ${c.persona}`) },
      };
    }
    case 'ocupacion': {
      const periodo = i.periodo ?? 'semana';
      const desde = periodo === 'hoy' ? inicioDelDia(ahora) : periodo === 'mes' ? new Date(ahora.getFullYear(), ahora.getMonth(), 1) : periodo === 'semana_pasada' ? sumarDias(inicioSemana(ahora), -7) : inicioSemana(ahora);
      const hasta = periodo === 'semana_pasada' ? inicioSemana(ahora) : sumarDias(inicioDelDia(ahora), 1);
      const x = ocupacion(d, desde, hasta);
      return {
        tipo: 'grafica',
        titulo: `Qué tan llena va la agenda ${etiquetaPeriodo[periodo]}`,
        frase: x[0] ? `${x[0].nombre} va más lleno: ${x[0].pct}% de su turno con citas.` : '',
        datos: { forma: 'barras', unidad: 'numero', puntos: x.map((p, k) => ({ etiqueta: `${p.nombre} (%)`, valor: p.pct, ...(k === 0 ? { resaltar: true } : {}) })) },
        voz: { periodo: etiquetaPeriodo[periodo], ocupacion: x.map((p) => `${p.nombre}: ${p.pct}% (${p.citas} citas)`) },
      };
    }
    case 'clientes_nuevos': {
      const periodo = i.periodo ?? 'semana';
      const desde = periodo === 'mes' ? new Date(ahora.getFullYear(), ahora.getMonth(), 1) : periodo === 'hoy' ? inicioDelDia(ahora) : inicioSemana(ahora);
      const nombres = clientesNuevos(d, desde, ahora);
      return {
        tipo: 'lista',
        titulo: `Caras nuevas ${etiquetaPeriodo[periodo]}: ${numero(nombres.length)}`,
        frase: nombres.length ? `Bienvenida para ${nombres.slice(0, 2).join(' y ')}${nombres.length > 2 ? ' y más' : ''}.` : `Esta vez no llegó nadie nuevo.`,
        datos: { filas: nombres.map((n) => ({ texto: n })) },
        voz: { periodo: etiquetaPeriodo[periodo], nuevos: nombres },
      };
    }
    case 'resumen': {
      const r = resumenNegocio(d, ahora);
      const filas: [string, string][] = [
        ['Ventas de hoy', r.ventas.hoy], ['Ventas de ayer', r.ventas.ayer], ['Esta semana', r.ventas.esta_semana], ['Este mes', r.ventas.este_mes],
        ['Ticket promedio del mes', r.ticket_promedio_mes], ['Citas de hoy', `${r.citas.hoy} (${r.citas.hoy_por_atender} por atender)`],
        ['Más fiel', r.clientes.mas_fiel], ['En lista de espera', String(r.lista_espera)],
      ];
      return {
        tipo: 'lista',
        titulo: `${d.negocio.nombre} hoy`,
        frase: `Este mes llevas ${r.ventas.este_mes}; ${r.mas_vendio_mes} va arriba.`,
        datos: { filas: filas.map(([a, b]) => ({ texto: a, detalle: b })), tabla: { encabezados: ['Dato', 'Valor'], filas } },
        voz: r as unknown as Record<string, unknown>,
      };
    }
    case 'gastos': return respuestaGastos(i, d, ahora);
    case 'margen': {
      const periodo = i.periodo_fin ?? i.periodo ?? 'mes';
      const x = finanzas(d, periodo, ahora);
      const pe = puntoEquilibrio(d, ahora);
      const cerrado = periodo === 'mes' && ahora.getDate() < 20 ? finanzas(d, 'mes_pasado', ahora) : undefined;
      const m = x.margen ?? 0;
      return {
        tipo: 'cifra',
        titulo: `Margen neto ${deFin[periodo]}`,
        frase: !x.ventas
          ? `Aún no hay ventas ${etiquetaFin[periodo]}.`
          : `${x.utilidad >= 0 ? `De cada $100 que vendes te quedan $${numero(Math.round(m))}` : `Vas abajo por ${$(-x.utilidad)}: los gastos pasan a lo vendido`}.${cerrado && cerrado.margen !== null ? ` El mes pasado cerró en ${numero(cerrado.margen)}%.` : ''}`,
        // Contra qué se compara: el mes en curso, contra cómo cerró el mes pasado (comparar contra un margen negativo no dice nada).
        datos: { valor: m, unidad: 'porcentaje', ...(cerrado && cerrado.margen !== null ? { comparacion: { valor: cerrado.margen, etiqueta: 'vs. cómo cerró el mes pasado' } } : x.anterior.margen !== null && x.anterior.margen > 0 ? { comparacion: { valor: x.anterior.margen, etiqueta: contraFin[periodo] } } : {}) },
        voz: {
          ...vozFinanzas(x, periodo, $),
          ...(cerrado ? { mes_pasado_cerro_con_margen: `${numero(cerrado.margen ?? 0)}%`, nota: 'La renta y los fijos del mes se pagan al principio; el margen del mes en curso sube conforme se vende.' } : {}),
          punto_de_equilibrio_al_mes: $(pe.mensual),
        },
      };
    }
    case 'utilidad': {
      const periodo = i.periodo_fin ?? i.periodo ?? 'mes';
      const x = finanzas(d, periodo, ahora);
      const pct = cambio(x.utilidad, x.anterior.utilidad);
      return {
        tipo: 'grafica',
        titulo: x.utilidad >= 0 ? `Lo que te queda ${etiquetaFin[periodo]}` : `Vas abajo ${etiquetaFin[periodo]}`,
        frase: x.utilidad >= 0
          ? `Vendiste ${$(x.ventas)}, gastaste ${$(x.gastos)}: te quedan ${$(x.utilidad)}.${pct === null || x.anterior.utilidad <= 0 ? '' : ` ${fraseCambio(pct, 'utilidad')}`}`
          : `Vendiste ${$(x.ventas)} y gastaste ${$(x.gastos)}.`,
        datos: {
          forma: 'barras', unidad: 'dinero', moneda,
          puntos: [
            { etiqueta: 'Vendiste', valor: x.ventas },
            { etiqueta: 'Gastos fijos', valor: x.fijos },
            { etiqueta: 'Operación', valor: x.operacion },
            { etiqueta: x.utilidad >= 0 ? 'Te queda' : 'Faltan', valor: Math.abs(x.utilidad), resaltar: true },
          ],
          destacado: { valor: x.utilidad, comparacion: { valor: x.anterior.utilidad, etiqueta: contraFin[periodo] } },
        },
        voz: vozFinanzas(x, periodo, $),
      };
    }
    case 'resumen_negocio': {
      const periodo = i.periodo_fin ?? i.periodo ?? 'ultimos_30';
      const x = finanzas(d, periodo, ahora);
      const meses = finanzasPorMes(d, ahora, 4);
      const pe = puntoEquilibrio(d, ahora);
      const tendencia = x.tendencia === 'sube' ? 'Vas mejor que antes' : x.tendencia === 'baja' ? 'Vas un poco abajo de antes' : 'Vas parejo';
      return {
        tipo: 'grafica',
        titulo: `Cómo va el negocio ${etiquetaFin[periodo]}`,
        frase: x.ventas
          ? `Vendiste ${$(x.ventas)}, gastaste ${$(x.gastos)} y te quedan ${$(x.utilidad)}: ${numero(x.margen ?? 0)}% de margen. ${tendencia}.`
          : `Aún no hay ventas ${etiquetaFin[periodo]}.`,
        datos: {
          forma: 'barras', unidad: 'dinero', moneda,
          puntos: meses.map((m) => ({ etiqueta: m.actual ? `${m.etiqueta} (va)` : m.etiqueta, valor: Math.max(0, m.utilidad), ...(m.actual ? { resaltar: true } : {}) })),
          destacado: { valor: x.utilidad, comparacion: { valor: x.anterior.utilidad, etiqueta: contraFin[periodo] } },
        },
        voz: {
          ...vozFinanzas(x, periodo, $),
          tendencia: x.tendencia === 'sube' ? 'mejor que el periodo anterior' : x.tendencia === 'baja' ? 'abajo del periodo anterior' : 'parejo con el periodo anterior',
          grafica: 'lo que quedó (utilidad) mes por mes',
          mes_por_mes: meses.map((m) => `${m.etiqueta}${m.actual ? ' (en curso)' : ''}: vendiste ${$(m.ventas)}, gastaste ${$(m.gastos)}, quedaron ${$(m.utilidad)} (${numero(m.margen ?? 0)}%)`),
          punto_de_equilibrio_al_mes: $(pe.mensual),
        },
      };
    }
    case 'equilibrio': {
      const pe = puntoEquilibrio(d, ahora);
      return {
        tipo: 'cifra',
        titulo: `Para cubrir gastos: ${$(pe.mensual)} al mes`,
        frase: pe.alcanzado
          ? `Este mes ya llevas ${$(pe.llevas_mes)}: lo que vendas de aquí en adelante ya es ganancia (menos comisiones).`
          : `Son unos ${numero(pe.servicios)} ${v.servicios}. Este mes llevas ${$(pe.llevas_mes)}; te faltan ${$(pe.falta)}.`,
        datos: { valor: pe.mensual, unidad: 'dinero', moneda, comparacion: { valor: pe.llevas_mes, etiqueta: 'lo que llevas este mes' } },
        voz: { punto_de_equilibrio_al_mes: $(pe.mensual), servicios_al_mes: pe.servicios, llevas_este_mes: $(pe.llevas_mes), te_falta: $(pe.falta), ya_cubierto: pe.alcanzado, como_se_calcula: 'con los gastos del mes pasado' },
      };
    }
    case 'fuera_de_catalogo':
    default:
      return {
        tipo: 'lista',
        titulo: 'Esa todavía no me la sé',
        frase: 'Prueba con una de estas:',
        datos: { filas: sugeridas(v).map((s) => ({ texto: s })) },
        sugeridas: sugeridas(v),
      };
  }
}

/** T-050 · Lo que el asistente dice de las finanzas de un periodo (ya en pesos). */
function vozFinanzas(x: ReturnType<typeof finanzas>, periodo: PeriodoFin, $: (c: number) => string): Record<string, unknown> {
  return {
    periodo: etiquetaFin[periodo], vendiste: $(x.ventas), gastaste: $(x.gastos), gastos_fijos: $(x.fijos), gastos_de_operacion: $(x.operacion),
    te_queda_utilidad: $(x.utilidad), margen_neto: `${numero(x.margen ?? 0)}%`, gasto_mas_alto: x.mas_alto ? `${x.mas_alto.rubro} (${$(x.mas_alto.monto)})` : '—',
    antes: { vendiste: $(x.anterior.ventas), gastaste: $(x.anterior.gastos), te_quedo: $(x.anterior.utilidad), margen: `${numero(x.anterior.margen ?? 0)}%`, cual: contraFin[periodo].replace(/^vs\. /, '') },
  };
}

/** T-050 · Gastos: todos por rubro (barras) o uno en particular (cifra). */
function respuestaGastos(i: Intencion, d: Datos, ahora: Date): RespuestaCompleta {
  const periodo = i.periodo_fin ?? i.periodo ?? 'mes';
  const moneda = d.negocio.moneda;
  const $ = (c: number) => dinero(c, moneda);
  const x = finanzas(d, periodo, ahora);
  if (i.rubro) {
    const r = rangoFin(periodo, ahora);
    const este = x.por_rubro.find((g) => g.rubro === i.rubro);
    const antes = gastosEntre(d, r.desdeAnt, r.hastaAnt).find((g) => g.rubro === i.rubro)?.monto ?? 0;
    const ultimo = [...(d.finanzas?.gastos ?? [])].reverse().find((g) => g.rubro === i.rubro && g.fecha <= ahora);
    const monto = este?.monto ?? 0;
    const pctDelTotal = x.gastos ? Math.round((monto / x.gastos) * 100) : 0;
    return {
      tipo: 'cifra',
      titulo: `${i.rubro} ${deFin[periodo]}`,
      frase: monto
        ? `${pctDelTotal}% de tus gastos ${etiquetaFin[periodo]}.${este?.detalle ? ` ${este.detalle}.` : ''}`
        : `${mayuscula(etiquetaFin[periodo])} no has pagado ${i.rubro.toLocaleLowerCase('es-MX')}.${ultimo ? ` El último pago fue el ${ultimo.fecha.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}: ${$(ultimo.monto_centavos)}.` : ''}`,
      datos: { valor: monto, unidad: 'dinero', moneda, comparacion: { valor: antes, etiqueta: contraFin[periodo] } },
      voz: {
        gasto: i.rubro, periodo: etiquetaFin[periodo], pagaste: $(monto), antes: $(antes), porcentaje_de_tus_gastos: `${pctDelTotal}%`,
        ...(este?.detalle ? { que_incluye: este.detalle } : {}),
        ...(ultimo ? { ultimo_pago: `${ultimo.fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}: ${$(ultimo.monto_centavos)}` } : {}),
      },
    };
  }
  const top = x.por_rubro.slice(0, 7);
  const resto = x.por_rubro.slice(7).reduce((s, g) => s + g.monto, 0);
  const puntos = [...top.map((g, k) => ({ etiqueta: g.rubro, valor: g.monto, ...(k === 0 ? { resaltar: true } : {}) })), ...(resto ? [{ etiqueta: 'Otros', valor: resto }] : [])];
  return {
    tipo: 'grafica',
    titulo: `Gastos ${deFin[periodo]}: ${$(x.gastos)}`,
    frase: x.gastos
      ? `${$(x.fijos)} fijos y ${$(x.operacion)} de operación. Lo más alto: ${x.mas_alto!.rubro.toLocaleLowerCase('es-MX')}.`
      : `${mayuscula(etiquetaFin[periodo])} no hay gastos registrados.`,
    datos: {
      forma: 'barras', unidad: 'dinero', moneda,
      puntos: puntos.length ? puntos : [{ etiqueta: '—', valor: 0 }],
      destacado: { valor: x.gastos, comparacion: { valor: x.anterior.gastos, etiqueta: contraFin[periodo] } },
    },
    voz: { ...vozFinanzas(x, periodo, $), por_gasto: x.por_rubro.map((g) => `${g.rubro} (${g.categoria === 'fijo' ? 'fijo' : 'operación'}): ${$(g.monto)}`) },
  };
}

/**
 * Resumen compacto del negocio (respaldo del asistente para preguntas que no encajan en el catálogo).
 * Todo ya en palabras y pesos: el asistente lo puede decir tal cual, sin calcular nada.
 */
export function resumenNegocio(d: Datos, ahora: Date = new Date()) {
  const v = palabras(d.negocio.vocabulario);
  const $ = (c: number) => dinero(c, d.negocio.moneda);
  const hz = horario(d, ahora);
  const eq = equipo(d, ahora);
  const cl = clientes(d, ahora);
  const hoy = agenda(d, ahora).personas.flatMap((p) => p.citas.filter((c) => c.estado !== 'cancelada'));
  const manana = agenda(d, sumarDias(inicioDelDia(ahora), 1)).personas.flatMap((p) => p.citas.filter((c) => c.estado !== 'cancelada'));
  const top = serviciosMasVendidos(d, 'mes', ahora)[0];
  const md = mejorDia(d, undefined, ahora);
  const can = cancelaciones(d, 'semana', ahora);
  const tk = ticketPromedio(d, 'mes', ahora);
  return {
    negocio: d.negocio.nombre, giro: d.negocio.giro, dueno: d.negocio.dueno,
    ...(d.local ? { direccion: d.local.direccion, telefono_del_local: d.local.telefono } : {}),
    horario: `${diasAbiertos(hz.dias)}, de ${horas(hz.abre)} a ${horas(hz.cierra)}; cerrado: ${[0, 1, 2, 3, 4, 5, 6].filter((x) => !hz.dias.includes(x)).map((x) => DIAS_LARGOS[x]).join(', ') || 'ningún día'}${hz.distintos.length ? `; distinto: ${hz.distintos.map((x) => `${DIAS_LARGOS[x.dia]} de ${horas(x.abre)} a ${horas(x.cierra)}`).join(', ')}` : ''}`,
    abierto_ahora: hz.abierto_ahora,
    equipo: eq.map((p) => `${p.nombre} (${v.persona}): ${horas(p.entra)} a ${horas(p.sale)}; hace ${p.servicios.join(', ')}; este mes vendió ${$(p.ventas_mes)}`),
    servicios: d.servicios.map((s) => `${s.nombre}: ${$(s.precio_centavos)}, ${s.duracion_min} min`),
    ventas: {
      hoy: $(ventas(d, 'hoy', ahora).total), ayer: $(ventas(d, 'ayer', ahora).total), esta_semana: $(ventas(d, 'semana', ahora).total),
      semana_pasada: $(ventas(d, 'semana_pasada', ahora).total), este_mes: $(ventas(d, 'mes', ahora).total), mes_pasado: $(ventas(d, 'mes_pasado', ahora).total),
    },
    ticket_promedio_mes: $(tk.promedio),
    mas_vendio_mes: eq[0] ? `${eq[0].nombre} (${$(eq[0].ventas_mes)})` : '—',
    servicio_mas_vendido_mes: top ? `${top.nombre} (${top.veces} veces)` : '—',
    dia_mas_fuerte: `${DIAS_LARGOS[['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'].indexOf(md.mejor.etiqueta)] ?? md.mejor.etiqueta} (${$(md.mejor.valor)} en promedio)`,
    dia_mas_flojo: `${DIAS_LARGOS[['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'].indexOf(md.peor.etiqueta)] ?? md.peor.etiqueta} (${$(md.peor.valor)} en promedio)`,
    citas: { hoy: hoy.length, hoy_por_atender: hoy.filter((c) => new Date(c.inicio) > ahora).length, manana: manana.length },
    clientes: {
      registrados: d.clientes.length, activos_este_mes: cl.activos_mes, activos_mes_pasado: cl.activos_mes_anterior,
      mas_fiel: cl.frecuentes[0] ? `${cl.frecuentes[0].nombre} (${cl.frecuentes[0].visitas} visitas en 3 meses)` : '—',
      no_han_vuelto_en_un_mes: cl.no_han_vuelto.length, nuevos_esta_semana: clientesNuevos(d, inicioSemana(ahora), ahora).length,
    },
    cancelaciones_esta_semana: can.canceladas, no_vinieron_esta_semana: can.no_vinieron,
    lista_espera: d.espera.length,
    ...(d.finanzas ? { finanzas: finanzasParaVoz(d, ahora) } : {}),
  };
}

/** T-050 · Finanzas para el respaldo `datos_negocio`: gastos, utilidad, margen, punto de equilibrio, mes por mes. */
function finanzasParaVoz(d: Datos, ahora: Date) {
  const $ = (c: number) => dinero(c, d.negocio.moneda);
  const corto = (p: PeriodoFin) => {
    const x = finanzas(d, p, ahora);
    return { vendiste: $(x.ventas), gastaste: $(x.gastos), fijos: $(x.fijos), operacion: $(x.operacion), te_queda: $(x.utilidad), margen_neto: `${numero(x.margen ?? 0)}%`, gasto_mas_alto: x.mas_alto ? `${x.mas_alto.rubro} (${$(x.mas_alto.monto)})` : '—' };
  };
  const mes = finanzas(d, 'mes', ahora);
  const pasado = finanzas(d, 'mes_pasado', ahora);
  const pe = puntoEquilibrio(d, ahora);
  return {
    como_se_cuenta: 'gastos = lo pagado en el periodo; las comisiones del equipo y de la terminal salen de lo cobrado. Fijos: renta, comisiones, IMSS, contador, software, internet. Operación: luz, agua, gas, insumos, limpieza, mantenimiento, publicidad, terminal.',
    este_mes: corto('mes'), mes_pasado: corto('mes_pasado'), ultimos_30_dias: corto('ultimos_30'),
    gastos_este_mes: mes.por_rubro.map((g) => `${g.rubro}: ${$(g.monto)}`),
    gastos_mes_pasado: pasado.por_rubro.map((g) => `${g.rubro}: ${$(g.monto)}`),
    mes_por_mes: finanzasPorMes(d, ahora, 4).map((m) => `${m.etiqueta}${m.actual ? ' (en curso)' : ''}: vendiste ${$(m.ventas)}, gastaste ${$(m.gastos)}, quedaron ${$(m.utilidad)} (${numero(m.margen ?? 0)}%)`),
    punto_de_equilibrio: `${$(pe.mensual)} al mes (unos ${pe.servicios} servicios); este mes llevas ${$(pe.llevas_mes)}${pe.alcanzado ? ', ya cubierto' : `, faltan ${$(pe.falta)}`}`,
  };
}

const TONO: Record<Consulta, Tono> = {
  ventas_total: 'ventas', ventas_por: 'ventas', ventas_dia: 'ventas', citas_del_dia: 'agenda', huecos_libres: 'agenda', cancelaciones: 'alerta',
  clientes_frecuentes: 'clientes', no_han_vuelto: 'clientes', lista_espera: 'espera', fuera_de_catalogo: 'espera',
  servicios: 'ventas', equipo: 'agenda', horario: 'agenda', cliente: 'clientes', ticket_promedio: 'ventas', mejor_dia: 'ventas',
  servicio_top: 'ventas', proximas_citas: 'agenda', ocupacion: 'agenda', clientes_nuevos: 'clientes', resumen: 'ventas',
  gastos: 'ventas', margen: 'ventas', utilidad: 'ventas', resumen_negocio: 'ventas', equilibrio: 'ventas',
};

/** Camino completo (local): entender → responder → validar (R23). */
export function preguntar(pregunta: string, d: Datos, ahora: Date = new Date()): RespuestaCompleta {
  const r = responder(entender(pregunta, d, ahora), d, ahora);
  const ok = RespuestaCompletaEsquema.safeParse(r);
  if (!ok.success) {
    const v = palabras(d.negocio.vocabulario);
    return { tipo: 'lista', titulo: 'No pude contestar ahorita', frase: 'Prueba con una de estas:', datos: { filas: sugeridas(v).map((s) => ({ texto: s })) }, sugeridas: sugeridas(v) };
  }
  return r;
}
