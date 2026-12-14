/**
 * Voz gratis · entender(texto, contexto): frase → intenciones + datos. Pura, sin red, sin IA.
 * 1. normaliza (números y horas habladas a cifras)  2. cambia las palabras del giro por genéricas
 * 3. etiqueta servicios, horas, montos y nombres  4. parte la frase si trae dos órdenes ("cancela… y anota…")
 * 5. cada parte se compara con el catálogo (reglas con peso)  6. si nada pasa el umbral → "no_entendi" + 3 sugerencias.
 */
import type { Vocabulario } from '@deskathon/shared';
import { EJEMPLOS, INTENCIONES, PERDIDOS, PRIORIDAD, REGLAS, SUGERENCIAS_POR_SECCION, UMBRAL, type IdIntencion } from './catalogo';
import { distancia, normalizar } from './normalizar';

export type { IdIntencion } from './catalogo';

export interface Contexto {
  /** Nombres del equipo (las personas que atienden). */
  personas?: string[];
  /** Nombres de los clientes del negocio. */
  clientes?: string[];
  /** Nombres de los servicios. */
  servicios?: string[];
  vocabulario?: Partial<Vocabulario>;
  /** "Ahora" para calcular hoy/mañana/el viernes. Por defecto, new Date(). */
  ahora?: Date;
  /** Sección donde está el dueño (hoy, citas, clientes, ventas, equipo, config): cambia las sugerencias. */
  seccion?: string;
  /** T-054 · Hay un cambio esperando el sí ("¿Cambio el servicio X a $180?"): "sí" confirma y "no" lo descarta. */
  pendiente?: boolean;
  /** Voz que actúa · Un cambio a medias esperando un dato ("¿A cuánto lo dejo?"): la respuesta lo completa. */
  espera?: EsperaDato;
}

export interface Hora { h: number; m: number; texto: string }
export interface Dia { fecha: string; dicho: string }
export type Periodo = 'hoy' | 'ayer' | 'semana' | 'semana_pasada' | 'semana_proxima' | 'fin_de_semana' | 'quincena' | 'mes' | 'mes_pasado' | 'ultimo_mes';
export type OpcionConfig = 'negocio' | 'servicios' | 'equipo' | 'reservas' | 'alma' | 'conexiones' | 'plan';

export interface DatosIntencion {
  persona?: string;
  cliente?: string;
  servicio?: string;
  dia?: Dia;
  periodo?: Periodo;
  hora?: Hora;
  /** Al reagendar con dos horas ("la de las 3 a las 5"): la hora de antes; `hora` es la nueva. */
  horaAntes?: Hora;
  /** En pesos. */
  monto?: number;
  nota?: string;
  accion?: 'consultar' | 'cancelar' | 'anotar' | 'avisar' | 'actualizar' | 'ausencia'
    // T-054 · Configurar (config.inicio) y contestar el "¿lo cambio?".
    | 'precio' | 'duracion' | 'agregar_servicio' | 'quitar_servicio' | 'horario' | 'agregar_persona' | 'quitar_persona' | 'turno' | 'negocio'
    | 'confirmar' | 'descartar'
    // Voz que actúa · Día de descanso de una persona (`cerrado: true` = descansa ese día; false = vuelve a trabajarlo).
    | 'descanso';
  /** T-054 · Varios servicios en una venta ("X y Y"). */
  servicios?: string[];
  /** T-054 · Cómo pagó. */
  metodo?: 'efectivo' | 'tarjeta' | 'transferencia';
  /** T-054 · Duración en minutos (servicio nuevo o cambio de duración). */
  minutos?: number;
  /** T-054 · Día del horario (0 = domingo) o todos. */
  diaSemana?: number | 'todos';
  /** T-054 · Horario: abre/cierra (o entra/sale de una persona); `cerrado` = ese día no abre. */
  abre?: Hora;
  cierra?: Hora;
  cerrado?: boolean;
  /** T-054 · Nombre de algo nuevo (servicio o persona). */
  nombre?: string;
  /** T-054 · Dato de Mi negocio y su valor (tal cual lo dijo). */
  campo?: 'nombre' | 'direccion' | 'telefono';
  valor?: string;
  opcion?: OpcionConfig;
  /** true si el nombre no estaba en el negocio (cliente nuevo o mal oído). */
  nombreNuevo?: boolean;
  /** clientes.frecuentes: pregunta por los que dejaron de venir (no por el más fiel). */
  perdidos?: boolean;
  /**
   * T-050 · ventas.dia: la pregunta es de finanzas (no de ventas). Va en la escena de ventas con otros números:
   * gastos (por rubro o uno), margen neto, utilidad o "¿cómo va el negocio?".
   */
  finanzas?: 'gastos' | 'margen' | 'utilidad' | 'resumen';
  /** T-050 · Un gasto en particular, tal como se dijo ("luz", "renta"). */
  rubro?: string;
}

export interface Intencion {
  id: IdIntencion | 'no_entendi';
  datos: DatosIntencion;
  /** El pedazo de frase que dio esta intención. */
  frase: string;
  puntos: number;
}

export interface Entendido {
  ok: boolean;
  intenciones: Intencion[];
  /** 3 preguntas de ejemplo (siempre vienen; se muestran si ok = false). */
  sugerencias: string[];
  /** Frase normalizada y etiquetada (para depurar). */
  normal: string;
}

// ── Entidades ──────────────────────────────────────────────────────────────────────────────────────────────
type TipoEnt = 'c' | 'p' | 's' | 'h' | 'm';
interface Entidad { tipo: TipoEnt; valor: string; hora?: Hora; monto?: number; nuevo?: boolean; /** Lo que se dijo tal cual ("carlos"), aunque el nombre completo sea otro. */ dicho?: string }

const STOP = new Set(`a al la las el los lo le les un una uno unos unas de del en con para por que quien quienes cual como cuando cuanto cuanta cuantos cuantas
mi mis tu su sus me te se nos y e o u ya no si mas muy tambien luego despues ademas hoy manana ayer pasado antier semana mes dia dias hora horas
lunes martes miercoles jueves viernes sabado domingo cita citas lista espera venta ventas pago cobro favor porfa porfavor otra otro nueva nuevo
todos todas cliente clientes persona personas lugar lugares servicio servicios agenda tarde noche temprano ahorita ahora rato este esta esto eso esa ese
pm am punto media cuarto pesos nada algo alguien nadie gente vez veces ultima primera tiene tengo tuvo hay va vamos sigue siguiente proxima proximo
calendario configuracion plan negocio equipo frecuentes mejor peor sea quiere quiero necesita puede pueda ir venir viene vino ver dime dame pon ponle
anota anotale apunta apuntale agenda agendale aparta apartale busca buscame cobra cobrale avisa avisale registra registrale cancela cancelale mueve muevele
pasa pasale pasala llama llamale marca marcale ofrece ofrecele tambien solo nomas gusto todo toda nosotros ustedes ellos ella el ellos quien
bien mal hola oye bueno pues entonces sabes`.split(/\s+/));

