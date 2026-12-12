/**
 * Voz gratis · paso 3: respuestas habladas con frases plantilla optimistas.
 * Cada respuesta es una lista de PIEZAS: frases fijas (se graban una vez con la voz IQUORA) + huecos
 * (números, horas, nombres, días, dinero, palabras del negocio). El reproductor (hablar.ts) las junta.
 * El guion completo para grabar está en specs/T-031/guion-voz.md (test/voz-guion.test.ts revisa que coincida).
 * Nunca se dice "huecos": la función se llama "Actualizar lista de espera".
 */
import type { Vocabulario } from '@deskathon/shared';
import { palabras } from '../palabras';
import type { Dia, Hora, IdIntencion, Intencion, Periodo } from './entender';
import { sinAcentos } from './normalizar';

/** Frases fijas: id → texto exacto a grabar. */
export const FIJAS = {
  // Arranques (tono optimista)
  va: '¡Va!', listo: '¡Listo!', claro: '¡Claro!', excelente: '¡Excelente!', anotado: '¡Anotado!', mira: 'Mira:',
  // Hoy
  hoy_tienes: 'Hoy tienes', hoy_sin_citas: 'Hoy todavía no tienes citas. ¡Buen momento para llenar la agenda!',
  la_siguiente_es: 'La siguiente es', llevas: 'Llevas', vendidos: 'vendidos.', y_faltan: 'Y te faltan', por_atender: 'por atender.',
  ahorita_hay: 'Ahorita hay', libres: 'libres.', esta_libre: 'está libre.', todo_lleno: '¡Ahorita está todo lleno! Qué buen ritmo.',
  sigue: 'Sigue', no_hay_mas: 'Ya no hay más citas hoy. ¡Buen trabajo!',
  // Citas
  cita: 'cita', citas: 'citas', una_cita: 'una cita', ninguna_cita: 'ninguna cita',
  tienes: 'tienes', tiene: 'tiene', esta_semana_tienes: 'Esta semana tienes', el_dia_mas_lleno_es: 'El día más lleno es',
  con: 'con', de: 'de', para: 'para', y: 'y',
  agende_a: 'Agendé a', a_que_hora: '¿A qué hora la agendo?', para_quien: '¿Para quién es la cita?',
  movi_la_cita_de: 'Moví la cita de', cual_muevo: '¿Cuál cita muevo?',
  cancele_la_cita_de: 'Cancelé la cita de', cancele_la_cita: 'Cancelé la cita',
  se_libero_un_lugar: '¡Se liberó un lugar', actualizo_la_lista: '¿Actualizo la lista de espera?',
  te_cancelaron: 'Te cancelaron', no_llegaron: 'y no llegaron', nadie_cancelo: '¡Nadie te ha cancelado! Vas muy bien.',
  en_la_lista_hay: 'En la lista de espera hay', la_primera_es: 'La primera es', lista_vacia: 'La lista de espera está vacía. ¡Todos tienen lugar!',
  anote_a: 'Anoté a', en_la_lista: 'en la lista de espera.', le_aviso_a: 'Le aviso a', que_hay_lugar: 'que se liberó un lugar.',
  lista_actualizada: 'Actualicé la lista de espera.', le_avise_a: 'Le avisé a',
  // Clientes
  aqui_esta: 'Aquí está', no_lo_encuentro: 'No lo encuentro, pero ya te muestro a los que se parecen.',
  caras_nuevas: 'caras nuevas', llegaron: 'Llegaron', sin_nuevos: 'Esta vez no llegó nadie nuevo. ¡Vamos por más!',
  quien_mas_viene_es: 'Quien más viene es', visitas: 'visitas.', hay: 'Hay', que_no_vienen: 'que no vienen desde hace un mes. ¿Les mandamos un saludo?',
  la_ultima_vez: 'La última vez,', se_hizo: 'se hizo', lo_anote_en_la_ficha_de: 'Lo anoté en la ficha de',
  // Ventas
  vendiste: 'vendiste', lleva: 'lleva', pesos: 'pesos', tu_mejor_dia_fue: 'Tu mejor día fue',
  quien_mas_vendio_fue: 'Quien más vendió fue', lo_que_mas_se_vende_es: 'Lo que más se vende es', ventas: 'ventas.',
  registre: 'Registré', cuanto_fue: '¿De cuánto fue?',
  // Finanzas (T-050)
  de_gastos: 'de gastos', tuviste: 'tuviste', en: 'en', el_gasto_mas_alto_es: 'El gasto más alto es', gastaste: 'gastaste',
  tu_margen_es: 'Tu margen es de', te_quedan: 'Te quedan', te_quedaron: 'Te quedaron', de_ganancia: 'de ganancia.', vas_abajo: 'Vas abajo por',
  // Equipo
  lleva_su_dia_al: 'lleva su día al', por_ciento: 'por ciento.', la_agenda_mas_llena_es_la_de: 'La agenda más llena es la de',
  no_viene: 'no viene', reviso_sus_citas: 'Reviso sus citas para moverlas.', entra: 'entra', y_sale: 'y sale',
  // Configuración
  aqui_configuracion: 'Aquí está tu configuración.', cuesta: 'cuesta',
  proximamente_conexiones: 'Próximamente podrás conectar WhatsApp e Instagram.',
  // Saludo al abrir el panel (Pendiente 10): quien nunca lo ha usado sabe qué es y qué pedirle.
  presentacion: 'Hola, soy tu asistente. Pregúntame por tu agenda, tus ventas o tu equipo, o pídeme que cambie algo.',
  // Generales
  aqui_lo_tienes: 'Aquí lo tienes.', no_entendi: 'Eso todavía no lo sé hacer. Aquí abajo te dejo ideas.',
  no_te_escuche: 'Uy, no te escuché bien. ¿Me lo repites?',
  // Periodos
  p_hoy: 'Hoy', p_ayer: 'Ayer', p_semana: 'Esta semana', p_semana_pasada: 'La semana pasada', p_semana_proxima: 'La próxima semana',
  p_fin_de_semana: 'Este fin de semana', p_quincena: 'Esta quincena', p_mes: 'Este mes', p_mes_pasado: 'El mes pasado',
  p_ultimo_mes: 'En el último mes',
} as const;
export type IdFija = keyof typeof FIJAS;

