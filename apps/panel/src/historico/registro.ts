/**
 * T-031 · Histórico de cambios. Por ahora vive en memoria; cuando el back de Diego guarde el histórico,
 * `anotarCambio` también lo mandará allá sin cambiar quién la llama.
 *
 *   anotarCambio({ que: 'Cita de Juan', antes: '4:00', despues: '6:00', via: 'voz', deshacer: () => … })
 */
import { useSyncExternalStore } from 'react';

export type Via = 'voz' | 'clic' | 'pagina';

export interface Cambio {
  id: number;
  /** Qué cambió, en palabras del dueño: "Cita de Juan". */
  que: string;
  antes?: string;
  despues?: string;
  hora: Date;
  via: Via;
  /** Si existe, el histórico ofrece "Deshacer" en el último cambio. */
  deshacer?: () => void | Promise<void>;
}

export type NuevoCambio = Omit<Cambio, 'id' | 'hora'> & { hora?: Date };

let lista: Cambio[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export function anotarCambio(c: NuevoCambio): Cambio {
  const nuevo: Cambio = { ...c, id: siguiente++, hora: c.hora ?? new Date() };
  lista = [nuevo, ...lista];
  avisar();
  return nuevo;
}

/** Quita un cambio (por ejemplo, después de deshacerlo). */
export function quitarCambio(id: number) {
  lista = lista.filter((c) => c.id !== id);
  avisar();
}

export const cambios = (): readonly Cambio[] => lista;

export function suscribirCambios(f: () => void): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

export function useCambios(): readonly Cambio[] {
  return useSyncExternalStore(suscribirCambios, cambios, cambios);
}

/** Solo para pruebas. */
export function _vaciarCambios() { lista = []; siguiente = 1; avisar(); }