const GENERICOS: [RegExp, string][] = [
  [/\b(?:empleados|trabajadores|chalanes|colaboradores|muchachos|chavos|chicos|chicas|muchachas)\b/g, 'personas'],
  [/\b(?:empleado|trabajador|chalan|colaborador)\b/g, 'persona'],
  [/\b(?:estaciones)\b/g, 'lugares'],
  [/\b(?:estacion)\b/g, 'lugar'],
  [/\bclientas\b/g, 'clientes'],
  [/\bclienta\b/g, 'cliente'],
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tokens = (s: string) => normalizar(s).split(' ').filter((w) => w && w !== ',' && w !== 'de' && w !== 'del' && w !== 'la' && w !== 'los');

function variantesVocab(v: Partial<Vocabulario> | undefined): [string, string][] {
  if (!v) return [];
  const out: [string, string][] = [];
  const add = (dicho: string | undefined, generico: string) => {
    const d = dicho ? normalizar(dicho) : '';
    if (!d || d === generico) return;
    out.push([d, generico]);
    if (/o$/.test(d)) out.push([d.replace(/o$/, 'a'), generico]);
    if (/os$/.test(d)) out.push([d.replace(/os$/, 'as'), generico]);
  };
  add(v.personas, 'personas'); add(v.persona, 'persona');
  add(v.lugares, 'lugares'); add(v.lugar, 'lugar');
  add(v.clientes, 'clientes'); add(v.cliente, 'cliente');
  add(v.servicios, 'servicios'); add(v.servicio, 'servicio');
  return out.sort((a, b) => b[0].length - a[0].length);
}

interface Clave { toks: string[]; nombre: string; tipo: 'c' | 'p'; fuerza: number }

function indiceNombres(ctx: Contexto): Clave[] {
  const claves: Clave[] = [];
  const meter = (nombre: string, tipo: 'c' | 'p') => {
    const t = tokens(nombre).filter((w) => !['don', 'dona', 'sr', 'sra', 'senor', 'senora'].includes(w));
    if (!t.length) return;
    claves.push({ toks: t, nombre, tipo, fuerza: 4 });
    if (t.length >= 2) claves.push({ toks: t.slice(0, 2), nombre, tipo, fuerza: 3 });
    if (t.length >= 3) claves.push({ toks: [t[0]!, t[t.length - 1]!], nombre, tipo, fuerza: 3 }, { toks: [t[0]!, t[2]!], nombre, tipo, fuerza: 3 });
    claves.push({ toks: [t[0]!], nombre, tipo, fuerza: 2 });
    for (const w of t.slice(1)) if (w.length >= 4 && !STOP.has(w)) claves.push({ toks: [w], nombre, tipo, fuerza: 1 });
  };
  for (const n of ctx.personas ?? []) meter(n, 'p');
  for (const n of ctx.clientes ?? []) meter(n, 'c');
  return claves.sort((a, b) => b.toks.length - a.toks.length || b.fuerza - a.fuerza);
}

const titulo = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

function horaDesde(h: number, m: number, mod?: string): Hora {
  let hh = h;
  if (mod === 'pm' || mod === 'tarde' || mod === 'noche') { if (hh < 12) hh += 12; }
  else if (mod === 'am' || mod === 'manana') { if (hh === 12) hh = 0; }
  else if (hh >= 1 && hh <= 7) hh += 12;
  return { h: hh, m, texto: `${hh}:${String(m).padStart(2, '0')}` };
}

const RE_DINERO_PISTA = /\b(?:registra|cobr|pag[oa]|pagaron|venta|dejo|propina)/;
/** T-054 · "Cambia el servicio X a 180", "agrega un servicio de mascarilla de 120": ahí el número es un precio. */
const RE_PRECIO_PISTA = /\b(?:precio|cuesta|cueste|vale|valga|sube|subele|baja|bajale|cambia|cambiale|ponle|deja|dejale|tarifa|agrega|agregale|alta|nuevo)\b/;

function etiquetar(texto: string, ctx: Contexto) {
  const ents: Entidad[] = [];
  const poner = (e: Entidad) => { ents.push(e); return `@${e.tipo}${ents.length - 1}`; };
  let t = normalizar(texto);

  for (const [re, g] of GENERICOS) t = t.replace(re, g);
  for (const [d, g] of variantesVocab(ctx.vocabulario)) t = t.replace(new RegExp(`\\b${esc(d)}\\b`, 'g'), g);

  // Servicios (el más largo primero, admite plural).
  const servicios = (ctx.servicios ?? []).map((s) => ({ s, n: normalizar(s) })).filter((x) => x.n).sort((a, b) => b.n.length - a.n.length);
  for (const { s, n } of servicios) {
    const re = new RegExp(`\\b${n.split(' ').map((w) => `${esc(w)}(?:e?s)?`).join(' ')}\\b`, 'g');
    t = t.replace(re, () => poner({ tipo: 's', valor: s }));
  }

  // Horas.
  t = t.replace(/\b(a las|a la|las|la|para las|para la|tipo|como a las|despues de las|antes de las|entre las) (\d{1,2})(?::(\d{2}))?(?: en punto)?(?: ?(am|pm)| de la (manana|tarde|noche))?\b/g,
    (todo, pre: string, h: string, m: string | undefined, ap?: string, dlm?: string) => {
      const hn = Number(h);
      if (hn > 23 || (m && Number(m) > 59)) return todo;
      return `${pre} ${poner({ tipo: 'h', valor: '', hora: horaDesde(hn, Number(m ?? 0), ap ?? dlm) })}`;
    });
  t = t.replace(/\b(\d{1,2}):(\d{2})(?: ?(am|pm)| de la (manana|tarde|noche))?\b/g, (todo, h: string, m: string, ap?: string, dlm?: string) =>
    Number(h) > 23 || Number(m) > 59 ? todo : poner({ tipo: 'h', valor: '', hora: horaDesde(Number(h), Number(m), ap ?? dlm) }));
  t = t.replace(/\b(\d{1,2}) (am|pm)\b/g, (_, h: string, ap: string) => poner({ tipo: 'h', valor: '', hora: horaDesde(Number(h), 0, ap) }));

  // Montos.
  t = t.replace(/\$(\d+)(?: pesos)?/g, (_, n: string) => poner({ tipo: 'm', valor: n, monto: Number(n) }));
  t = t.replace(/\b(\d+) (?:pesos|varos|baros|morlacos)\b/g, (_, n: string) => poner({ tipo: 'm', valor: n, monto: Number(n) }));
  if (RE_PRECIO_PISTA.test(t) && (/@s\d/.test(t) || /\bservicio/.test(t))) {
    t = t.replace(/(?<![@\w:])(\d{2,6})\b(?!:| ?min)/g, (todo, n: string) => (Number(n) >= 10 ? poner({ tipo: 'm', valor: n, monto: Number(n) }) : todo));
  }
  if (RE_DINERO_PISTA.test(t)) {
    t = t.replace(/\b(de|por|son|fueron|en|con) (\d{2,6})\b(?!:)/g, (todo, pre: string, n: string) =>
      Number(n) >= 20 ? `${pre} ${poner({ tipo: 'm', valor: n, monto: Number(n) })}` : todo);
    t = t.replace(/(?<![@\w])(\d{2,6})\b(?!:)/g, (todo, n: string) => (Number(n) >= 20 ? poner({ tipo: 'm', valor: n, monto: Number(n) }) : todo));
  }

  // Nombres conocidos (el más largo primero).
  const claves = indiceNombres(ctx);
  const palabras = t.split(' ');
  const out: string[] = [];
  for (let i = 0; i < palabras.length;) {
    const w = palabras[i]!;
    if (w.startsWith('@') || STOP.has(w) || /^\d/.test(w)) { out.push(w); i++; continue; }
    const previa = out[out.length - 1] ?? '';
    let mejor: Clave | undefined;
    let largo = 0;
    for (const k of claves) {
      if (largo > k.toks.length) break;
      if (k.toks.every((tk, j) => palabras[i + j] === tk)) {
        if (!mejor) { mejor = k; largo = k.toks.length; continue; }
        // Empate de largo: "con X" → persona; si no, gana la clave más fuerte; a igual fuerza, cliente.
        // "con X" → persona; "a X", "de X", "para X" → cliente; si no, gana la clave más fuerte (a igual fuerza, persona).
        const pesa = (c: Clave) => c.fuerza * 10
          + (previa === 'con' && c.tipo === 'p' ? 50 : 0)
          + (['a', 'de', 'para'].includes(previa) && c.tipo === 'c' ? 50 : 0)
          + (c.tipo === 'p' ? 1 : 0);
        if (pesa(k) > pesa(mejor)) mejor = k;
      }
    }
    if (!mejor && w.length >= 5) {
      const cerca = claves.find((k) => k.toks.length === 1 && k.fuerza >= 2 && k.toks[0]!.length >= 4 && distancia(k.toks[0]!, w) <= 1);
      if (cerca) { mejor = cerca; largo = 1; }
    }
    if (mejor) { out.push(poner({ tipo: mejor.tipo, valor: mejor.nombre, dicho: palabras.slice(i, i + largo).join(' ') })); i += largo; continue; }
    out.push(w); i++;
  }
  t = out.join(' ');

  // Nombres que no están en el negocio, solo en lugares donde va un nombre ("anota a Mario", "con Ana").
  const nuevo = (w: string) => w.length >= 3 && !STOP.has(w) && /^[a-z]+$/.test(w) && !/(?:ar|er|ir|ando|iendo|ado|ido|mente)$/.test(w);
  t = t.replace(/\bcon ([a-z]+)\b/g, (todo, w: string) => (nuevo(w) ? `con ${poner({ tipo: 'p', valor: titulo(w), nuevo: true, dicho: w })}` : todo));
  t = t.replace(/\b(agenda(?:le|me)?|anota(?:le)?|apunta(?:le)?|aparta(?:le)?|reserva(?:le)?|busca(?:me|le)?|cobra(?:le)?|avisa(?:le)?|avisale|llamale|marcale|ofrecele|registra(?:le)?|cancela(?:le)?|mueve(?:le)?|la de|el de|la cita de|ficha de|se hizo|vino|viene|para) (a )?([a-z]+)\b/g,
    (todo, pre: string, a: string | undefined, w: string) => (nuevo(w) ? `${pre} ${a ?? ''}${poner({ tipo: 'c', valor: titulo(w), nuevo: true, dicho: w })}` : todo));
  t = t.replace(/^([a-z]+) (?=ya (?:pago|llego|se fue)|prefiere|no vino|pago)/, (todo, w: string) => (nuevo(w) ? `${poner({ tipo: 'c', valor: titulo(w), nuevo: true, dicho: w })} ` : todo));
  return { t: t.replace(/\s+/g, ' ').trim(), ents };
}

/** Verbos en pasado: "¿cuánto vendí el lunes?" habla del lunes que ya pasó. */
const RE_PASADO = /\b(?:vendi|vendimos|vendio|se vendio|hice|hicimos|hizo|gane|ganamos|gano|saque|sacamos|cobre|cobramos|vino|vinieron|tuve|tuvimos|tuvo|cancelaron|cancelo|fue|estuvo|atendi|atendimos|atendio|entro|llego|llegaron|faltaron|falto|pago|pagaron)\b/;

// ── Días y periodos ────────────────────────────────────────────────────────────────────────────────────────
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const DIAS_BONITOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function masDias(base: Date, n: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + n);
  return d;
}