export type Pieza =
  | { t: 'f'; id: IdFija }
  | { t: 'n'; n: number; fem?: boolean }
  | { t: 'h'; h: number; m: number }
  | { t: 'nom'; nombre: string }
  | { t: 'dia'; dicho: string }
  | { t: 'd'; pesos: number }
  | { t: 'v'; palabra: string };

/** Lo que la escena sabe (datos reales del back). Todo opcional: sin datos, se contesta corto. */
export interface Hechos {
  total?: number;
  citas?: number;
  porAtender?: number;
  vendido?: number;
  siguiente?: { cliente: string; hora: Hora | string; persona?: string };
  libres?: number;
  personaLibre?: string;
  diaTop?: string;
  citasTop?: number;
  /** Para "se liberó un lugar a las 4 con Luis". */
  lugarLibre?: { hora: Hora | string; persona?: string };
  noVinieron?: number;
  primero?: string;
  avisado?: string;
  encontrado?: boolean;
  top?: { nombre: string; valor: number };
  ultimoServicio?: string;
  porcentaje?: number;
  entra?: Hora | string;
  sale?: Hora | string;
  /** T-044: precio del servicio por el que preguntó (pesos). */
  precio?: number;
  /** T-050: finanzas del periodo (pesos). `vendido` = ventas, `porcentaje` = margen neto, `top` = el gasto más alto. */
  gastado?: number;
  utilidad?: number;
  /** T-054: frase ya armada (configurar y registrar: "¿Cambio X de $150 a $180?", "Listo: …"). Gana a todo. */
  dicho?: string;
}

export interface Respuesta { piezas: Pieza[]; texto: string }

