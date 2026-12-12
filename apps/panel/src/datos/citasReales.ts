/**
 * T-022 (R8): las citas REALES que el cliente apartó desde la página (reservas) aparecen en la demo del panel.
 * Al abrir /pro o /gratis se pide `GET /citas` (con la sesión de ejemplo; si no hay, se entra con entrarDemo)
 * y se mezclan con los datos de ejemplo: así salen en la agenda y en "Hoy", marcadas como nuevas.
 * Si la API falla, no pasa nada: el panel se queda solo con el ejemplo.
 */
import { AgendaEsquema, type CitaAgenda } from '@deskathon/shared';
import { API } from '../config';
import { entrarDemo } from '../asistente/gastoDemo';
import { anotarCambio } from '../historico/registro';
import type { CitaEj, Datos } from './ejemplo';

/** De dónde llegó la cita, en palabras del dueño. */
export const DESDE_TU_PAGINA = 'tu página';
const PREFIJO = 'real-';

/** Pide las citas reales de la semana pasada a dos semanas adelante. [] si algo falla (nunca lanza). */
export async function pedirCitasReales(f: typeof fetch = fetch, ahora = new Date()): Promise<CitaAgenda[]> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const hasta = new Date(ahora.getTime() + 21 * 86_400_000).toISOString();
  const url = `${API}/citas?${new URLSearchParams({ desde, hasta })}`;
  const pedir = () => f(url, { credentials: 'include', cache: 'no-store' });
  try {
    let r = await pedir();
    if (r.status === 401 && (await entrarDemo(f))) r = await pedir();
    if (!r.ok) return [];
    const ok = AgendaEsquema.safeParse(await r.json());
    return ok.success ? ok.data.citas : [];
  } catch {
    return [];
  }
}

/**
 * Mete las citas reales en los datos de ejemplo (en el mismo objeto, como hacen los cambios por voz).
 * - Persona: por id (la semilla usa los mismos) o por nombre. Si no existe en el ejemplo, se ignora.
 * - Servicio: por nombre (el ejemplo usa ids cortos); si no, el primero.
 * - Cliente: por nombre; si es nuevo, se agrega.
 * - Quita las citas de ejemplo que se le encimen a esa persona (la real manda).
 * - Las de la página (origen web) van con `nueva: true` y `origen: 'tu página'`.
 * Repetirla no duplica nada. Devuelve las que entraron esta vez.
 */
export function mezclarCitas(d: Datos, reales: CitaAgenda[]): CitaEj[] {
  const nuevas: CitaEj[] = [];
  for (const c of reales) {
    if (c.estado === 'cancelada') continue;
    const id = `${PREFIJO}${c.id}`;
    if (d.citas.some((x) => x.id === id)) continue;
    const persona = d.personas.find((p) => p.id === c.persona.id) ?? d.personas.find((p) => p.nombre === c.persona.nombre);
    if (!persona) continue;
    const servicio = d.servicios.find((s) => s.nombre === c.servicio.nombre) ?? d.servicios[0];
    if (!servicio) continue;
    let cliente = d.clientes.find((x) => x.nombre === c.cliente.nombre);
    if (!cliente) {
      cliente = { id: c.cliente.id, nombre: c.cliente.nombre, ritmo: 'normal' };
      d.clientes.push(cliente);
      if (c.origen === 'web') d.nuevos = [...(d.nuevos ?? []), c.cliente.nombre];
    }
    const inicio = new Date(c.inicio);
    const fin = new Date(c.fin);
    d.citas = d.citas.filter((x) => !(x.persona_id === persona.id && x.estado !== 'cancelada' && !x.id.startsWith(PREFIJO) && x.inicio < fin && x.fin > inicio));
    const cita: CitaEj = {
      id, persona_id: persona.id, servicio_id: servicio.id, cliente_id: cliente.id, inicio, fin, estado: c.estado,
      ...(c.origen === 'web' ? { nueva: true, origen: DESDE_TU_PAGINA } : {}),
    };
    d.citas.push(cita);
    nuevas.push(cita);
  }
  if (nuevas.length) d.citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  return nuevas;
}

const horaCorta = (x: Date) => x.toLocaleString('es-MX', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * Lo que llama App.tsx al abrir la demo: pide, mezcla y anota en el histórico las nuevas ("Cita nueva · Ana").
 * Devuelve cuántas entraron (0 si la API falla o no hay).
 */
export async function traerCitasReales(d: Datos, f: typeof fetch = fetch): Promise<number> {
  const nuevas = mezclarCitas(d, await pedirCitasReales(f));
  for (const c of nuevas.filter((x) => x.nueva)) {
    const nombre = d.clientes.find((x) => x.id === c.cliente_id)?.nombre.split(' ')[0] ?? '';
    anotarCambio({ que: `Cita nueva · ${nombre}`, despues: `${horaCorta(c.inicio)} · desde ${DESDE_TU_PAGINA}`, via: 'clic', hora: new Date() });
  }
  return nuevas.length;
}