function extraerTiempo(seg: string, ahora: Date): { dia?: Dia; periodo?: Periodo } {
  const out: { dia?: Dia; periodo?: Periodo } = {};
  if (/\bsemana pasada\b|\bla otra semana\b/.test(seg)) out.periodo = 'semana_pasada';
  else if (/\b(?:proxima|siguiente) semana\b|\bsemana (?:que entra|que viene|proxima)\b/.test(seg)) out.periodo = 'semana_proxima';
  else if (/\bfin de semana\b|\bfinde\b/.test(seg)) out.periodo = 'fin_de_semana';
  else if (/\bsemana\b|\bsemanal\b/.test(seg)) out.periodo = 'semana';
  else if (/\bmes pasado\b/.test(seg)) out.periodo = 'mes_pasado';
  else if (/\bultimo mes\b|\bultimos (?:30|treinta) dias\b/.test(seg)) out.periodo = 'ultimo_mes';
  else if (/\bmes\b|\bmensual\b/.test(seg)) out.periodo = 'mes';
  else if (/\bquincena\b/.test(seg)) out.periodo = 'quincena';

  if (/\bpasado manana\b/.test(seg)) out.dia = { fecha: iso(masDias(ahora, 2)), dicho: 'pasado mañana' };
  else if (/(?<!\b(?:la|en la|por la|de la|esta|en las|las) )\bmanana\b/.test(seg)) out.dia = { fecha: iso(masDias(ahora, 1)), dicho: 'mañana' };
  else if (/\b(?:antier|anteayer|antes de ayer)\b/.test(seg)) out.dia = { fecha: iso(masDias(ahora, -2)), dicho: 'antier' };
  else if (/\bayer\b/.test(seg)) { out.dia = { fecha: iso(masDias(ahora, -1)), dicho: 'ayer' }; out.periodo ??= 'ayer'; }
  else if (/\b(?:hoy|ahorita|ahora|este dia)\b/.test(seg)) { out.dia = { fecha: iso(ahora), dicho: 'hoy' }; out.periodo ??= 'hoy'; }
  else {
    const m = seg.match(/\b(?:(proximo|este|el otro) )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?: (que viene|que entra|pasado))?\b/);
    if (m) {
      const objetivo = DIAS.indexOf(m[2]!);
      let n = (objetivo - ahora.getDay() + 7) % 7;
      if (m[3] === 'pasado' || (RE_PASADO.test(seg) && !m[1] && !m[3])) n = n === 0 ? -7 : n - 7;
      else if ((m[1] === 'proximo' || m[1] === 'el otro' || m[3]) && n === 0) n = 7;
      out.dia = { fecha: iso(masDias(ahora, n)), dicho: `el ${DIAS_BONITOS[objetivo]}` };
    }
  }
  return out;
}

// ── Finanzas (T-050) ───────────────────────────────────────────────────────────────────────────────────────
const RE_FIN_RESUMEN = /\bcomo (?:va|esta|anda|vamos con) (?:el|mi) negocio\b|\bfinanzas\b|\bnumeros del negocio\b|\bestado de resultados\b/;
const RE_FIN_MARGEN = /\bmargen\b|\brentab/;
const RE_FIN_GASTOS = /\bgast(?:e|o|os|amos|aste|ado|ar)\b|\begresos?\b|\bpague (?:de|en|por)\b|\ben que se (?:me )?(?:va|fue) (?:el dinero|la lana)\b/;
const RE_FIN_UTILIDAD = /\butilidad\b|\bganancias?\b|\b(?:me|nos) (?:queda|quedan|quedo|quedaron)\b|\b(?:neto|neta)\b|\ben limpio\b|\blimpi[oa]s?\b/;
const RE_QUEDA = /\b(?:me|nos) (?:queda|quedan)\b/;
const RE_AGENDA = /\b(?:lugar(?:es)?|huecos?|espacios?|libres?|tiempo|horas?|citas?|turnos?|pendientes?|atender|clientes?|gente|personas|disponib\w*)\b|@[hcsp]\d/;
const RE_DINERO = /\b(?:dinero|lana|pesos|ganancias?|utilidad|limpio|neto|despues de gastos)\b|@m\d/;
const RUBROS = /\b(luz|renta|agua|gas|internet|telefono|contador|insumos|navajas|cera|shampoo|toallas|limpieza|mantenimiento|publicidad|anuncios|redes|comisiones|sueldos|nomina|imss|terminal|software|suscripciones)\b/;

