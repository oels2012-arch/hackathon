/**
 * T-046 · Estado del alta dentro del panel, sin React (se prueba solo).
 * En la demo vive en este navegador (localStorage, con try/catch: en modo privado sigue en memoria, R17).
 * Pendiente = pregunta sin respuesta (saltada o nunca vista) o archivo que no se ha subido.
 */
import type { PreguntaAlta } from './preguntas';

export type ModoAlta = 'voz' | 'texto';

export interface ArchivoRecibido { nombre: string; bytes: number }

export interface EstadoPendientes {
  version: 1;
  /** true = ya se le ofreció el onboarding (no se vuelve a ofrecer solo, R2). */
  visto: boolean;
  modo: ModoAlta | null;
  respuestas: Record<string, string>;
  /** Preguntas que dejó "para después" (en orden). */
  saltadas: string[];
  archivos: Record<string, ArchivoRecibido[]>;
  /** T-053 · Preguntas de varias opciones: lo elegido como lista (en `respuestas` queda también como texto). Opcional: lo guardado antes sigue sirviendo. */
  multiples?: Record<string, string[]>;
}

export const VACIO: EstadoPendientes = { version: 1, visto: false, modo: null, respuestas: {}, saltadas: [], archivos: {} };

export const contestada = (e: EstadoPendientes, id: string) => Boolean(e.respuestas[id]?.trim()) || (e.archivos[id]?.length ?? 0) > 0;

/** Lo que falta, en el orden del guion. */
export function pendientes(e: EstadoPendientes, preguntas: PreguntaAlta[]): PreguntaAlta[] {
  return preguntas.filter((p) => !contestada(e, p.id));
}

export function cuantos(e: EstadoPendientes, preguntas: PreguntaAlta[]) {
  const p = pendientes(e, preguntas);
  const archivos = p.filter((x) => x.tipo === 'archivo').length;
  return { total: p.length, archivos, preguntas: p.length - archivos };
}

/** "Te faltan 3 cosas" / "Te falta 1 cosa". */
export function textoPendientes(n: number): string {
  return n === 1 ? 'Te falta 1 cosa' : `Te faltan ${n} cosas`;
}

export function contestar(e: EstadoPendientes, id: string, texto: string): EstadoPendientes {
  const t = texto.trim();
  if (!t) return e;
  return { ...e, respuestas: { ...e.respuestas, [id]: t.slice(0, 500) }, saltadas: e.saltadas.filter((x) => x !== id) };
}

/** T-053 · Varias opciones a la vez ("Lunes, Miércoles, Viernes"). Vacío = no cambia nada. */
export function contestarVarias(e: EstadoPendientes, id: string, elegidas: string[]): EstadoPendientes {
  const lista = [...new Set(elegidas.map((x) => x.trim()).filter(Boolean))].slice(0, 20);
  if (!lista.length) return e;
  const conTexto = contestar(e, id, lista.join(', '));
  return { ...conTexto, multiples: { ...(e.multiples ?? {}), [id]: lista } };
}

export function saltar(e: EstadoPendientes, id: string): EstadoPendientes {
  if (contestada(e, id)) return e;
  return { ...e, saltadas: e.saltadas.includes(id) ? e.saltadas : [...e.saltadas, id] };
}

export function recibirArchivo(e: EstadoPendientes, id: string, a: ArchivoRecibido): EstadoPendientes {
  const ya = e.archivos[id] ?? [];
  return {
    ...e,
    archivos: { ...e.archivos, [id]: [...ya.filter((x) => x.nombre !== a.nombre), a] },
    saltadas: e.saltadas.filter((x) => x !== id),
  };
}

/** Bytes → "1.2 MB" / "350 KB". */
export function peso(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Lee lo guardado; si viene roto o de otra versión, empieza de cero. */
export function leer(guardado: string | null): EstadoPendientes {
  if (!guardado) return VACIO;
  try {
    const x = JSON.parse(guardado) as Partial<EstadoPendientes>;
    if (!x || x.version !== 1) return VACIO;
    return {
      version: 1,
      visto: x.visto === true,
      modo: x.modo === 'voz' || x.modo === 'texto' ? x.modo : null,
      respuestas: x.respuestas && typeof x.respuestas === 'object' ? x.respuestas : {},
      saltadas: Array.isArray(x.saltadas) ? x.saltadas.filter((s): s is string => typeof s === 'string') : [],
      archivos: x.archivos && typeof x.archivos === 'object' ? x.archivos : {},
      ...(x.multiples && typeof x.multiples === 'object'
        ? { multiples: Object.fromEntries(Object.entries(x.multiples).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).filter((s): s is string => typeof s === 'string')])) }
        : {}),
    };
  } catch {
    return VACIO;
  }
}

export interface Almacen { getItem(k: string): string | null; setItem(k: string, v: string): void }

/** Almacén del navegador o null si no se puede usar (modo privado, bloqueado). */
export function almacenDelNavegador(): Almacen | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Tiendita con oyentes (para useSyncExternalStore). Guarda en el almacén si se puede; si no, en memoria. */
export class TiendaPendientes {
  estado: EstadoPendientes;
  private oyentes = new Set<() => void>();

  constructor(readonly clave: string, private almacen: Almacen | null) {
    let g: string | null = null;
    try { g = almacen?.getItem(clave) ?? null; } catch { g = null; }
    this.estado = leer(g);
  }

  oir = (f: () => void) => { this.oyentes.add(f); return () => { this.oyentes.delete(f); }; };
  leer = () => this.estado;

  cambiar(f: (e: EstadoPendientes) => EstadoPendientes) {
    const n = f(this.estado);
    if (n === this.estado) return;
    this.estado = n;
    try { this.almacen?.setItem(this.clave, JSON.stringify(n)); } catch { /* sin almacén: sigue en memoria */ }
    this.oyentes.forEach((o) => o());
  }
}
