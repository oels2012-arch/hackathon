// Apoyo de las pruebas de T-012: OpenRouter simulado (fetch falso que guarda lo que se le pidió) y lectura
// de la bitácora como dueño de la base (se salta el RLS, solo para revisar).
import type { PGlite } from '@electric-sql/pglite';

export interface PedidoVisto {
  url: string;
  llave: string | null;
  cuerpo: Record<string, unknown>;
}

type Plan = { estado?: number; json?: unknown; texto?: string; lanzar?: Error };

/** Respuesta de chat/completions con `usage.cost`, como la documenta OpenRouter. */
export function respuestaOk(contenido: string, op: { modelo?: string; costo?: number; entrada?: number; salida?: number; id?: string } = {}) {
  return {
    id: op.id ?? 'gen-1765400000-abcDEF123',
    model: op.modelo ?? 'qwen/qwen3.7-flash',
    choices: [{ index: 0, message: { role: 'assistant', content: contenido }, finish_reason: 'stop' }],
    usage: { prompt_tokens: op.entrada ?? 2000, completion_tokens: op.salida ?? 800, total_tokens: (op.entrada ?? 2000) + (op.salida ?? 800), cost: op.costo ?? 0.00016 },
  };
}

/** fetch falso: responde lo programado (en orden; el último se repite) y guarda cada pedido. */
export class OpenRouterSimulado {
  readonly pedidos: PedidoVisto[] = [];
  private planes: Plan[] = [];
  programar(...planes: Plan[]): this {
    this.planes.push(...planes);
    return this;
  }
  readonly fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const h = new Headers(init.headers);
    this.pedidos.push({ url, llave: h.get('authorization'), cuerpo: JSON.parse(String(init.body)) });
    const p = this.planes.length > 1 ? this.planes.shift()! : (this.planes[0] ?? { json: respuestaOk('{}') });
    if (p.lanzar) throw p.lanzar;
    const estado = p.estado ?? 200;
    const cuerpo = p.texto ?? JSON.stringify(p.json ?? {});
    return new Response(cuerpo, { status: estado, headers: { 'content-type': 'application/json' } });
  };
}

/** Todas las filas de la bitácora (como dueño). */
export async function bitacora(pg: PGlite): Promise<Record<string, unknown>[]> {
  return (await pg.query<Record<string, unknown>>('select * from ia_ejecucion order by creado, id')).rows;
}

/** Segundo plano que se puede esperar: guarda las tareas y las corre al `esperar()` (después de la respuesta). */
export function segundoPlanoEsperable() {
  const pendientes: (() => Promise<void>)[] = [];
  let total = 0;
  return {
    correr: (_n: string, t: () => Promise<void>) => {
      pendientes.push(t);
      total++;
    },
    esperar: async () => {
      while (pendientes.length) await pendientes.shift()!();
    },
    get cuantas() {
      return total;
    },
  };
}

/**
 * Reloj falso para el límite del principal: `cronometro` y `programar` se pasan a la pasarela / al puerto, y
 * `avanzar(ms)` mueve el tiempo y dispara en ese momento las alarmas vencidas (sin esperar de verdad).
 */
export class RelojFalso {
  t = 0;
  private alarmas: { en: number; fn: () => void; viva: boolean; ms: number }[] = [];
  readonly cronometro = () => this.t;
  readonly programar = (fn: () => void, ms: number) => {
    const a = { en: this.t + ms, fn, viva: true, ms };
    this.alarmas.push(a);
    return () => {
      a.viva = false;
    };
  };
  /**
   * Mueve el tiempo hasta `ms` más, disparando cada alarma en SU momento (en orden). Si `parar()` se vuelve
   * verdadero tras una alarma (p. ej. el pedido se cortó), el tiempo se queda ahí: el servidor ya no "tarda" más.
   */
  avanzar(ms: number, parar: () => boolean = () => false): void {
    const fin = this.t + ms;
    for (;;) {
      const a = this.alarmas.filter((x) => x.viva && x.en <= fin).sort((x, y) => x.en - y.en)[0];
      if (!a) break;
      this.t = Math.max(this.t, a.en);
      a.viva = false;
      a.fn();
      if (parar()) return;
    }
    this.t = fin;
  }
  /** Duraciones de las alarmas que se programaron (para ver qué límite se usó). */
  get programadas(): number[] {
    return this.alarmas.map((a) => a.ms);
  }
}