/** "¿Cuál es mi margen?", "¿cuánto gasté en luz?", "¿cómo va el negocio?" → finanzas (en la escena de ventas). */
function finanzasDe(seg: string): Pick<DatosIntencion, 'finanzas' | 'rubro'> | undefined {
  const rubro = seg.match(RUBROS)?.[1];
  const conRubro = rubro ? { rubro } : {};
  if (RE_FIN_MARGEN.test(seg)) return { finanzas: 'margen' };
  if (RE_FIN_RESUMEN.test(seg)) return { finanzas: 'resumen' };
  if (RE_FIN_GASTOS.test(seg) || (rubro && /\b(?:cuanto|que tanto) (?:pague|pagamos|pago|me cuesta|nos cuesta|me sale|se fue)\b/.test(seg))) return { finanzas: 'gastos', ...conRubro };
  // Pendiente 9 · "¿cuántos lugares me quedan?", "¿qué citas me quedan?": es la agenda, no la utilidad.
  if (RE_FIN_UTILIDAD.test(seg) && !(RE_QUEDA.test(seg) && RE_AGENDA.test(seg) && !RE_DINERO.test(seg))) return { finanzas: 'utilidad' };
  return undefined;
}

// ── Puntuación ─────────────────────────────────────────────────────────────────────────────────────────────
interface Puntaje { id: IdIntencion; puntos: number }

function puntuar(seg: string): Puntaje[] {
  return INTENCIONES.map((id) => ({ id, puntos: REGLAS[id].reduce((s, [re, w]) => s + (re.test(seg) ? w : 0), 0) }))
    .sort((a, b) => b.puntos - a.puntos || PRIORIDAD.indexOf(a.id) - PRIORIDAD.indexOf(b.id));
}

const RELLENO = /\b(?:a|al|la|las|el|los|de|del|y|e|con|para|que|tambien|igual|lo mismo|otra|otro|cita|la cita|ahora|mejor|porfa|por favor|nomas|solo)\b/g;
function soloEntidades(seg: string): boolean {
  return /@[cpshm]\d/.test(seg) && seg.replace(/@[cpshm]\d+/g, ' ').replace(RELLENO, ' ').replace(/[ ,]/g, '') === '';
}
function tieneEntidad(seg: string): boolean {
  return /@[cpshm]\d/.test(seg);
}
function vale(seg: string): boolean {
  if (soloEntidades(seg)) return false;
  return puntuar(seg)[0]!.puntos >= UMBRAL;
}

const CONECTOR = /\s(?:,\s)?(?:y luego|y despues|y tambien|y ademas|y de paso|y|e|luego|despues|ademas|tambien|,)\s/g;

function partir(t: string): string[] {
  for (const p of t.matchAll(CONECTOR)) {
    const izq = t.slice(0, p.index).trim().replace(/[ ,]+$/, '');
    const der = t.slice(p.index! + p[0].length).trim().replace(/^[ ,]+/, '');
    if (!izq || !der) continue;
    const a = vale(izq);
    const b = vale(der);
    if ((a || b) && (a || tieneEntidad(izq)) && (b || tieneEntidad(der))) return [izq, ...partir(der)];
  }
  return [t];
}

// ── Datos de una parte ─────────────────────────────────────────────────────────────────────────────────────
function datosDe(seg: string, ents: Entidad[], ahora: Date): DatosIntencion {
  const d: DatosIntencion = {};
  for (const m of seg.matchAll(/@([cpshm])(\d+)/g)) {
    const e = ents[Number(m[2])]!;
    if (e.tipo === 'c' && !d.cliente) { d.cliente = e.valor; if (e.nuevo) d.nombreNuevo = true; }
    if (e.tipo === 'p' && !d.persona) { d.persona = e.valor; if (e.nuevo) d.nombreNuevo = true; }
    if (e.tipo === 's' && !d.servicio) d.servicio = e.valor;
    if (e.tipo === 'h' && !d.hora) d.hora = e.hora;
    if (e.tipo === 'm' && d.monto === undefined) d.monto = e.monto;
  }
  Object.assign(d, extraerTiempo(seg, ahora));
  return d;
}

function devolverNombres(seg: string, ents: Entidad[]): string {
  return seg.replace(/@([cpshm])(\d+)/g, (_, _t, i: string) => {
    const e = ents[Number(i)]!;
    if (e.tipo === 'h') return e.hora!.texto;
    if (e.tipo === 'm') return `$${e.valor}`;
    return e.valor;
  }).replace(/\s+,/g, ',').trim();
}

function completarAccion(id: IdIntencion, seg: string, d: DatosIntencion, ents: Entidad[]) {
  if (id === 'citas.reagendar') {
    const horas = [...seg.matchAll(/@h(\d+)/g)].map((m) => ents[Number(m[1])]!.hora!);
    if (horas.length >= 2) { d.horaAntes = horas[0]; d.hora = horas[horas.length - 1]; }
  }
  if (id === 'citas.cancelaciones') d.accion = /\b(?:cancela(?:le|la|r|las)?|quita|quitale|borra|borrale|elimina|tumba|anula)\b|\bya no (?:va a venir|viene|puede venir)\b/.test(seg) && !/\bcuant|\bquien/.test(seg) ? 'cancelar' : 'consultar';
  if (id === 'citas.espera') d.accion = /\bactualiza/.test(seg) ? 'actualizar' : /\b(?:anota|apunta|agrega)/.test(seg) ? 'anotar' : /\b(?:pasale|dale|daselo|pasaselo) (?:el|ese) lugar/.test(seg) ? 'avisar' : /\b(?:avisa|llama|marca|ofrece|escribe)/.test(seg) ? 'avisar' : 'consultar';
  if (id === 'equipo.horarios' && /\bno (?:viene|va a venir|trabaja|va a trabajar|puede|va a estar|esta|llega)\b|descans|vacacion|dia libre|permiso|incapacidad/.test(seg)) d.accion = 'ausencia';
  if (id === 'clientes.frecuentes' && PERDIDOS.test(seg)) d.perdidos = true;
  if (id === 'ventas.dia') Object.assign(d, finanzasDe(seg) ?? {});
  if (id === 'clientes.ficha') {
    const nota = seg.match(/\b(?:anota|apunta)(?:le|me)? que (.+)$/) ?? seg.match(/(@c\d+ (?:prefiere|le gusta|es alergic).+)$/);
    if (nota) { d.nota = devolverNombres(nota[1]!, ents); d.accion = 'anotar'; }
  }
  if (id === 'ventas.registrar') {
    const servicios = [...seg.matchAll(/@s(\d+)/g)].map((m) => ents[Number(m[1])]!.valor);
    if (servicios.length > 1) d.servicios = [...new Set(servicios)];
    const metodo = seg.match(/\b(efectivo|tarjeta|transferencia|transfer)\b/)?.[1];
    if (metodo) d.metodo = metodo === 'transfer' ? 'transferencia' : (metodo as DatosIntencion['metodo']);
  }
  if (id === 'config.inicio') Object.assign(d, accionConfig(seg, d, ents));
  if (id === 'config.inicio' && !d.accion) {
    if (/conexion|conect|whatsapp|instagram|facebook|messenger|redes sociales|google/.test(seg)) d.opcion = 'conexiones';
    else if (/\bplan\b|suscripcion|mensualidad|\bpro\b/.test(seg)) d.opcion = 'plan';
    else if (/pagina de reservas|liga|link|enlace|\bqr\b/.test(seg)) d.opcion = 'reservas';
    else if (/\balma\b/.test(seg)) d.opcion = 'alma';
    else if (/precio|tarifa|costo|servicio/.test(seg)) d.opcion = 'servicios';
    else if (/\bpersonas?\b|equipo/.test(seg)) d.opcion = 'equipo';
    else if (/negocio|direccion|lugares|horario|abrimos|abro|abren|cerramos|cierro|cierran/.test(seg)) d.opcion = 'negocio';
  }
}

