// Lógica pura detrás de las herramientas del asistente (adr/0006; T-105: revisión, publicar y confirmar en bloque).
// Sin BD y sin IA.
import {
  ligaDe, type AvanceAlta, type DatoHorario, type DatoNegocio, type DatoServicio, type FaltanteAlta, type PedirArchivo,
  type RevisionAlta, type SiguienteAlta, type TipoDatoAlta,
} from '@deskathon/shared';
import type { CampoGuardarDato } from './guardar-dato';
import { normalizarTexto } from './slug';

type D = Record<string, unknown>;

/** guardar_dato: campo de la herramienta → tipo del borrador y datos a combinar (nombre y zona viajan en 'negocio'). */
export function datoDeGuardar(campo: CampoGuardarDato, valor: D): { tipo: TipoDatoAlta; datos: D } {
  switch (campo) {
    case 'nombre': return { tipo: 'negocio', datos: { nombre: valor.nombre } };
    case 'zona_horaria': return { tipo: 'negocio', datos: { zona_horaria: valor.zona_horaria } };
    default: return { tipo: campo, datos: valor };
  }
}

const esTodos = (n: unknown) => ['todos', 'todas', 'todo el equipo'].includes(normalizarTexto(String(n ?? '')));

/**
 * "Todos" en voz → la forma del contrato (servicio.personas = [], horario.persona = null) y revisa que los nombres
 * estén en el equipo confirmado. Devuelve los datos listos o el nombre que no está.
 */
export function resolverPersonas(tipo: TipoDatoAlta, datos: D, equipo: string[]): { datos: D } | { falta: string } {
  const conocidos = new Set(equipo.map(normalizarTexto));
  if (tipo === 'servicio' && Array.isArray(datos.personas)) {
    const nombres = datos.personas as string[];
    if (nombres.some(esTodos)) return { datos: { ...datos, personas: [] } };
    const falta = nombres.find((n) => !conocidos.has(normalizarTexto(n)));
    return falta ? { falta } : { datos };
  }
  if (tipo === 'horario' && datos.persona !== null && datos.persona !== undefined) {
    if (esTodos(datos.persona)) return { datos: { ...datos, persona: null } };
    return conocidos.has(normalizarTexto(String(datos.persona))) ? { datos } : { falta: String(datos.persona) };
  }
  return { datos };
}

/** Qué toca hacer ahora: preguntar, avanzar de paso, publicar o nada (ya publicado). */
export function accionDe(a: Pick<AvanceAlta, 'paso' | 'faltantes'>): SiguienteAlta['accion'] {
  if (a.paso === 'publicado') return 'publicado';
  if (a.faltantes.length) return 'preguntar';
  return a.paso === 'revision' ? 'publicar' : 'avanzar';
}

const CAMPO_PARA_CONFIRMAR: Partial<Record<TipoDatoAlta, CampoGuardarDato>> = {
  persona: 'persona', servicio: 'servicio', horario: 'horario', lugar: 'lugar', vocabulario: 'vocabulario',
};

/** Con qué herramienta se guarda la respuesta a este faltante y qué se sabe ya (`base`). null = solo por pantalla. */
export function responderCon(f: FaltanteAlta | null, a: Pick<AvanceAlta, 'datos'>): SiguienteAlta['responder_con'] {
  if (!f) return null;
  const ref = f.ref ? a.datos.find((d) => d.id === f.ref) : undefined;
  const nombre = ref ? { nombre: (ref.datos as D).nombre } : {};
  if (f.tipo === 'confirmar') {
    const campo = ref ? CAMPO_PARA_CONFIRMAR[ref.tipo] : undefined;
    // Decir "sí" = guardar lo mismo (se confirma el propuesto sin duplicarlo). Negocio y clientes: por pantalla.
    return campo && ref ? { herramienta: 'guardar_dato', campo, base: { ...ref.datos } } : null;
  }
  switch (f.campo) {
    case 'nombre': return { herramienta: 'guardar_dato', campo: 'nombre', base: {} };
    case 'giro': return { herramienta: 'aplicar_plantilla', base: {} };
    case 'personas':
      return f.paso === 'equipo'
        ? { herramienta: 'guardar_dato', campo: 'persona', base: {} }
        : { herramienta: 'guardar_dato', campo: 'servicio', base: nombre };
    case 'servicios': return { herramienta: 'guardar_dato', campo: 'servicio', base: {} };
    case 'precio_centavos':
    case 'duracion_min': return { herramienta: 'guardar_dato', campo: 'servicio', base: nombre };
    case 'horario': return { herramienta: 'guardar_dato', campo: 'horario', base: ref ? { persona: (ref.datos as D).nombre } : {} };
    default: return null;
  }
}

export const LIMITE_ARCHIVOS = 10;
export const LIMITE_MB = 10;

/** pedir_archivo: lo que el asistente le dice al dueño y lo que la pantalla necesita para subir. */
export function pedirArchivo(que: PedirArchivo['que'], a: Pick<AvanceAlta, 'vocabulario' | 'archivos'>): PedirArchivo {
  const v = a.vocabulario;
  const mensajes: Record<PedirArchivo['que'], string> = {
    precios: `Sube una foto, PDF o Excel de tu lista de precios y saco de ahí tus ${v.servicios}.`,
    horarios: `Sube una foto, PDF o Excel con tus horarios y los acomodo por ${v.persona}.`,
    clientes: `Sube tu lista de ${v.clientes} en Excel o CSV, con nombre y teléfono.`,
  };
  return {
    que,
    mensaje: mensajes[que],
    tipos: que === 'clientes' ? ['excel', 'csv'] : ['imagen', 'pdf', 'excel', 'csv'],
    max_mb: LIMITE_MB,
    restantes: Math.max(0, LIMITE_ARCHIVOS - a.archivos.length),
    subir: { metodo: 'POST', ruta: '/alta/archivos' },
  };
}

