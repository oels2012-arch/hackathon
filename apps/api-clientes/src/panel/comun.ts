// T-030 · Ayudas comunes del panel. Toda consulta va por porNegocio (RLS) y además lleva negocio_id = $1 (doble candado).
import { IdEsquema, type CitaPanel } from '@deskathon/shared';
import { FalloApi, puertosDe, type Entorno, type Fila } from '../base';
import type { Context } from 'hono';
import { diasEntre } from './fechas';
import { iso, num, type Contexto } from './sql';

export type Ctx = Context<Entorno>;
export { iso, num };

/** Negocio de la sesión (requiereSesion ya corrió) y el "ahora" del reloj inyectable. */
export function negocioDe(c: Ctx): string {
  return c.get('negocioId');
}
export const ahoraDe = (c: Ctx): Date => puertosDe(c).reloj.ahora();

/** Id de la ruta; si no es uuid, 404 (no revela nada). */
export function idDe(c: Ctx, mensaje: string, nombre = 'id'): string {
  const id = IdEsquema.safeParse(c.req.param(nombre));
  if (!id.success) throw new FalloApi('NO_ENCONTRADO', { mensaje });
  return id.data;
}

export function validarRango(desde: string, hasta: string, maxDias: number): void {
  const n = diasEntre(desde, hasta);
  if (n < 0) throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'La fecha final va antes que la inicial.' });
  if (n >= maxDias) throw new FalloApi('DATOS_INVALIDOS', { mensaje: `El rango puede ser de hasta ${maxDias} días.` });
}

/** Primera fila del contexto; persona/servicio del filtro que no son de este negocio → 404 (R30). */
export function leerContexto(filas: Fila[] | undefined, f: { persona?: string; servicio?: string } = {}): Contexto {
  const r = filas?.[0] as unknown as Contexto | undefined;
  if (!r) throw new FalloApi('NO_AUTORIZADO');
  if (f.persona && !r.persona_nombre) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa persona no es de tu negocio.' });
  if (f.servicio && !r.servicio_nombre) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese servicio no es de tu negocio.' });
  return r;
}

/** Cursor opaco (base64url de JSON) para paginar sin OFFSET. Sin Buffer (Workers): TextEncoder + btoa/atob. */
export function cursor(valores: unknown[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(valores));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function leerCursor(s: string | undefined, n: number): string[] | null {
  if (!s) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))) as unknown;
    if (Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'string')) return v as string[];
  } catch { /* abajo */ }
  throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'La página pedida no es válida.' });
}

/** Columnas de una cita con sus nombres (agenda y ficha). `por_marcar`: confirmada que ya terminó (según $ahora). */
export const COLUMNAS_CITA = (ahora: string) => `
  c.id, c.inicio, c.fin, c.estado, c.precio_centavos,
  (c.estado = 'confirmada' AND c.fin <= ${ahora}::timestamptz) AS por_marcar,
  cl.id AS cl_id, cl.nombre AS cl_nombre, p.id AS p_id, p.nombre AS p_nombre, s.id AS s_id, s.nombre AS s_nombre`;
export const JOINS_CITA = `
  JOIN cliente cl ON cl.negocio_id = c.negocio_id AND cl.id = c.cliente_id
  JOIN persona p  ON p.negocio_id = c.negocio_id AND p.id = c.persona_id
  JOIN servicio s ON s.negocio_id = c.negocio_id AND s.id = c.servicio_id`;

export function aCita(f: Fila): CitaPanel {
  return {
    id: f.id as string, inicio: iso(f.inicio), fin: iso(f.fin), estado: f.estado as CitaPanel['estado'],
    por_marcar: Boolean(f.por_marcar), precio_centavos: num(f.precio_centavos),
    cliente: { id: f.cl_id as string, nombre: f.cl_nombre as string },
    persona: { id: f.p_id as string, nombre: f.p_nombre as string },
    servicio: { id: f.s_id as string, nombre: f.s_nombre as string },
  };
}