// ── Configurar (T-054) ─────────────────────────────────────────────────────────────────────────────────────
const DIA_RE = /\b(?:los |el |cada )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?\b/;
const VERBO_ALTA = '(?:agrega|agregale|agregar|anade|crea|da de alta|dar de alta|suma|mete|contrata|contrate|contratamos)';

/** "9", "9:30" o una hora ya etiquetada (@h) → Hora. Con `abre`: es la de cierre ("de 9 a 3" → 15:00). */
function horaDicha(x: string, ents: Entidad[], abre?: Hora): Hora | undefined {
  const e = x.match(/^@h(\d+)$/);
  if (e) return ents[Number(e[1])]?.hora;
  const m = x.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return undefined;
  let h = Number(m[1]);
  const mm = Number(m[2] ?? 0);
  if (h > 23 || mm > 59) return undefined;
  if (abre) { if (h <= abre.h && h < 12) h += 12; } else if (h <= 5) h += 12;
  return { h, m: mm, texto: `${h}:${String(mm).padStart(2, '0')}` };
}

const H1 = '(@h\\d+|\\d{1,2}(?::\\d{2})?)';
const RE_RANGO = new RegExp(`(?:\\b(?:de|desde|entre|abro a|abre a|entra a|a|para)|^)(?: las?)? ${H1}(?: (?:am|pm|de la manana|de la tarde))? (?:a|y|hasta)(?: las?)? ${H1}(?!:)`);

function rango(seg: string, ents: Entidad[]): { abre?: Hora; cierra?: Hora } {
  const m = seg.match(RE_RANGO);
  if (!m) return {};
  const abre = horaDicha(m[1]!, ents);
  const cierra = abre ? horaDicha(m[2]!, ents, abre) : undefined;
  return abre && cierra ? { abre, cierra } : {};
}

const RE_ALTA_SERVICIO = new RegExp(`\\b${VERBO_ALTA}(?:le)? (?:un |el |otro |nuevo |una )*servicios? (?:nuevo )?(?:de |que se llama |llamado )?(.+?)(?= (?:a|de|en|por|que cuesta|cuesta|con precio de|que dura|dura|y dura|y cuesta) (?:@m|\\d)| (?:@m|\\d)|,|$)`);
const RE_ALTA_PERSONA = new RegExp(`\\b${VERBO_ALTA}(?:le)? (?:a )?(?:una? )?(?:persona |nuev[oa] )*(?:que se llama |llamad[oa] )?(@[cp]\\d+|[a-z]+)`);
const VERBOS_PRECIO = /\b(?:precio|cuesta|cueste|vale|valga|sube|subele|baja|bajale|cambia|cambiale|pon|ponle|deja|dejale|actualiza|ajusta|modifica|ahora)\b/;
const VERBOS_HORARIO = /\b(?:horario|abro|abrimos|abre|abrir|cierro|cerramos|cerrar|cerrado|no abro|no abrimos|no trabajamos|descansamos)\b/;
const VERBOS_CERRAR = /\b(?:cierro|cerramos|cerrado|cerrar|no abro|no abrimos|no trabajamos|descansamos)\b/;

function accionConfig(seg: string, d: DatosIntencion, ents: Entidad[]): Partial<DatosIntencion> {
  const minutos = Number(seg.match(/\b(\d{1,3}) ?min(?:utos?)?\b/)?.[1] ?? NaN);
  const conMin = Number.isFinite(minutos) ? { minutos } : {};
  // Agregar un servicio: el nombre es lo que sigue a "servicio (de)".
  const alta = seg.match(RE_ALTA_SERVICIO);
  if (alta?.[1] && !/^@m/.test(alta[1])) {
    const nombre = devolverNombres(alta[1], ents).replace(/\b(?:a|de|en|por)$/, '').trim();
    return { accion: 'agregar_servicio', nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), ...conMin };
  }
  if (d.servicio && /\b(?:dura|duracion|tarda)\b/.test(seg) && Number.isFinite(minutos)) return { accion: 'duracion', minutos };
  if (d.servicio && d.monto !== undefined && VERBOS_PRECIO.test(seg)) return { accion: 'precio' };
  // Voz que actúa · "Sube el precio de <servicio>" (sin cifra): es un cambio; se pregunta a cuánto.
  if (d.servicio && /\b(?:sube|subele|baja|bajale|cambia|cambiale|actualiza|ajusta|modifica)\b/.test(seg) && /\b(?:precio|cuesta|tarifa|costo)\b/.test(seg)) return { accion: 'precio' };
  if (d.servicio && (/^(?!.*\bcita).*\b(?:quita|quitale|borra|elimina|da de baja)\b/.test(seg) || /\bya no (?:ofrezco|hago|damos|hacemos|vendo)\b/.test(seg))) return { accion: 'quitar_servicio' };
  // Equipo.
  if (/@p\d/.test(seg) && (/\b(?:quita|quitale|saca|da de baja|borra|elimina|despide|despedi|corre|corri)\b/.test(seg) || /\bya no trabaja (?:aqui|con nosotros|conmigo)\b/.test(seg))) return { accion: 'quitar_persona' };
  const nueva = seg.match(RE_ALTA_PERSONA);
  if (nueva && /\b(?:al equipo|como persona|de persona|persona nuev|nuev[oa] persona|contrat)/.test(seg) && !['al', 'el', 'la', 'equipo', 'persona'].includes(nueva[1]!)) {
    const e = nueva[1]!.match(/^@[cp](\d+)$/);
    const nombre = e ? ents[Number(e[1])]!.valor.split(' ')[0]! : nueva[1]!.charAt(0).toUpperCase() + nueva[1]!.slice(1);
    return { accion: 'agregar_persona', nombre, ...rango(seg, ents) };
  }
  // Horario del negocio por día.
  const r = rango(seg, ents);
  const dia = seg.match(DIA_RE)?.[1];
  const diaSemana = dia ? DIAS.indexOf(dia) : /\b(?:todos los dias|diario|entre semana|siempre)\b/.test(seg) ? ('todos' as const) : undefined;
  // Pendiente 9 · "¿A qué hora abrimos el sábado?" es una pregunta, no un cambio de horario.
  const pregunta = !r.abre && /\b(?:a que hora|que dias|cuando|que horario|cual es el horario)\b/.test(seg);
  if (!/@p\d/.test(seg) && !pregunta && (r.abre || diaSemana !== undefined) && VERBOS_HORARIO.test(seg)) {
    const cerrado = !r.abre && VERBOS_CERRAR.test(seg);
    return { accion: 'horario', ...(diaSemana !== undefined ? { diaSemana } : {}), ...r, ...(cerrado ? { cerrado: true } : {}) };
  }
  // Mi negocio.
  const campo = /\btelefono\b/.test(seg) ? 'telefono' as const : /\bdireccion\b/.test(seg) ? 'direccion' as const
    : /\b(?:nombre del negocio|(?:el|mi) negocio (?:ahora )?se llama|se llama el negocio)\b/.test(seg) ? 'nombre' as const : undefined;
  if (campo && /\b(?:a|es|por|sera|ahora es|se llama|cambia|cambiale|pon|ponle)\b/.test(seg)) return { accion: 'negocio', campo };
  return {};
}

