/**
 * Llamada común a la IA (R22) para todos los agentes, sin atarse a un proveedor.
 *   - Tiempo límite por intento (AbortSignal para que el proveedor corte la petición).
 *   - Hasta `reintentos` (2 por defecto) con espera exponencial + azar (full jitter).
 *   - Corte automático (circuit breaker) por isolate: tras N fallos seguidos se abre y responde
 *     IA_NO_DISPONIBLE sin llamar; después de `esperaMs` deja pasar UNA prueba (medio abierto).
 * Reservar o cancelar NUNCA deben esperar a esto: llámalo en segundo plano (c.executionCtx.waitUntil).
 * Nota: Workers no comparten memoria entre isolates; para producción, mover el estado a un Durable Object.
 */
import { FalloApi } from './errores';

export type EstadoCorte = 'cerrado' | 'abierto' | 'medio_abierto';

export interface OpcionesCorte {
  /** Fallos seguidos para abrir. */
  umbral?: number;
  /** Tiempo abierto antes de dejar pasar una prueba. */
  esperaMs?: number;
  ahora?: () => number;
}

export class Interruptor {
  private fallos = 0;
  private abiertoDesde = 0;
  private estadoActual: EstadoCorte = 'cerrado';
  private pruebaEnCurso = false;
  readonly umbral: number;
  readonly esperaMs: number;
  private readonly ahora: () => number;

  constructor(op: OpcionesCorte = {}) {
    this.umbral = op.umbral ?? 5;
    this.esperaMs = op.esperaMs ?? 30_000;
    this.ahora = op.ahora ?? Date.now;
  }

  get estado(): EstadoCorte {
    if (this.estadoActual === 'abierto' && this.ahora() - this.abiertoDesde >= this.esperaMs) {
      this.estadoActual = 'medio_abierto';
    }
    return this.estadoActual;
  }

  /** ¿Puede pasar una llamada? En medio abierto solo pasa una prueba a la vez. */
  permitir(): boolean {
    const e = this.estado;
    if (e === 'cerrado') return true;
    if (e === 'medio_abierto' && !this.pruebaEnCurso) {
      this.pruebaEnCurso = true;
      return true;
    }
    return false;
  }

  exito(): void {
    this.fallos = 0;
    this.pruebaEnCurso = false;
    this.estadoActual = 'cerrado';
  }

  /** Terminó sin contar como fallo de la IA (p. ej. error no reintentable del que llama). */
  liberar(): void {
    this.pruebaEnCurso = false;
  }

  fallo(): void {
    this.pruebaEnCurso = false;
    if (this.estadoActual === 'medio_abierto') return this.abrir();
    this.fallos += 1;
    if (this.fallos >= this.umbral) this.abrir();
  }

  private abrir(): void {
    this.estadoActual = 'abierto';
    this.abiertoDesde = this.ahora();
    this.fallos = 0;
  }
}

/** Un interruptor por nombre (proveedor/agente) y por isolate. */
const interruptores = new Map<string, Interruptor>();
export function interruptor(nombre = 'ia', op?: OpcionesCorte): Interruptor {
  let i = interruptores.get(nombre);
  if (!i) {
    i = new Interruptor(op);
    interruptores.set(nombre, i);
  }
  return i;
}

export class TiempoAgotado extends Error {
  constructor(ms: number) {
    super(`La IA no respondió en ${ms} ms`);
    this.name = 'TiempoAgotado';
  }
}

export interface OpcionesIA {
  timeoutMs: number;
  /** Reintentos después del primer intento (R22: 2). */
  reintentos?: number;
  /** Espera base del backoff. */
  baseMs?: number;
  /** Tope de la espera entre intentos. */
  maxEsperaMs?: number;
  /** Interruptor a usar (por defecto el compartido "ia"). */
  corte?: Interruptor;
  /** ¿Vale la pena reintentar este error? Por defecto sí. */
  reintentable?: (e: unknown) => boolean;
  /** Inyectables para pruebas. */
  dormir?: (ms: number) => Promise<void>;
  azar?: () => number;
}

const dormirReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Espera del intento n (0 = primer reintento): azar entre 0 y min(max, base·2^n). */
export function esperaBackoff(n: number, baseMs: number, maxEsperaMs: number, azar: () => number): number {
  return Math.floor(azar() * Math.min(maxEsperaMs, baseMs * 2 ** n));
}

async function conTiempoLimite<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const control = new AbortController();
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => {
      control.abort();
      rechazar(new TiempoAgotado(ms));
    }, ms);
  });
  try {
    return await Promise.race([fn(control.signal), limite]);
  } finally {
    if (reloj !== undefined) clearTimeout(reloj);
  }
}

/**
 * @example
 *   const texto = await llamarIA((signal) => proveedor.generar(prompt, { signal }), { timeoutMs: 8000 });
 * Si la IA no está disponible lanza FalloApi('IA_NO_DISPONIBLE') → 503 con la forma única.
 */
export async function llamarIA<T>(fn: (signal: AbortSignal) => Promise<T>, opciones: OpcionesIA): Promise<T> {
  const {
    timeoutMs,
    reintentos = 2,
    baseMs = 200,
    maxEsperaMs = 2_000,
    corte = interruptor(),
    reintentable = () => true,
    dormir = dormirReal,
    azar = Math.random,
  } = opciones;

  let ultimo: unknown;
  for (let intento = 0; intento <= reintentos; intento++) {
    if (!corte.permitir()) {
      throw new FalloApi('IA_NO_DISPONIBLE', { causa: ultimo ?? 'corte abierto' });
    }
    try {
      const r = await conTiempoLimite(fn, timeoutMs);
      corte.exito();
      return r;
    } catch (e) {
      ultimo = e;
      // Un error no reintentable (p. ej. petición mal armada) no dice que la IA esté caída: no abre el corte.
      if (!reintentable(e)) {
        corte.liberar();
        break;
      }
      corte.fallo();
      if (intento === reintentos) break;
      await dormir(esperaBackoff(intento, baseMs, maxEsperaMs, azar));
    }
  }
  throw new FalloApi('IA_NO_DISPONIBLE', { causa: ultimo });
}
