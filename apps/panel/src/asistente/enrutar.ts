/**
 * Pendiente 9 (Eddy, 12 dic) · Cada pregunta contesta LO QUE SE PREGUNTÓ, no dinero.
 *
 * El catálogo de respuestas (orbe/catalogo.ts) entiende muchas preguntas, pero tenía dos trampas:
 *   1. "me queda(n)" siempre era utilidad: "¿cuántos lugares me quedan?" o "¿qué citas me quedan?" salían en finanzas.
 *   2. Cualquier "¿cuántos…?" contaba como dinero: "¿cuántos clientes tengo?" o "¿cuántos empleados?" → ventas de hoy.
 * Aquí se corrigen ANTES de llegar al catálogo (sin tocar el orbe): si la pregunta nombra algo que no es dinero
 * (lugares, citas, clientes, equipo, servicios), gana ese tema. Lo que el catálogo no sabe → null (lo contesta la IA).
 * Puro: sin red ni pantalla (lo prueba test/preguntas-v2.test.ts).
 */
import type { Datos } from '../datos/ejemplo';
import type { RespuestaCompleta } from '../datos/esquemas';
import { entender as entenderCatalogo, normalizar, responder, type Intencion } from '../orbe/catalogo';
import { numero, palabras } from '../palabras';

/** WhatsApp, Instagram, conectar redes o mensajes: todavía no se conectan (Pendiente 8). */
export function esConexiones(pregunta: string): boolean {
  const t = normalizar(pregunta);
  return /\b(?:whats ?app|wasap|guasap|instagram|insta|facebook|messenger|redes sociales|mis redes)\b/.test(t)
    || /\bconect(?:a|ar|o|as|en|amos|arlo|arla|arme)\b.*\b(?:redes|mensajes|chats?|cuentas?)\b/.test(t);
}

const DINERO = /\b(?:vend|vent|gan|dinero|lana|ingres|cobr|factur|pesos|precio|cuesta|vale|gast|margen|utilidad|ganancia|como nos fue|como me fue|como le fue|como vamos|como va|lleva|llevo|llevamos)/;
const NO_DINERO_QUEDA = /\b(?:me|nos) (?:queda|quedan)\b/;

/** Día de la pregunta (para citas y lugares libres, que miran hacia adelante). */
function diaAdelante(t: string): number {
  if (/\bpasado manana\b/.test(t)) return 2;
  if (/(?<!\b(?:la|en la|por la|de la|esta) )\bmanana\b/.test(t)) return 1;
  if (/\bayer\b/.test(t)) return -1;
  return 0;
}

/** Marca para "¿cuántos clientes tengo?": el catálogo no tiene esa cuenta, se arma aquí. */
const CUENTA_CLIENTES: Intencion = { consulta: 'clientes_frecuentes', cliente: '__cuenta__' };