/** El valor tal cual se dijo (con mayúsculas y acentos): "el teléfono es…", "la dirección es…", "el negocio se llama…". */
function valorNegocio(texto: string): string | undefined {
  const m = texto.match(/(?:tel[eé]fono|direcci[oó]n|nombre del negocio|se llama)(?:\s+(?:del negocio|de mi negocio|del local))?\s*(?:\ba\b|\bes\b|\bpor\b|ser[aá]|ahora es|:|=)?\s+(.+?)\s*[.!?]*$/i);
  return m?.[1]?.replace(/^(?:a|es|por)\s+/i, '').trim() || undefined;
}

const RE_SI = /^(?:si|sip|simon|claro|dale|va|sale|ok|okay|okey|confirmo|confirmado|hazlo|hazle|adelante|andale|orale|correcto|asi es|de acuerdo|perfecto|exacto|eso|esta bien|me parece|por favor|afirmativo|ya|listo|cambialo|guardalo|guarda|registralo|agregalo|agregala|quitalo|quitala|cierralo|daselo|dale el lugar|aprueba|aprobado)\b/;
const RE_NO = /^(?:no|nel|nop|nope|mejor no|cancela|cancelalo|olvidalo|dejalo|asi dejalo|deja asi|ninguno|espera|todavia no|aun no|nada)\b/;

/**
 * Voz que actúa (14 dic) · ¿La frase corta es un "sí" o un "no"? (lo mismo que picar el botón de Sí o de No).
 * Solo frases cortas: "sí, guárdalo", "órale", "no, déjalo así". null = no es una respuesta de sí o no.
 */
export function siONo(texto: string): 'si' | 'no' | null {
  const n = normalizar(texto ?? '').replace(/[,.!?¡¿]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.split(' ').length > 6) return null;
  if (RE_NO.test(n)) return 'no';
  if (RE_SI.test(n) && !/\bno\b/.test(n)) return 'si';
  return null;
}

// ── Voz que actúa: órdenes de configuración dichas como sea (14 dic) ──────────────────────────────────────────
// "Cambia el horario de Carlos a 10 a 6", "Beto no trabaja el lunes", "Abre los sábados hasta las 3",
// "Quita a Luis del equipo". Se revisan ANTES del catálogo (que las confundía con consultas o cancelaciones).

/** Qué dato falta para completar un cambio (lo que el asistente pregunta y la respuesta llena). */
export type FaltaDato = 'monto' | 'minutos' | 'horas' | 'persona' | 'servicio' | 'dia' | 'nombre' | 'valor';
/** Un cambio a medias: lo que ya se dijo y el dato que falta. `corrige` = ya hay un "¿lo guardo?" y la respuesta lo corrige. */
export interface EsperaDato { datos: DatosIntencion; falta: FaltaDato; corrige?: boolean; /** Lo que se le preguntó al dueño. */ pregunta?: string }

const RE_PREGUNTA_CONF = /\b(?:a que hora|que dias?|cuando|que horario|cual es|cuales son|quien|quienes|cuanto|cuantos|cuantas|como)\b/;
const RE_QUITAR = /\b(?:quita|quitale|quitar|saca|sacale|sacar|da de baja|dar de baja|dale de baja|borra|elimina|despide|despedi|corre|corri)\b/;
const RE_DEL_EQUIPO = /\b(?:del|de mi|de el|de nuestro) (?:equipo|personal|staff)\b|\bya no trabaja (?:aqui|con nosotros|conmigo)\b/;
const RE_NO_TRABAJA = /\b(?:no trabaja|no va a trabajar|no labora|descansa|descansara|su dia (?:libre|de descanso)|libra|no viene los|no va a venir los)\b/;
const RE_SI_TRABAJA = /\b(?:si|ya|tambien|ahora|vuelve a|que) trabaj\w*\b|\bya no descansa\b/;
const RE_TURNO = /\b(?:horario|turno|entra|entrada|sale|salida|trabaja|se va|empieza|termina)\b/;
const RE_CAMBIO = /\b(?:cambia|cambiale|cambiar|mueve|muevele|modifica|ajusta|pon|ponle|deja|dejale|actualiza)\b/;
const RE_NEGOCIO_HORA = /\b(?:abre|abro|abrimos|abrir|abren|cierra|cierro|cerramos|cerrar|cierran|horario|cerrado|no abro|no abrimos|no trabajamos|descansamos)\b/;
const RE_NO_ES_HORARIO = /\b(?:agenda|citas?|calendario|configuracion|pantalla|ventas|lista|seccion|vista|liga|pagina|ficha)\b/;
const HORA_ENT = '(@h\\d+|\\d{1,2}(?::\\d{2})?)';
const CLAVES_HORA = '(?:hasta|desde|sale|salida|cierra|cierro|cerramos|cierran|cerrar|entra|entrada|abre|abro|abrimos|abren|abrir|termina|empieza|se)';
/** El nombre como se escribió ("Toño", con su ñ) a partir de la palabra ya normalizada ("tono"). */
function comoSeDijo(texto: string, nombre: string): string {
  const buscado = normalizar(nombre);
  const w = (texto ?? '').split(/[\s,.;:!?¡¿]+/).find((x) => x && normalizar(x) === buscado);
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : nombre;
}
const NOMBRE_SOLO = /^(?:a |con |de |el |la )?([a-z]{3,})$/;

/** El nombre que se dijo (de alguien del equipo o no): primero las entidades, luego "horario de X", "quita a X"… */
function quienDe(t: string, ents: Entidad[], equipo: string[] = []): { persona?: string; nombre?: string } | undefined {
  const m = t.match(/@([pc])(\d+)/);
  if (m) {
    const e = ents[Number(m[2])]!;
    const nombre = titulo(e.dicho ?? e.valor.split(' ')[0]!.toLowerCase());
    if (e.tipo === 'p' && !e.nuevo) return { persona: e.valor, nombre };
    // "de Carlos" se etiquetó como el cliente Juan Carlos, pero en el equipo hay un Carlos: en Configuración es él.
    const delEquipo = equipo.find((p) => normalizar(p).split(' ')[0] === normalizar(nombre).split(' ')[0]);
    return delEquipo ? { persona: delEquipo, nombre } : { nombre };
  }
  const suelto = t.match(/\b(?:horario de|turno de|quita a|quitale a|saca a|da de baja a|despide a|corre a)\s+([a-z]+)\b/)?.[1]
    ?? t.match(/^([a-z]+) (?=no trabaja|descansa|entra|sale|trabaja|ya no trabaja)/)?.[1];
  if (suelto && suelto.length >= 3 && !STOP.has(suelto)) return { nombre: titulo(suelto) };
  return undefined;
}

/** Una hora sola dicha después de ciertas palabras ("hasta las 3", "entra a las 11"). */
function horaTras(t: string, palabras: string, ents: Entidad[]): Hora | undefined {
  // Las palabras de en medio no pueden ser de la otra hora ("abre los sábados HASTA las 3" no es la de abrir).
  const m = t.match(new RegExp(`\\b(?:${palabras})\\b(?: (?!${CLAVES_HORA}\\b)[a-z]+){0,3}? (?:a las?|las?|a)? ?${HORA_ENT}`));
  return m ? horaDicha(m[1]!, ents) : undefined;
}