const f = (id: IdFija): Pieza => ({ t: 'f', id });
const nom = (nombre?: string): Pieza[] => (nombre ? [{ t: 'nom', nombre: nombre.split(/\s+/).slice(0, 2).join(' ') }] : []);
const hora = (x?: Hora | string): Pieza[] => {
  if (!x) return [];
  if (typeof x === 'string') { const [h, m] = x.split(':').map(Number); return [{ t: 'h', h: h ?? 0, m: m ?? 0 }]; }
  return [{ t: 'h', h: x.h, m: x.m }];
};
const dia = (d?: Dia | string): Pieza[] => (d ? [{ t: 'dia', dicho: typeof d === 'string' ? d : d.dicho }] : []);
const dinero = (pesos: number): Pieza => ({ t: 'd', pesos: Math.round(pesos) });
const cuenta = (n: number): Pieza[] => (n === 0 ? [f('ninguna_cita')] : n === 1 ? [f('una_cita')] : [{ t: 'n', n, fem: true }, f('citas')]);
const PERIODO: Record<Periodo, IdFija> = {
  hoy: 'p_hoy', ayer: 'p_ayer', semana: 'p_semana', semana_pasada: 'p_semana_pasada', semana_proxima: 'p_semana_proxima',
  fin_de_semana: 'p_fin_de_semana', quincena: 'p_quincena', mes: 'p_mes', mes_pasado: 'p_mes_pasado', ultimo_mes: 'p_ultimo_mes',
};
const PASADO = new Set<Periodo>(['ayer', 'semana_pasada', 'mes_pasado']);

