/**
 * Pendiente 6 de Eddy (12 dic) · MÁS VARIEDAD en cómo se muestran los datos.
 *
 * 1. `formaDe` (T-052) da la forma BASE que pide el dato (la de siempre; la prueba el test de T-052).
 * 2. `formasPosibles` da TODAS las formas que le quedan bien a ese mismo dato (skill dataviz: el trabajo del dato
 *    elige la gráfica; nunca una forma que mienta). Ej.: una tendencia puede ir en columnas o en línea; un ranking
 *    en barras o con nombres grandes; un porcentaje en medidor (solo si ES una proporción).
 * 3. `elegirForma` rota entre ellas de forma DETERMINISTA por pregunta (la misma pregunta → la misma forma) y, si la
 *    respuesta anterior ya usó esa forma, toma la siguiente: dos respuestas seguidas del mismo tipo no se repiten.
 */
import type { RespuestaCompleta } from '../../datos/esquemas';
import type { Datos } from '../../datos/ejemplo';
import { entidadDeTexto, esSerieDeTiempo } from '../detalle';

export type Forma =
  | 'cifra' | 'cifra-par' | 'columnas' | 'area' | 'barras' | 'partes' | 'tabla' | 'ficha' | 'lista' | 'sugeridas'
  // Nuevas (12 dic): línea con punto que late · ranking con nombres grandes · medidor de proporción ·
  // antes → ahora · línea de tiempo del día · mapa de calor día × hora.
  | 'linea' | 'ranking' | 'medidor' | 'antes-ahora' | 'linea-dia' | 'calor';

/** Todas las formas que existen (para la prueba: cada elección debe caer aquí). */
export const FORMAS: readonly Forma[] = ['cifra', 'cifra-par', 'columnas', 'area', 'barras', 'partes', 'tabla', 'ficha', 'lista', 'sugeridas', 'linea', 'ranking', 'medidor', 'antes-ahora', 'linea-dia', 'calor'];

/** La forma según el dato (skill dataviz: el trabajo del dato elige la gráfica). Pura; la prueba el test de T-052. */
export function formaDe(r: RespuestaCompleta, d: Datos): Forma {
  if (r.sugeridas) return 'sugeridas';
  if (r.tipo === 'cifra') {
    const c = r.datos.comparacion;
    return c && r.datos.unidad === 'dinero' && (r.datos.valor > 0 || c.valor > 0) ? 'cifra-par' : 'cifra';
  }
  if (r.tipo === 'grafica') {
    const et = r.datos.puntos.map((p) => p.etiqueta);
    if (esSerieDeTiempo(et)) return et.length > 10 ? 'area' : 'columnas';
    const sonServicios = et.every((e) => entidadDeTexto(d, e, 'servicio')?.tipo === 'servicio');
    if (sonServicios && r.datos.unidad === 'dinero' && r.datos.puntos.filter((p) => p.valor > 0).length >= 2) return 'partes';
    return 'barras';
  }
  const t = r.datos.tabla;
  if (t && t.encabezados.length === 2 && /^dato$/i.test(t.encabezados[0]!)) return 'ficha';
  if (t) return 'tabla';
  return r.datos.filas.length ? 'tabla' : 'lista';
}