/** La orden de configuración de la frase (o nada). Pura: los nombres y las horas ya vienen etiquetados. */
function ordenConfig(t: string, ents: Entidad[], equipo: string[] = []): DatosIntencion | undefined {
  if (/@s\d|\bcitas?\b/.test(t)) return undefined;
  const quien = quienDe(t, ents, equipo);
  const diaTxt = t.match(DIA_RE)?.[1];
  const dia = diaTxt ? DIAS.indexOf(diaTxt) : undefined;
  const r = rango(t, ents);
  const pregunta = RE_PREGUNTA_CONF.test(t) && !RE_CAMBIO.test(t);
  const persona = quien ? { ...(quien.persona ? { persona: quien.persona } : {}), ...(quien.nombre ? { nombre: quien.nombre } : {}) } : {};

  // Quitar a alguien del equipo ("Quita a Luis del equipo"): aunque se llame como un cliente, es del equipo.
  if (quien && RE_QUITAR.test(t) && (quien.persona || RE_DEL_EQUIPO.test(t))) return { accion: 'quitar_persona', ...persona };
  if (quien && /\bya no trabaja (?:aqui|con nosotros|conmigo)\b/.test(t)) return { accion: 'quitar_persona', ...persona };

  // Día de descanso de una persona ("Beto no trabaja el lunes", "Memo descansa los domingos").
  if (quien && dia !== undefined && !pregunta) {
    if (RE_NO_TRABAJA.test(t)) return { accion: 'descanso', ...persona, diaSemana: dia, cerrado: true };
    if (RE_SI_TRABAJA.test(t) && !/\bno trabaj/.test(t)) return { accion: 'descanso', ...persona, diaSemana: dia, cerrado: false };
  }

  // Turno de una persona ("Cambia el horario de Carlos a 10 a 6", "Memo entra a las 11").
  if (quien && RE_TURNO.test(t) && !pregunta) {
    const abre = r.abre ?? horaTras(t, 'entra|entrada|empieza|desde', ents);
    const cierra = r.cierra ?? horaTras(t, 'sale|salida|se va|termina|hasta', ents);
    if (abre || cierra) return { accion: 'turno', ...persona, ...(abre ? { abre } : {}), ...(cierra ? { cierra } : {}) };
    if (RE_CAMBIO.test(t) && /\b(?:horario|turno)\b/.test(t)) return { accion: 'turno', ...persona };
  }

  // Horario del negocio ("Abre los sábados hasta las 3", "cerramos a las 8", "los domingos no abro").
  if (!quien?.persona && RE_NEGOCIO_HORA.test(t) && !pregunta && !RE_NO_ES_HORARIO.test(t)) {
    const diaSemana = dia ?? (/\b(?:todos los dias|diario|entre semana|siempre)\b/.test(t) ? ('todos' as const) : undefined);
    const conDia = diaSemana !== undefined ? { diaSemana } : {};
    const abre = r.abre ?? horaTras(t, 'abre|abro|abrimos|abren|abrir|desde', ents);
    const cierra = r.cierra ?? horaTras(t, 'cierra|cierro|cerramos|cierran|cerrar|hasta', ents);
    if (abre || cierra) return { accion: 'horario', ...conDia, ...(abre ? { abre } : {}), ...(cierra ? { cierra } : {}) };
    if (diaSemana !== undefined && VERBOS_CERRAR.test(t)) return { accion: 'horario', ...conDia, cerrado: true };
    if (diaSemana !== undefined && /\b(?:abre|abro|abrimos|abren|abrir)\b/.test(t)) return { accion: 'horario', ...conDia };
  }
  return undefined;
}

/**
 * La respuesta a "¿qué dato falta?" ("a 250", "de 10 a 6", "Toño", "el lunes"): junta lo que ya se había dicho con
 * el dato nuevo. Solo frases cortas (una pregunta larga es otra cosa). undefined = no contestó eso.
 */
function completarEspera(e: EsperaDato, t: string, ents: Entidad[], texto: string, equipo: string[] = []): DatosIntencion | undefined {
  if (t.split(' ').length > 8 || /\?/.test(texto) || (RE_PREGUNTA_CONF.test(t) && !/^(?:a|de|el|la|en)\b/.test(t))) return undefined;
  const datos: DatosIntencion = { ...e.datos };
  const numero = () => {
    const m = t.match(/@m(\d+)/);
    if (m) return ents[Number(m[1])]!.monto;
    const x = t.match(/(?<![@\w:])(\d+(?:\.\d+)?)\b(?!:)/);
    return x ? Number(x[1]) : undefined;
  };
  switch (e.falta) {
    case 'monto': { const x = numero(); if (x === undefined || x <= 0) return undefined; datos.monto = x; break; }
    case 'minutos': { const x = numero(); if (!x) return undefined; datos.minutos = x; break; }
    case 'horas': {
      const r = rango(t, ents);
      const abre = r.abre ?? horaTras(t, 'entra|entrada|empieza|abre|abro|abrimos|desde', ents);
      const cierra = r.cierra ?? horaTras(t, 'sale|salida|termina|cierra|cierro|cerramos|hasta', ents);
      if (abre) datos.abre = abre;
      if (cierra) datos.cierra = cierra;
      if (!abre && !cierra) {
        // Una hora sola ("a las 5"): es la de salida o cierre.
        const h = t.match(/@h(\d+)/);
        if (!h) return undefined;
        datos.cierra = ents[Number(h[1])]!.hora;
      }
      if (datos.accion === 'horario') delete datos.cerrado;
      break;
    }
    case 'persona': {
      const solo = NOMBRE_SOLO.exec(t)?.[1];
      const q = quienDe(t, ents, equipo) ?? (solo && !STOP.has(solo) ? { nombre: titulo(solo) } : undefined);
      if (!q) return undefined;
      delete datos.persona; delete datos.nombre;
      if (q.persona) datos.persona = q.persona;
      if (q.nombre) datos.nombre = q.nombre;
      break;
    }
    case 'servicio': {
      const m = t.match(/@s(\d+)/);
      if (!m) return undefined;
      datos.servicio = ents[Number(m[1])]!.valor;
      break;
    }
    case 'dia': {
      const d = t.match(DIA_RE)?.[1];
      if (!d) return undefined;
      datos.diaSemana = DIAS.indexOf(d);
      break;
    }
    case 'nombre': case 'valor': {
      // Si suena a otra orden o pregunta del catálogo, no es el nombre que se esperaba.
      if (puntuar(t)[0]!.puntos >= UMBRAL) return undefined;
      const limpio = (texto ?? '').trim().replace(/^(?:se llama|que se llama|el nombre es|es|ponle|pon)\s+/i, '').replace(/[.!¡¿?]+$/g, '').trim();
      if (!limpio || limpio.split(/\s+/).length > 6) return undefined;
      if (e.falta === 'nombre') datos.nombre = limpio.charAt(0).toUpperCase() + limpio.slice(1); else datos.valor = limpio;
      break;
    }
  }
  return datos;
}

// ── Sugerencias ────────────────────────────────────────────────────────────────────────────────────────────
function primerNombre(n?: string): string | undefined {
  return n?.trim().split(/\s+/)[0];
}

export function sugerencias(ctx: Contexto = {}, primero?: IdIntencion): string[] {
  const base = SUGERENCIAS_POR_SECCION[ctx.seccion ?? ''] ?? ['hoy.resumen', 'hoy.siguiente', 'ventas.dia'];
  const ids = [...new Set([...(primero ? [primero] : []), ...base])].slice(0, 3);
  const persona = primerNombre(ctx.personas?.[0]) ?? 'Ana';
  const cliente = primerNombre(ctx.clientes?.[0]) ?? 'Juan';
  return ids.map((id) => EJEMPLOS[id].replace('{persona}', persona).replace('{cliente}', cliente));
}

