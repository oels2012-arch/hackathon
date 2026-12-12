/**
 * Llave del intento de reserva (idempotencia de POST /negocios/:slug/citas).
 * Una llave por intento (servicio + persona + hora): la misma en cada reintento ("Intentar de nuevo" tras falla
 * de red) y otra si el cliente cambia la hora, la persona o el servicio. Si la cita sí quedó pero la respuesta
 * se perdió, el reintento recibe la misma cita (y su liga para cancelar) en vez de apartar otra con otro barbero.
 * Se recuerdan todos los intentos de la visita: si el cliente cambia de hora y luego regresa a la primera, se
 * reusa su llave (esa cita pudo haber quedado). Se olvidan al terminar una reserva.
 */
export interface Intento { servicio_id: string; persona_id: string | null; inicio: string }
export type LlavesIntento = Map<string, string>;

const claveDe = (i: Intento) => `${i.servicio_id}|${i.persona_id ?? 'cualquiera'}|${Date.parse(i.inicio)}`;

/** Llave de este intento: la que ya tenía si es el mismo; si no, una nueva (y la guarda). */
export function llaveDelIntento(llaves: LlavesIntento, i: Intento, nueva: () => string = () => crypto.randomUUID()): string {
  const clave = claveDe(i);
  let llave = llaves.get(clave);
  if (!llave) { llave = nueva(); llaves.set(clave, llave); }
  return llave;
}
