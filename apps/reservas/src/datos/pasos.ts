/**
 * T-022: la lógica pura del flujo "estilo calendario" (sin React, se prueba con vitest).
 *   calendario → horas → preguntas (una por pantalla, máximo 4) → confirmar → listo.
 * Las preguntas que no hacen falta se saltan (un solo servicio o una sola persona).
 */
import { TelefonoReservaEsquema, type Disponibilidad, type NegocioPublico } from '@deskathon/shared';

export const CUALQUIERA = 'cualquiera';
/** Días hacia adelante que se consultan para pintar el calendario. */
export const DIAS_VENTANA = 14;

export type Pregunta = 'servicio' | 'persona' | 'nombre' | 'whatsapp';
export type Paso = 'calendario' | 'horas' | Pregunta | 'confirmar' | 'listo';

export interface Respuestas {
  servicioId: string | null;
  /** Id de la persona o CUALQUIERA ("Con quien esté libre"); null = aún no contesta. */
  personaId: string | null;
  nombre: string;
  telefono: string;
}

type Forma = Pick<NegocioPublico, 'servicios' | 'personas' | 'persona_servicio'>;

/** Preguntas de este negocio, en orden. Nunca más de 4. */
export function preguntasDe(n: Forma): Pregunta[] {
  const q: Pregunta[] = [];
  if (n.servicios.length > 1) q.push('servicio');
  if (n.personas.length > 1) q.push('persona');
  q.push('nombre', 'whatsapp');
  return q;
}

/** Todos los pasos del flujo (sin "listo", que ya no cuenta como paso). */
export function pasosDe(n: Forma): Paso[] {
  return ['calendario', 'horas', ...preguntasDe(n), 'confirmar'];
}

/** Un paso atrás; null en el primero (o en "listo", que no tiene regreso). */
export function anterior(pasos: Paso[], p: Paso): Paso | null {
  const i = pasos.indexOf(p);
  return i > 0 ? pasos[i - 1]! : null;
}

/** El servicio "más común": el que más personas hacen; si empatan, el más corto (cabe en más horas). */
export function servicioBase(n: Forma): string | null {
  const cuantos = (id: string) => n.persona_servicio.filter((ps) => ps.servicio_id === id).length;
  const orden = [...n.servicios].sort((a, b) => cuantos(b.id) - cuantos(a.id) || a.duracion_min - b.duracion_min);
  return orden[0]?.id ?? null;
}

/** Lo que el negocio ya contesta solo: con un servicio, ese; con una persona, "quien esté libre". */
export function respuestasIniciales(n: Forma): Respuestas {
  return {
    servicioId: n.servicios.length === 1 ? n.servicios[0]!.id : null,
    personaId: n.personas.length <= 1 ? CUALQUIERA : null,
    nombre: '',
    telefono: '',
  };
}

const mismoInstante = (a: string, b: string) => Date.parse(a) === Date.parse(b);

/** Servicios que caben a esa hora: los que tienen esa hora libre en su disponibilidad del día. */
export function serviciosQueCaben(n: Forma, disps: Record<string, Disponibilidad | undefined>, inicio: string) {
  return n.servicios.filter((s) => disps[s.id]?.horas.some((h) => mismoInstante(h.inicio, inicio)));
}

/** Personas libres a esa hora para ese servicio (en el orden del negocio). */
export function personasLibres(n: Forma, disp: Disponibilidad | undefined, inicio: string) {
  const libres = disp?.horas.find((h) => mismoInstante(h.inicio, inicio))?.personas ?? [];
  return n.personas.filter((p) => libres.includes(p.id));
}

export const telefonoValido = (t: string) => TelefonoReservaEsquema.safeParse(t).success;
export const nombreValido = (t: string) => t.trim().length > 0 && t.trim().length <= 120;

/**
 * Siguiente pantalla tras elegir hora: la primera pregunta sin contestar (o que ya no vale a esa hora);
 * si todo sigue valiendo (p. ej. regresó por un choque), directo a confirmar sin volver a preguntar.
 */
export function pendiente(
  preguntas: Pregunta[],
  r: Respuestas,
  ctx: { caben: string[]; libres: string[] },
): Paso {
  for (const q of preguntas) {
    if (q === 'servicio' && (!r.servicioId || !ctx.caben.includes(r.servicioId))) return q;
    if (q === 'persona' && (r.personaId === null || (r.personaId !== CUALQUIERA && !ctx.libres.includes(r.personaId)))) return q;
    if (q === 'nombre' && !nombreValido(r.nombre)) return q;
    if (q === 'whatsapp' && !telefonoValido(r.telefono)) return q;
  }
  return 'confirmar';
}

/** Tras contestar una pregunta: la siguiente que falte (las ya contestadas y válidas se respetan). */
export function trasContestar(preguntas: Pregunta[], actual: Pregunta, r: Respuestas, ctx: { caben: string[]; libres: string[] }): Paso {
  return pendiente(preguntas.slice(preguntas.indexOf(actual) + 1), r, ctx);
}

// ── Calendario ─────────────────────────────────────────────────────────────────────────────────────────────

/** error = no se pudo consultar: se deja tocar (la pantalla de horas ofrece reintentar). */
export type EstadoDia = 'libre' | 'lleno' | 'cargando' | 'fuera' | 'error';

/** Celdas del mes 'AAAA-MM' (semana de lunes a domingo); null = hueco antes del día 1. */
export function celdasDelMes(mes: string): (string | null)[] {
  const primero = new Date(`${mes}-01T12:00:00Z`);
  const lunesPrimero = (primero.getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(primero.getUTCFullYear(), primero.getUTCMonth() + 1, 0)).getUTCDate();
  const celdas: (string | null)[] = Array.from({ length: lunesPrimero }, () => null);
  for (let d = 1; d <= dias; d++) celdas.push(`${mes}-${String(d).padStart(2, '0')}`);
  return celdas;
}

/** Meses ('AAAA-MM') que toca la ventana de días, en orden. */
export function mesesDe(dias: string[]): string[] {
  return [...new Set(dias.map((d) => d.slice(0, 7)))];
}

/** Mes que se abre primero: el del primer día con lugar (o el de hoy). */
export function mesInicial(dias: string[], estado: Record<string, EstadoDia>): string {
  const libre = dias.find((d) => estado[d] === 'libre');
  return (libre ?? dias[0] ?? new Date().toISOString().slice(0, 10)).slice(0, 7);
}

/** Estado del día según su disponibilidad: libre si tiene al menos una hora. */
export function estadoDeDia(enVentana: boolean, disp: Disponibilidad | 'error' | undefined, abre: boolean): EstadoDia {
  if (!enVentana) return 'fuera';
  if (!abre) return 'lleno';
  if (disp === undefined) return 'cargando';
  if (disp === 'error') return 'error';
  return disp.horas.length > 0 ? 'libre' : 'lleno';
}