function piezasDe(i: Intencion, x: Hechos, v: Vocabulario): Pieza[] {
  if (x.dicho) return [{ t: 'v', palabra: x.dicho }];
  const d = i.datos;
  const per = d.periodo ?? 'semana';
  switch (i.id as IdIntencion | 'no_entendi') {
    case 'hoy.resumen': {
      const n = x.citas ?? x.total;
      if (n === undefined) return [f('va'), f('aqui_lo_tienes')];
      if (n === 0) return [f('hoy_sin_citas')];
      return [f('va'), f('hoy_tienes'), ...cuenta(n),
        ...(x.siguiente ? [f('la_siguiente_es'), ...nom(x.siguiente.cliente), ...hora(x.siguiente.hora)] : []),
        ...(x.vendido !== undefined ? [f('llevas'), dinero(x.vendido), f('vendidos')] : []),
        ...(x.porAtender ? [f('y_faltan'), { t: 'n' as const, n: x.porAtender }, f('por_atender')] : [])];
    }
    case 'hoy.lugares':
      if (x.libres === undefined) return [f('va'), f('aqui_lo_tienes')];
      if (x.libres === 0) return [f('todo_lleno')];
      return [f('va'), f('ahorita_hay'), { t: 'n', n: x.libres }, { t: 'v', palabra: x.libres === 1 ? v.lugar : v.lugares }, f('libres'),
        ...(x.personaLibre ? [...nom(x.personaLibre), f('esta_libre')] : [])];
    case 'hoy.siguiente':
      if (!x.siguiente) return x.total === 0 ? [f('no_hay_mas')] : [f('va'), f('aqui_lo_tienes')];
      return [f('sigue'), ...nom(x.siguiente.cliente), ...hora(x.siguiente.hora), ...(x.siguiente.persona ? [f('con'), ...nom(x.siguiente.persona)] : [])];
    case 'citas.semana':
      if (d.dia && x.total !== undefined) return [f('mira'), ...dia(d.dia), f('tienes'), ...cuenta(x.total)];
      if (x.total === undefined) return [f('va'), f('aqui_lo_tienes')];
      return [f('va'), f('esta_semana_tienes'), ...cuenta(x.total),
        ...(x.diaTop ? [f('el_dia_mas_lleno_es'), ...dia(x.diaTop), ...(x.citasTop ? [f('con'), ...cuenta(x.citasTop)] : [])] : [])];
    case 'citas.dia':
      if (x.total === undefined) return [f('va'), f('aqui_lo_tienes')];
      return d.persona ? [f('va'), ...nom(d.persona), f('tiene'), ...cuenta(x.total), ...dia(d.dia)]
        : [f('va'), ...dia(d.dia ?? 'hoy'), f('tienes'), ...cuenta(x.total)];
    case 'citas.agendar':
      if (!d.cliente) return [f('para_quien')];
      if (!d.hora) return [f('a_que_hora')];
      return [f('listo'), f('agende_a'), ...nom(d.cliente), ...dia(d.dia), ...hora(d.hora), ...(d.persona ? [f('con'), ...nom(d.persona)] : [])];
    case 'citas.reagendar':
      if (!d.cliente && !d.horaAntes && !d.hora && !d.dia) return [f('cual_muevo')];
      return [f('listo'), f('movi_la_cita_de'), ...(d.cliente ? nom(d.cliente) : hora(d.horaAntes)), ...(d.dia ? [f('para'), ...dia(d.dia)] : []), ...hora(d.hora)];
    case 'citas.cancelaciones': {
      if (d.accion === 'cancelar') {
        const libre = x.lugarLibre ?? (d.hora ? { hora: d.hora, persona: d.persona } : undefined);
        return [f('listo'), ...(d.cliente ? [f('cancele_la_cita_de'), ...nom(d.cliente)] : [f('cancele_la_cita'), ...hora(d.hora)]),
          // La pregunta ("¿Se lo doy?") la hace el aviso de la lista de espera, que llega enseguida (T-038).
          ...(libre ? [f('se_libero_un_lugar'), ...hora(libre.hora), ...(libre.persona ? [f('con'), ...nom(libre.persona)] : [])] : [])];
      }
      if (x.total === undefined) return [f('va'), f('aqui_lo_tienes')];
      if (x.total === 0 && !x.noVinieron) return [f('nadie_cancelo')];
      return [f('mira'), ...(d.periodo ? [f(PERIODO[d.periodo])] : []), f('te_cancelaron'), ...cuenta(x.total),
        ...(x.noVinieron ? [f('no_llegaron'), { t: 'n' as const, n: x.noVinieron }] : [])];
    }
    case 'citas.espera':
      if (d.accion === 'anotar') return [f('listo'), f('anote_a'), ...nom(d.cliente), f('en_la_lista')];
      if (d.accion === 'avisar') return [f('va'), f('le_aviso_a'), ...nom(d.cliente ?? x.avisado), f('que_hay_lugar')];
      if (d.accion === 'actualizar') return [f('listo'), f('lista_actualizada'), ...(x.avisado ? [f('le_avise_a'), ...nom(x.avisado)] : [])];
      if (x.total === undefined) return [f('va'), f('aqui_lo_tienes')];
      if (x.total === 0) return [f('lista_vacia')];
      return [f('va'), f('en_la_lista_hay'), { t: 'n', n: x.total }, ...(x.primero ? [f('la_primera_es'), ...nom(x.primero)] : [])];
    case 'clientes.todos':
      if (d.cliente) return x.encontrado === false ? [f('no_lo_encuentro')] : [f('va'), f('aqui_esta'), ...nom(d.cliente)];
      if (x.total === undefined) return [f('va'), f('aqui_lo_tienes')];
      return [f('va'), f('tienes'), { t: 'n', n: x.total }, { t: 'v', palabra: x.total === 1 ? v.cliente : v.clientes }];
    case 'clientes.nuevos':
      if (x.total === undefined) return [f('va'), f('aqui_lo_tienes')];
      if (x.total === 0) return [f('sin_nuevos')];
      return [f('excelente'), ...(d.periodo ? [f(PERIODO[d.periodo])] : []), f('llegaron'), { t: 'n', n: x.total, fem: true }, f('caras_nuevas')];
    case 'clientes.frecuentes':
      if (x.top) return [f('va'), f('quien_mas_viene_es'), ...nom(x.top.nombre), f('con'), { t: 'n', n: x.top.valor, fem: true }, f('visitas')];
      if (x.total !== undefined) return [f('mira'), f('hay'), { t: 'n', n: x.total }, { t: 'v', palabra: x.total === 1 ? v.cliente : v.clientes }, f('que_no_vienen')];
      return [f('va'), f('aqui_lo_tienes')];
    case 'clientes.ficha':
      if (d.accion === 'anotar') return [f('listo'), f('lo_anote_en_la_ficha_de'), ...nom(d.cliente)];
      if (x.ultimoServicio) return [f('mira'), f('la_ultima_vez'), ...nom(d.cliente), f('se_hizo'), { t: 'v', palabra: x.ultimoServicio }];
      return [f('va'), f('aqui_esta'), ...nom(d.cliente)];
    case 'ventas.dia':
      if (d.finanzas) return piezasFinanzas(i, x);
      if (x.vendido === undefined) return [f('va'), f('aqui_lo_tienes')];
      return [f('va'), ...(d.dia && !d.periodo ? dia(d.dia) : [f(PERIODO[per])]), f(PASADO.has(per) || d.dia ? 'vendiste' : 'llevas'), dinero(x.vendido),
        ...(x.diaTop ? [f('tu_mejor_dia_fue'), ...dia(x.diaTop)] : [])];
    case 'ventas.persona':
      if (d.persona && x.vendido !== undefined) return [f('va'), f(PERIODO[per]), ...nom(d.persona), f('lleva'), dinero(x.vendido)];
      if (x.top) return [f('va'), f('quien_mas_vendio_fue'), ...nom(x.top.nombre), f('con'), dinero(x.top.valor)];
      return [f('va'), f('aqui_lo_tienes')];
    case 'ventas.servicio':
      if (x.top) return [f('va'), f('lo_que_mas_se_vende_es'), { t: 'v', palabra: x.top.nombre }, f('con'), { t: 'n', n: x.top.valor, fem: true }, f('ventas')];
      return [f('va'), f('aqui_lo_tienes')];
    case 'ventas.registrar': {
      const monto = d.monto ?? x.vendido;
      if (monto === undefined) return [f('cuanto_fue')];
      return [f('listo'), f('registre'), dinero(monto), ...(d.cliente ? [f('de'), ...nom(d.cliente)] : [])];
    }
    case 'equipo.ocupacion':
      if (x.porcentaje !== undefined && d.persona) return [f('va'), ...nom(d.persona), f('lleva_su_dia_al'), { t: 'n', n: Math.round(x.porcentaje) }, f('por_ciento')];
      if (x.top) return [f('va'), f('la_agenda_mas_llena_es_la_de'), ...nom(x.top.nombre), f('con'), { t: 'n', n: Math.round(x.top.valor) }, f('por_ciento')];
      return [f('va'), f('aqui_lo_tienes')];
    case 'equipo.horarios':
      if (d.accion === 'ausencia') return [f('anotado'), ...nom(d.persona), f('no_viene'), ...dia(d.dia), f('reviso_sus_citas')];
      if (d.persona && x.entra) return [f('va'), ...nom(d.persona), f('entra'), ...hora(x.entra), ...(x.sale ? [f('y_sale'), ...hora(x.sale)] : [])];
      return [f('va'), f('aqui_lo_tienes')];
    case 'config.inicio':
      if (d.opcion === 'conexiones') return [f('proximamente_conexiones')];
      // "¿Cuánto cuesta…?" con un servicio → su precio, de los datos (T-044).
      if (d.servicio && x.precio !== undefined) return [f('va'), { t: 'v', palabra: d.servicio }, f('cuesta'), dinero(x.precio)];
      return [f('va'), f('aqui_configuracion')];
    default:
      return [f('no_entendi')];
  }
}