/** La intención correcta para el catálogo, o null si no es de él ("fuera de catálogo" → la IA). */
export function intencionPregunta(pregunta: string, d: Datos, ahora: Date = new Date()): Intencion | null {
  const t = normalizar(pregunta);
  const v = palabras(d.negocio.vocabulario);
  const personas = `(?:${normalizar(v.personas)}|${normalizar(v.persona)}|empleados?|trabajadores?|personal|equipo|staff)`;
  const clientes = `(?:${normalizar(v.clientes)}|${normalizar(v.cliente)}|gente|personas)`;
  const persona = d.personas.find((p) => new RegExp(`\\b${normalizar(p.nombre)}\\b`).test(t));

  // "¿Cuántos lugares me quedan?", "¿qué citas me quedan hoy?", "¿me queda tiempo a las 5?": agenda, no utilidad.
  if (NO_DINERO_QUEDA.test(t) && !/\b(?:dinero|lana|pesos|ganancia|utilidad|limpio|despues de gastos)\b/.test(t)) {
    if (/\b(?:lugar|lugares|huecos?|espacios?|libres?|tiempo|horas?|disponib)/.test(t) || new RegExp(`\\b${normalizar(v.lugares)}\\b`).test(t)) {
      return { consulta: 'huecos_libres', dia: Math.max(0, diaAdelante(t)), persona_id: persona?.id };
    }
    if (/\b(?:citas?|turnos?|pendientes?|atender|por venir)\b/.test(t) || new RegExp(`\\b${clientes}\\b`).test(t)) {
      return { consulta: 'citas_del_dia', dia: diaAdelante(t), persona_id: persona?.id };
    }
  }
  // "¿Quién sigue?", "¿cuál es la siguiente cita?"
  if (/\b(?:quien sigue|que sigue|a quien le toca|quien le toca|siguiente cita|proxima cita|quien viene ahora)\b/.test(t)) {
    return { consulta: 'proximas_citas', persona_id: persona?.id };
  }
  // Pendiente 6 (2.ª parte) · "¿Cuándo / a qué hora vendo más?": el promedio por día de la semana (mapa de calor),
  // no lo vendido hoy.
  if (/\b(?:cuando|a que hora|que hora|que horario|en que horario)\b.*\bvend\w*\s+mas\b/.test(t)) return { consulta: 'mejor_dia' };
  // "¿Vendí más que la semana pasada?", "¿cuánto llevo hoy vs ayer?", "¿cómo voy contra el mes pasado?": lo de AHORA
  // contra lo de antes (el catálogo contestaba solo el periodo de antes).
  const contra = /\b(?:vs|versus|contra|que|a)\s+(?:la semana pasada|el mes pasado|ayer)\b/.exec(t);
  if (contra && (DINERO.test(t) || /\bcomo (?:voy|vamos)\b/.test(t))) {
    const antes = contra[0];
    return { consulta: 'ventas_total', periodo: /semana/.test(antes) ? 'semana' : /mes/.test(antes) ? 'mes' : 'hoy', persona_id: persona?.id };
  }
  // "¿Cómo voy?", "¿cómo va el negocio?" (sin día): la tendencia de los últimos meses.
  if (/^(?:y )?como (?:voy|vamos|va el negocio|va mi negocio|me va|nos va)(?: en general)?$/.test(t)) return { consulta: 'resumen_negocio' };
  // "¿Cuál es el servicio más pedido / más popular?"
  if (/\bmas (?:pedid|solicitad|popular)/.test(t)) return { consulta: 'servicio_top', periodo: /\bsemana\b/.test(t) ? 'semana' : 'mes' };
  // "¿Quién atiende más clientes?" → qué tan llena va la agenda de cada quien.
  if (/\b(?:atiende|atendio|trabaja|chambea) mas\b/.test(t)) return { consulta: 'ocupacion', periodo: /\bmes\b/.test(t) ? 'mes' : 'semana' };
  // "¿Cuántos clientes vinieron hoy?" → las citas de ese día (no lo vendido).
  if (new RegExp(`\\bcuant[oa]s ${clientes} (?:vinieron|han venido|atendi|atendimos|he atendido|tuve|tuvimos|llegaron|vienen|tengo hoy|hay hoy)`).test(t)) {
    return { consulta: 'citas_del_dia', dia: diaAdelante(t) };
  }
  // "¿Cuántos empleados tengo?", "¿quiénes trabajan aquí?"
  if (new RegExp(`\\bcuant[oa]s ${personas}\\b|\\b(?:mi|tu) (?:equipo|personal)\\b|\\bquienes trabajan\\b`).test(t) && !DINERO.test(t)) return { consulta: 'equipo' };
  // "¿Qué servicios ofrezco?", "¿cuántos servicios tengo?"
  if (new RegExp(`\\b(?:que|cuant[oa]s) ${normalizar(v.servicios)}\\b`).test(t) && !/\bmas\b/.test(t) && !DINERO.test(t)) return { consulta: 'servicios' };

  const i = entenderCatalogo(pregunta, d, ahora);
  if (i.consulta === 'fuera_de_catalogo') return null;
  // El catálogo cree que es dinero solo porque dijo "¿cuánto(s)…?": sin palabras de dinero, es otro tema.
  if ((i.consulta === 'ventas_total' || i.consulta === 'ventas_por' || i.consulta === 'ventas_dia') && !DINERO.test(t)) {
    if (new RegExp(`\\b${clientes}\\b`).test(t)) return CUENTA_CLIENTES;
    if (/\bcitas?\b/.test(t)) return { consulta: 'citas_del_dia', dia: diaAdelante(t) };
    return null;
  }
  return i;
}

/** La respuesta en pantalla para la pregunta (null = no es del catálogo: que la conteste la IA). */
export function respuestaLocal(pregunta: string, d: Datos, ahora: Date = new Date()): RespuestaCompleta | null {
  if (esConexiones(pregunta)) return null;
  // "¿Por qué…?", "¿qué me recomiendas?": eso es análisis, lo piensa la IA (el catálogo solo da cifras).
  if (/\b(?:por que|recomiend\w*|consejos?|deberia|que hago|como (?:puedo|le hago)|ideas?|estrategia|mejorar)\b/.test(normalizar(pregunta))) return null;
  const i = intencionPregunta(pregunta, d, ahora);
  if (!i) return null;
  const v = palabras(d.negocio.vocabulario);
  if (i === CUENTA_CLIENTES) {
    const n = d.clientes.length;
    return { tipo: 'cifra', titulo: `Tus ${v.clientes}`, frase: `Tienes ${numero(n)} ${n === 1 ? v.cliente : v.clientes} en tu lista.`, datos: { valor: n, unidad: 'numero' }, tono: 'clientes' };
  }
  const r = responder(i, d, ahora);
  // "¿Cuántos empleados tengo?": la frase dice cuántos y quiénes (la del catálogo habla de lo vendido).
  if (i.consulta === 'equipo' && /\bcuant/.test(normalizar(pregunta))) {
    const nombres = d.personas.map((p) => p.nombre.split(' ')[0]);
    const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0] ?? '';
    return { ...r, frase: `Son ${numero(nombres.length)} ${nombres.length === 1 ? v.persona : v.personas}: ${lista}.` };
  }
  return r;
}