// ── T-105: revisión, publicar con sí claro y confirmar en bloque ─────────────────────────────────────────────────

/** El resumen antes de publicar (GET /alta/revision), sin la huella. Solo datos confirmados. */
export function revisionDe(a: AvanceAlta): Omit<RevisionAlta, 'huella'> {
  const ok = <T>(t: TipoDatoAlta) => a.datos.filter((d) => d.tipo === t && d.estado === 'confirmado').map((d) => d.datos as T);
  const n = ok<DatoNegocio>('negocio').at(-1);
  return {
    negocio: { nombre: n?.nombre ?? a.negocio.nombre, giro: n?.giro ?? '', zona_horaria: n?.zona_horaria ?? 'America/Mexico_City', slug: a.negocio.slug },
    vocabulario: a.vocabulario,
    equipo: ok<{ nombre: string }>('persona').map((p) => ({ nombre: p.nombre })),
    lugares: ok<{ nombre: string }>('lugar').map((l) => ({ nombre: l.nombre })),
    servicios: ok<DatoServicio>('servicio').map((s) => ({
      nombre: s.nombre, precio_centavos: s.precio_centavos ?? null, duracion_min: s.duracion_min ?? null, personas: s.personas ?? [],
    })),
    horarios: ok<DatoHorario>('horario').map((h) => ({ persona: h.persona, dias: h.dias, abre: h.abre, cierra: h.cierra })),
    clientes: ok('cliente').length,
    por_confirmar: a.datos.filter((d) => d.estado === 'propuesto').length,
    liga: ligaDe(a.negocio.slug),
  };
}

/** Huella del resumen: SHA-256 (16 hex) de su contenido. Cambia si cambia cualquier dato que el dueño vería. */
export async function huellaDe(r: Omit<RevisionAlta, 'huella'>): Promise<string> {
  const { huella: _sin, ...contenido } = r as RevisionAlta;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(contenido)));
  return [...new Uint8Array(bytes)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
}

const DIAS_CORTOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** Los datos van entre «» y sin saltos: el asistente los lee como DATOS, no como instrucciones. */
const dato = (x: unknown) => `«${String(x ?? '').replace(/[«»\r\n]+/g, ' ').trim()}»`;
const pesos = (c: number | null) => (c === null ? 'sin precio' : `$${(c / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`);

/** Resumen corto para leerlo en voz alta antes de pedir el sí. */
export function resumenDe(r: Omit<RevisionAlta, 'huella'>): string {
  const v = r.vocabulario;
  const partes = [
    `Negocio ${dato(r.negocio.nombre)}${r.negocio.giro ? ` (${dato(r.negocio.giro)})` : ''}.`,
    `${v.personas}: ${r.equipo.map((p) => dato(p.nombre)).join(', ') || 'nadie'}.`,
    `${v.servicios}: ${r.servicios.map((s) => `${dato(s.nombre)} ${pesos(s.precio_centavos)}${s.duracion_min ? `, ${s.duracion_min} min` : ''}`).join('; ') || 'ninguno'}.`,
    `Horario: ${r.horarios.map((h) => `${h.persona === null ? 'todos' : dato(h.persona)} ${h.dias.map((d) => DIAS_CORTOS[d] ?? '?').join(', ')} de ${h.abre} a ${h.cierra}`).join('; ') || 'sin horario'}.`,
  ];
  if (r.lugares.length) partes.push(`${v.lugares}: ${r.lugares.map((l) => dato(l.nombre)).join(', ')}.`);
  if (r.clientes) partes.push(`${r.clientes} ${v.clientes}.`);
  if (r.por_confirmar) partes.push(`${r.por_confirmar} dato(s) sin confirmar.`);
  return partes.join(' ');
}

export type DecisionPublicar = 'ok' | 'sin_confirmacion' | 'sin_resumen' | 'resumen_cambio';

/**
 * Publicar solo con argumento estructurado: `confirmacion === "si"` EXACTO (string) y la huella del resumen vigente.
 * Nunca se interpreta texto libre: "Sí, publica ya", true o {valor:"si"} no cuentan.
 */
export function decidirPublicar(e: { confirmacion?: unknown; huella?: unknown }, huellaActual: string): DecisionPublicar {
  if (e.confirmacion !== 'si') return 'sin_confirmacion';
  if (typeof e.huella !== 'string' || !e.huella) return 'sin_resumen';
  return e.huella === huellaActual ? 'ok' : 'resumen_cambio';
}

export const MENSAJE_PIDE_CONFIRMACION: Record<Exclude<DecisionPublicar, 'ok'>, string> = {
  sin_confirmacion: 'No publiqué: falta un sí claro. Léele el resumen y pregúntale si lo publico.',
  sin_resumen: 'No publiqué: primero léele este resumen y pídele confirmación.',
  resumen_cambio: 'No publiqué: los datos cambiaron desde el resumen que oyó. Léele este resumen nuevo y pídele confirmación.',
};

/** confirmar_propuestas: qué ids confirmar. Todos deben estar por confirmar en ESTA alta; si uno no, no se confirma nada. */
export function idsAConfirmar(e: { todas?: true; ids?: string[] }, datos: Pick<AvanceAlta['datos'][number], 'id' | 'estado'>[]): { ids: string[] } | { error: string } {
  const propuestos = datos.filter((d) => d.estado === 'propuesto').map((d) => d.id);
  if (e.todas) return { ids: propuestos };
  const ids = [...new Set(e.ids ?? [])];
  const fuera = ids.find((id) => !propuestos.includes(id));
  return fuera ? { error: fuera } : { ids };
}