/** T-050 · Gastos, margen, utilidad y "¿cómo va el negocio?" (van en la escena de ventas). */
function piezasFinanzas(i: Intencion, x: Hechos): Pieza[] {
  const d = i.datos;
  const per: Periodo = d.periodo ?? (d.finanzas === 'resumen' ? 'ultimo_mes' : 'mes');
  const pasado = PASADO.has(per);
  const P = f(PERIODO[per]);
  const queda = (u: number): Pieza[] => (u >= 0 ? [f(pasado ? 'te_quedaron' : 'te_quedan'), dinero(u), f('de_ganancia')] : [f('vas_abajo'), dinero(-u)]);
  switch (d.finanzas) {
    case 'gastos':
      if (x.gastado === undefined) return [f('va'), f('aqui_lo_tienes')];
      return [f('va'), P, f(pasado ? 'tuviste' : 'llevas'), dinero(x.gastado), f('de_gastos'),
        ...(d.rubro ? [f('en'), { t: 'v' as const, palabra: d.rubro }] : x.top ? [f('el_gasto_mas_alto_es'), { t: 'v' as const, palabra: x.top.nombre.toLocaleLowerCase('es-MX') }] : [])];
    case 'margen':
      if (x.porcentaje === undefined || x.utilidad === undefined) return [f('va'), f('aqui_lo_tienes')];
      if (x.utilidad < 0) return [f('mira'), P, f('vas_abajo'), dinero(-x.utilidad)];
      return [f('va'), P, f('tu_margen_es'), { t: 'n', n: Math.round(x.porcentaje) }, f('por_ciento'), ...queda(x.utilidad)];
    case 'utilidad':
      if (x.utilidad === undefined) return [f('va'), f('aqui_lo_tienes')];
      return [x.utilidad >= 0 ? f('va') : f('mira'), P, ...queda(x.utilidad)];
    case 'resumen':
    default:
      if (x.vendido === undefined || x.gastado === undefined || x.utilidad === undefined) return [f('va'), f('aqui_lo_tienes')];
      return [f('va'), P, f('vendiste'), dinero(x.vendido), f('y'), f('gastaste'), dinero(x.gastado), ...queda(x.utilidad)];
  }
}

