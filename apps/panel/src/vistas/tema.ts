/**
 * T-052 · De qué sección es una respuesta del asistente: su color manda en el fondo y en la pantalla.
 * Si el dueño está en Citas (azul) y pregunta por ventas, la respuesta se pinta naranja y el fondo viaja a naranja.
 * Las que no son de ningún tema (sugeridas, "no me la sé") no cambian el color: devuelven null.
 */
import type { RespuestaCompleta } from '../datos/esquemas';
import { ID_ESCENAS, type IdEscena, type IdSeccion } from '../app/secciones';

const POR_TONO: Record<string, IdSeccion> = {
  ventas: 'ventas', gastos: 'ventas', clientes: 'clientes', agenda: 'citas', espera: 'citas', alerta: 'citas', equipo: 'equipo', config: 'config', hoy: 'hoy',
};

export function seccionDeRespuesta(r: Pick<RespuestaCompleta, 'titulo' | 'tono' | 'sugeridas'> & { seccion?: string }): IdSeccion | null {
  if (r.sugeridas) return null;
  // Si la respuesta ya dice su sección, esa manda.
  if (r.seccion && (ID_ESCENAS as readonly string[]).some((e) => e.startsWith(`${r.seccion}.`))) return r.seccion as IdSeccion;
  // El equipo (ocupación, quién hace qué) viene con tono de agenda: se reconoce por su título.
  if (/^tu equipo|qu[eé] tan llena va la agenda|^abres de/i.test(r.titulo)) return 'equipo';
  return (r.tono && POR_TONO[r.tono]) || null;
}

/** La escena de inicio de una sección (para que el fondo acomode sus luces como en esa sección). */
export const escenaDeSeccion = (s: IdSeccion): IdEscena => ID_ESCENAS.find((e) => e.startsWith(`${s}.`))!;