// ── Entrada principal ──────────────────────────────────────────────────────────────────────────────────────
export function entender(texto: string, ctx: Contexto = {}): Entendido {
  const ahora = ctx.ahora ?? new Date();
  // T-054 · "Sí" / "no" al "¿lo cambio?" pendiente.
  // Voz que actúa · contestar hablando = picar el botón ("sí, guárdalo" = Guardar; "no" = No). "No, mejor a 300" corrige.
  if (ctx.pendiente) {
    const n = normalizar(texto ?? '').replace(/[,.!?¡¿]/g, ' ').replace(/\s+/g, ' ').trim();
    const sn = siONo(texto);
    const corrige = !!ctx.espera?.corrige && /\d/.test(n);
    const accion = sn === 'no' && !corrige ? 'descartar' as const : sn === 'si' && !corrige ? 'confirmar' as const : undefined;
    if (accion) {
      return { ok: true, intenciones: [{ id: 'config.inicio', datos: { accion }, frase: (texto ?? '').trim(), puntos: UMBRAL + 5 }], sugerencias: sugerencias(ctx, 'config.inicio'), normal: n };
    }
  }
  const etiquetado = etiquetar(texto ?? '', ctx);
  const ents = etiquetado.ents;
  // T-054 · "un X y un Y": varios servicios de la misma orden (no son dos órdenes).
  // "entra a las 11 y sale a las 7": una sola orden (no se parte en el "y").
  const t = etiquetado.t.replace(/(@s\d+) (?:y|e|mas|,) (?=(?:un |una |el |la )?@s\d+)/g, '$1 ')
    .replace(/(@h\d+|\b\d{1,2}) (?:y|,) (?=(?:sale|se va|cierra|cierro|cerramos|hasta|termina)\b)/g, '$1 ');

  // Voz que actúa · Falta un dato de un cambio ("¿A cuánto lo dejo?") y la respuesta corta lo trae: se completa.
  if (ctx.espera && !ordenConfig(t, ents, ctx.personas)) {
    const datos = completarEspera(ctx.espera, t, ents, texto ?? '', ctx.personas);
    if (datos) {
      if (datos.nombre && datos.nombre !== ctx.espera.datos.nombre) datos.nombre = comoSeDijo(texto ?? '', datos.nombre);
      return { ok: true, intenciones: [{ id: 'config.inicio', datos, frase: (texto ?? '').trim(), puntos: UMBRAL + 5 }], sugerencias: sugerencias(ctx, 'config.inicio'), normal: t };
    }
  }

  const partes = t ? partir(t) : [];

  type Paso = { seg: string; id?: IdIntencion; puntos: number; config?: DatosIntencion };
  const pasos: Paso[] = partes.map((seg) => {
    // Voz que actúa · Una orden de configuración dicha como sea gana antes que el catálogo.
    const config = ordenConfig(seg, ents, ctx.personas);
    if (config) return { seg, id: 'config.inicio' as IdIntencion, puntos: UMBRAL + 6, config };
    // T-050: finanzas gana (son preguntas de dinero que no son ventas).
    if (finanzasDe(seg)) return { seg, id: 'ventas.dia' as IdIntencion, puntos: UMBRAL + 4 };
    const [mejor] = puntuar(seg);
    return !soloEntidades(seg) && mejor && mejor.puntos >= UMBRAL ? { seg, id: mejor.id, puntos: mejor.puntos } : { seg, puntos: 0 };
  });

  const intenciones: Intencion[] = [];
  const pendientes: Paso[] = [];
  for (const p of pasos) {
    if (p.id) {
      const datos = datosDe(p.seg, ents, ahora);
      if (p.config) {
        // El nombre que se dijo manda (aunque se parezca a un cliente: "Carlos" no es "Carlos Vázquez").
        delete datos.cliente; delete datos.nombreNuevo; delete datos.dia;
        if (!p.config.persona) delete datos.persona;
        Object.assign(datos, p.config);
        if (datos.nombre) datos.nombre = comoSeDijo(texto ?? '', datos.nombre);
      } else completarAccion(p.id, p.seg, datos, ents);
      const nueva: Intencion = { id: p.id, datos, frase: devolverNombres(p.seg, ents), puntos: p.puntos };
      // "Borra la de Miguel y agéndalo el jueves": el "lo/la" es el cliente de la orden anterior.
      const antes = intenciones[intenciones.length - 1];
      if (!datos.cliente && antes?.datos.cliente && /\b[a-z]+(?:lo|la|le)\b/.test(p.seg.split(' ')[0] ?? '')) datos.cliente = antes.datos.cliente;
      // Lo que se dijo antes sin verbo ("Juan y Pedro ya pagaron") hereda esta intención.
      for (const q of pendientes.splice(0)) intenciones.push(heredar(nueva, q.seg));
      intenciones.push(nueva);
    } else if (tieneEntidad(p.seg)) {
      const prev = intenciones[intenciones.length - 1];
      if (prev) {
        const extra = datosDe(p.seg, ents, ahora);
        if (choca(prev.datos, extra)) intenciones.push(heredar(prev, p.seg));
        else { Object.assign(prev.datos, { ...extra, ...prev.datos }); prev.frase = `${prev.frase} y ${devolverNombres(p.seg, ents)}`; }
      } else pendientes.push(p);
    }
  }

  function heredar(de: Intencion, seg: string): Intencion {
    const propios = datosDe(seg, ents, ahora);
    const datos: DatosIntencion = { ...de.datos, ...propios };
    if (propios.cliente && !propios.nombreNuevo) delete datos.nombreNuevo;
    delete datos.nota;
    return { id: de.id, datos, frase: devolverNombres(seg, ents), puntos: de.puntos };
  }

  // Solo un nombre ("¿Juan Carlos?") → su ficha.
  if (!intenciones.length && /^(?:y )?(?:a |de )?@c\d+$/.test(t)) {
    intenciones.push({ id: 'clientes.ficha', datos: datosDe(t, ents, ahora), frase: devolverNombres(t, ents), puntos: UMBRAL });
  }

  // Quita repetidas (misma intención y mismos datos).
  const vistas = new Set<string>();
  const unicas = intenciones.filter((i) => {
    const k = i.id + JSON.stringify(i.datos);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });

  if (!unicas.length) {
    const cerca = t ? puntuar(t)[0] : undefined;
    return {
      ok: false,
      intenciones: [{ id: 'no_entendi', datos: {}, frase: texto.trim(), puntos: 0 }],
      sugerencias: sugerencias(ctx, cerca && cerca.puntos > 0 ? cerca.id : undefined),
      normal: t,
    };
  }
  for (const i of unicas) if (i.datos.accion === 'negocio') { const v = valorNegocio(texto); if (v) i.datos.valor = v; }
  return { ok: true, intenciones: unicas, sugerencias: sugerencias(ctx, unicas[0]!.id as IdIntencion), normal: t };
}

function choca(a: DatosIntencion, b: DatosIntencion): boolean {
  return (!!a.cliente && !!b.cliente && a.cliente !== b.cliente) || (!!a.persona && !!b.persona && a.persona !== b.persona)
    || (!!a.hora && !!b.hora && a.hora.texto !== b.hora.texto) || (!!a.servicio && !!b.servicio && a.servicio !== b.servicio)
    || (a.monto !== undefined && b.monto !== undefined && a.monto !== b.monto);
}