// ── Texto (para la voz del navegador y para subtítulos) ────────────────────────────────────────────────────
export function horaHablada(h: number, m: number): string {
  const h12 = h % 12 || 12;
  const pre = h12 === 1 ? 'a la' : 'a las';
  const min = m === 0 ? '' : m === 30 ? ' y media' : m === 15 ? ' y cuarto' : `:${String(m).padStart(2, '0')}`;
  return `${pre} ${h12}${min}`;
}

function textoPieza(p: Pieza): string {
  switch (p.t) {
    case 'f': return FIJAS[p.id];
    case 'n': return p.fem && p.n % 10 === 1 && p.n % 100 !== 11 ? (p.n === 1 ? 'una' : `${p.n}`) : `${p.n}`;
    case 'h': return horaHablada(p.h, p.m);
    case 'nom': return p.nombre;
    case 'dia': return p.dicho;
    case 'd': return `${new Intl.NumberFormat('es-MX').format(p.pesos)} pesos`;
    case 'v': return p.palabra;
  }
}

export function juntar(piezas: Pieza[]): string {
  let s = '';
  const cerrar = () => {
    if (!s || /[.!?:,]$/.test(s)) return;
    s += (s.split('¡').length > s.split('!').length) ? '!' : '.';
  };
  let trasPeriodo = false;
  for (const p of piezas) {
    let t = textoPieza(p);
    // Una frase fija que empieza con mayúscula (o ¡ ¿) arranca oración nueva: cierra la anterior.
    // Excepto justo después de un periodo ("Esta semana llevas…").
    if (trasPeriodo && p.t === 'f') t = t[0]!.toLowerCase() + t.slice(1);
    else if (p.t === 'f' && /^[A-ZÁÉÍÓÚÑ¡¿]/.test(t)) cerrar();
    trasPeriodo = p.t === 'f' && p.id.startsWith('p_');
    s += !s || /^[.,:;!?]/.test(t) ? t : ` ${t}`;
  }
  cerrar();
  return s.replace(/\s+/g, ' ').trim();
}

/** Respuesta hablada para una intención entendida + lo que la escena sabe. */
export function responder(i: Intencion, hechos: Hechos = {}, vocabulario?: Partial<Vocabulario>): Respuesta {
  const piezas = piezasDe(i, hechos, palabras(vocabulario));
  return { piezas, texto: juntar(piezas) };
}

// ── Claves de los audios grabados ──────────────────────────────────────────────────────────────────────────
export const slug = (s: string) => sinAcentos(s.toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** n → claves de número: 1..99 "n-…", 100 "n-100" (cien), "c-100" (ciento), "c-200"…, "n-mil". Femenino: "n-1f", "n-21f"… */
export function clavesNumero(n: number, fem = false): string[] {
  if (n < 0 || !Number.isFinite(n)) return [`n-${n}`];
  if (n === 0) return ['n-0'];
  const out: string[] = [];
  const miles = Math.floor(n / 1000);
  const resto = n % 1000;
  if (miles) out.push(...(miles === 1 ? [] : clavesNumero(miles)), 'n-mil');
  const cientos = Math.floor(resto / 100);
  const dos = resto % 100;
  if (cientos) out.push(cientos === 1 && dos === 0 ? 'n-100' : `c-${cientos * 100}`);
  if (dos) out.push(fem && dos % 10 === 1 && dos !== 11 ? `n-${dos}f` : `n-${dos}`);
  return out;
}

export function clavesPieza(p: Pieza): string[] {
  switch (p.t) {
    case 'f': return [`f-${p.id}`];
    case 'n': return clavesNumero(p.n, p.fem);
    case 'h': return [`h-${p.h}-${String(p.m).padStart(2, '0')}`];
    case 'nom': return [`nom-${slug(p.nombre)}`];
    case 'dia': return [`dia-${slug(p.dicho)}`];
    case 'd': return [...clavesNumero(p.pesos), 'f-pesos'];
    case 'v': return [`v-${slug(p.palabra)}`];
  }
}
