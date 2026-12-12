/**
 * "Tus citas": las citas apartadas desde ESTE navegador, en localStorage, por negocio (una clave por slug).
 * Solo se guarda id, liga (token), servicio y hora. Nunca nombre ni teléfono del cliente, ni la persona.
 * Al leer se borran las que ya pasaron (y lo que no tenga la forma esperada).
 */
import type { CitaCreada } from '@deskathon/shared';

export interface CitaGuardada { id: string; token: string; servicio: string; inicio: string }
/** Lo mínimo de localStorage que se usa (así las pruebas pasan un almacén falso). */
export type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const PREFIJO = 'yakedo:citas:';
const clave = (slug: string) => `${PREFIJO}${slug}`;

/** Se queda SOLO con los 4 campos permitidos; cualquier otro (p. ej. un teléfono metido a mano) se tira. */
function limpia(x: unknown): CitaGuardada | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const { id, token, servicio, inicio } = o;
  if (typeof id !== 'string' || typeof token !== 'string' || typeof servicio !== 'string' || typeof inicio !== 'string') return null;
  if (Number.isNaN(Date.parse(inicio))) return null;
  return { id, token, servicio, inicio };
}

function crudo(alm: Almacen, slug: string): unknown[] {
  try {
    const v = JSON.parse(alm.getItem(clave(slug)) ?? '[]') as unknown;
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function escribir(alm: Almacen, slug: string, citas: CitaGuardada[]): void {
  try {
    if (citas.length) alm.setItem(clave(slug), JSON.stringify(citas));
    else alm.removeItem(clave(slug));
  } catch { /* almacén lleno o bloqueado (modo privado): "tus citas" es un extra, no rompe la reserva */ }
}

/** Citas que aún no pasan, de la más próxima a la más lejana. Si había pasadas o basura, reescribe sin ellas. */
export function leerCitas(alm: Almacen, slug: string, ahora = new Date()): CitaGuardada[] {
  const antes = crudo(alm, slug);
  const vigentes = antes.map(limpia)
    .filter((c): c is CitaGuardada => c !== null && Date.parse(c.inicio) > ahora.getTime())
    .sort((x, y) => Date.parse(x.inicio) - Date.parse(y.inicio));
  if (vigentes.length !== antes.length || JSON.stringify(vigentes) !== JSON.stringify(antes)) escribir(alm, slug, vigentes);
  return vigentes;
}

/** Guarda la cita recién apartada (sin duplicar si es un reintento con la misma cita). */
export function guardarCita(alm: Almacen, slug: string, c: CitaCreada, ahora = new Date()): CitaGuardada[] {
  const nueva: CitaGuardada = { id: c.cita.id, token: c.token_cancelar, servicio: c.cita.servicio.nombre, inicio: c.cita.inicio };
  const citas = [...leerCitas(alm, slug, ahora).filter((x) => x.id !== nueva.id), nueva]
    .filter((x) => Date.parse(x.inicio) > ahora.getTime())
    .sort((x, y) => Date.parse(x.inicio) - Date.parse(y.inicio));
  escribir(alm, slug, citas);
  return citas;
}

/** Al cancelar con la liga: la quita de cualquier negocio (la página de cancelar no sabe el slug). */
export function olvidarCita(alm: Almacen, token: string): void {
  const claves: string[] = [];
  for (let i = 0; i < alm.length; i++) {
    const k = alm.key(i);
    if (k?.startsWith(PREFIJO)) claves.push(k);
  }
  for (const k of claves) {
    const slug = k.slice(PREFIJO.length);
    const citas = crudo(alm, slug).map(limpia).filter((c): c is CitaGuardada => c !== null);
    if (citas.some((c) => c.token === token)) escribir(alm, slug, citas.filter((c) => c.token !== token));
  }
}

/** localStorage si existe y se deja usar; si no, null (y "tus citas" simplemente no aparece). */
export function almacenDelNavegador(): Almacen | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