/** Meses cortos ("sep", "oct", "dic (va)"): una tendencia de varios meses. */
const MES = /^(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\b/i;
const esSerieDeMeses = (et: string[]) => et.length >= 3 && et.every((e) => MES.test(e.trim()));
/** "lun"…"dom" sin número: promedio por día de la semana (la pregunta de "¿qué día / cuándo vendo más?"). */
const esDiaDeSemana = (et: string[]) => et.length >= 3 && et.every((e) => /^(lun|mar|mi[eé]|jue|vie|s[aá]b|dom)$/i.test(e.trim()));
/** "vs. la semana pasada", "vs. el mes pasado": un antes real contra el que se compara. */
const esAntes = (etiqueta: string) => /^vs\.?\s/i.test(etiqueta);

/**
 * Las formas que le quedan bien a este dato, la base primero. Pura.
 * Reglas (dataviz): el medidor SOLO para proporciones 0–100 %; la línea SOLO para cosas que pasan en el tiempo;
 * el ranking SOLO para cosas que se ordenan (personas, servicios, rubros), no para cuentas que se restan.
 */
export function formasPosibles(r: RespuestaCompleta, d: Datos): Forma[] {
  const base = formaDe(r, d);
  const con = (...otras: Forma[]) => [base, ...otras.filter((f) => f !== base)];
  if (base === 'sugeridas' || base === 'lista' || base === 'ficha') return [base];

  if (r.tipo === 'cifra') {
    const { valor, unidad, comparacion: c } = r.datos;
    if (unidad === 'porcentaje' && valor >= 0 && valor <= 100) return c && esAntes(c.etiqueta) ? ['medidor', 'antes-ahora'] : ['medidor', 'cifra'];
    if (c && esAntes(c.etiqueta) && (valor > 0 || c.valor > 0)) return con('antes-ahora');
    return [base];
  }

  if (r.tipo === 'grafica') {
    const et = r.datos.puntos.map((p) => p.etiqueta);
    // Promedio por día de la semana → cuándo vendes: mapa de calor día × hora (y las columnas de siempre).
    if (esDiaDeSemana(et) && r.datos.unidad === 'dinero' && /d[ií]a m[aá]s fuerte|cu[aá]ndo vendes/i.test(r.titulo)) return ['calor', 'columnas'];
    if (base === 'columnas' || base === 'area') return con('linea');
    if (esSerieDeMeses(et)) return ['linea', 'barras'];
    // Porcentajes de cada quien (qué tan llena va la agenda) → un medidor por persona.
    if (et.every((e) => /\(%\)$/.test(e))) return ['medidor', 'barras'];
    // Cuentas que se restan (vendiste − gastos = te queda): no es un ranking, se queda en barras.
    if (et.some((e) => /^vendiste$/i.test(e))) return [base];
    if (et.length >= 3) return con('ranking');
    return [base];
  }

  // Listas: las citas de hoy (con su hora) → línea de tiempo del día; si no, la tabla viva.
  const t = r.datos.tabla;
  if (t && /^hora$/i.test(t.encabezados[0] ?? '') && t.filas.length >= 2) return ['linea-dia', 'tabla'];
  return [base];
}

/** Huella corta y estable de un texto (FNV-1a), sin acentos ni signos: "¿Cuánto vendí?" = "cuanto vendi". */
export function huella(texto: string): number {
  const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Segunda parte del pendiente 6 · La forma que PIDE la pregunta concreta (lo que se preguntó manda):
 * margen / qué tan llena → medidor · quién o qué vende más → ranking · citas de hoy → línea del día ·
 * día más fuerte / cuándo vendo más → mapa de calor · ¿cómo voy? → tendencia · contra la semana pasada → antes → ahora.
 * null = la pregunta no pide una forma (rota como siempre). Pura.
 */
export function formaPedida(pregunta: string): Forma | null {
  const t = sinAcentos(pregunta);
  if (/\bmargen\b|\bque tan (?:llen|ocupad)|\bocupacion\b/.test(t)) return 'medidor';
  if (/\b(?:dia mas fuerte|mejor dia|dias? fuertes?)\b|\b(?:que dia|cuando|a que hora|que hora|que horario|en que horario)\b.*\bvend\w*\s+mas\b/.test(t)) return 'calor';
  if (/\b(?:quien|quienes|que|cual|cuales)\b.*\b(?:vend\w*|gan\w*|dej\w*|pid\w*|factur\w*)\s+mas\b|\blo mas vendido\b|\bmas vendid|\bmas pedid|\bmas popular|\branking\b/.test(t)) return 'ranking';
  if (/\b(?:citas?|quien viene|quienes vienen)\b.*\bhoy\b|\bhoy\b.*\bcitas?\b/.test(t)) return 'linea-dia';
  if (/\b(?:vs|versus|contra)\b|\b(?:que|a) (?:la semana pasada|el mes pasado|ayer)\b|\bmas que (?:la|el|ayer)\b/.test(t)) return 'antes-ahora';
  if (/\bcomo (?:voy|vamos|va el negocio|va mi negocio|me va|nos va)\b|\btendencia\b|\bmes (?:a|por) mes\b/.test(t)) return 'linea';
  return null;
}

/**
 * La forma para ESTA pregunta: si la pregunta pide una forma que le queda al dato, esa; si no, rota de forma
 * determinista por la pregunta y nunca repite la forma de la respuesta anterior si hay otra que le quede bien. Pura.
 */
export function elegirForma(r: RespuestaCompleta, d: Datos, pregunta: string, anterior?: Forma | null): Forma {
  const opciones = formasPosibles(r, d);
  const pedida = formaPedida(pregunta);
  if (pedida && opciones.includes(pedida)) return pedida;
  if (opciones.length === 1) return opciones[0]!;
  let i = huella(pregunta) % opciones.length;
  if (opciones[i] === anterior) i = (i + 1) % opciones.length;
  return opciones[i]!;
}

/** Memoria de la última respuesta (para no repetir). La misma pregunta montada otra vez da la misma forma. */
let ultima: { clave: string; forma: Forma } | null = null;
export function formaRecordada(r: RespuestaCompleta, d: Datos, pregunta: string): Forma {
  const clave = `${pregunta}|${r.titulo}|${r.tipo}`;
  if (ultima?.clave === clave) return ultima.forma;
  const forma = elegirForma(r, d, pregunta, ultima?.forma);
  ultima = { clave, forma };
  return forma;
}
