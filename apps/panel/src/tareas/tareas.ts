/**
 * T-031 · Carril de tareas. Cada cambio real que tarda (agendar, cancelar, avisar) es una tarea:
 *
 *   const t = iniciarTarea({ texto: 'Cancelando la de Juan', seccion: 'citas', destino: 'cita-123' });
 *   t.avance(0.5);  t.terminada();   // o  t.error('No contestó el sistema')
 *
 * Al iniciar, el orbe suelta una chispa que vuela al elemento `destino` (id del elemento o su rectángulo),
 * y ese elemento late mientras se trabaja. Varias tareas conviven: cada una termina por su lado.
 */
import { useSyncExternalStore } from 'react';
import type { IdSeccion } from '../app/secciones';

export type EstadoTarea = 'trabajando' | 'lista' | 'error';
export type Destino = string | DOMRect;

export interface Tarea {
  id: number;
  texto: string;
  seccion?: IdSeccion;
  /** 0 a 1; null = todavía no se sabe cuánto falta (anillo girando). */
  progreso: number | null;
  estado: EstadoTarea;
  error?: string;
}

export interface ControlTarea {
  id: number;
  avance: (p: number) => void;
  terminada: (texto?: string) => void;
  error: (mensaje: string) => void;
}

export interface NuevaTarea { texto: string; seccion?: IdSeccion; destino?: Destino }

/** Lo que pinta la chispa: de dónde a dónde. Lo escucha la capa de chispas. */
export interface Chispa { id: number; destino: Destino; seccion?: IdSeccion }

const QUEDA_MS = 2600;

let lista: Tarea[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const oyentesChispa = new Set<(c: Chispa) => void>();
const avisar = () => oyentes.forEach((f) => f());

function cambiar(id: number, parche: Partial<Tarea>) {
  lista = lista.map((t) => (t.id === id ? { ...t, ...parche } : t));
  avisar();
}

export function quitarTarea(id: number) {
  lista = lista.filter((t) => t.id !== id);
  avisar();
}

function elementoDe(d?: Destino): HTMLElement | null {
  return typeof d === 'string' && typeof document !== 'undefined' ? document.getElementById(d) : null;
}

export function iniciarTarea({ texto, seccion, destino }: NuevaTarea): ControlTarea {
  const id = siguiente++;
  lista = [...lista, { id, texto, seccion, progreso: null, estado: 'trabajando' }];
  avisar();
  if (destino) oyentesChispa.forEach((f) => f({ id, destino, seccion }));
  const el = elementoDe(destino);
  el?.setAttribute('data-trabajando', '');
  const soltar = () => el?.removeAttribute('data-trabajando');

  let cerrada = false;
  return {
    id,
    avance: (p) => { if (!cerrada) cambiar(id, { progreso: Math.max(0, Math.min(1, p)) }); },
    terminada: (t) => {
      if (cerrada) return;
      cerrada = true;
      soltar();
      cambiar(id, { estado: 'lista', progreso: 1, ...(t ? { texto: t } : {}) });
      setTimeout(() => quitarTarea(id), QUEDA_MS);
    },
    error: (mensaje) => {
      if (cerrada) return;
      cerrada = true;
      soltar();
      cambiar(id, { estado: 'error', error: mensaje });
    },
  };
}

export const tareas = (): readonly Tarea[] => lista;

export function suscribirTareas(f: () => void): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

export function alSoltarChispa(f: (c: Chispa) => void): () => void {
  oyentesChispa.add(f);
  return () => { oyentesChispa.delete(f); };
}

export function useTareas(): readonly Tarea[] {
  return useSyncExternalStore(suscribirTareas, tareas, tareas);
}

/** Solo para pruebas. */
export function _vaciarTareas() { lista = []; siguiente = 1; avisar(); }
