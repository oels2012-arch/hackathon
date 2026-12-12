// ExecutionContext simulado: junta lo que se manda a segundo plano (waitUntil) para que la prueba lo espere.
// Uso: app.request(ruta, init, env, ec) y luego await ec.esperar().
import type { ExecutionContext } from 'hono';

export class SegundoPlanoSimulado implements ExecutionContext {
  private tareas: Promise<unknown>[] = [];
  private hechas = 0;
  props: Record<string, unknown> = {};

  waitUntil(p: Promise<unknown>): void {
    this.tareas.push(p.finally(() => { this.hechas++; }));
  }
  passThroughOnException(): void {}

  /** Tareas que aún no terminan. */
  get pendientes(): number {
    return this.tareas.length - this.hechas;
  }
  /** Espera todas (también las que se agreguen mientras espera). */
  async esperar(): Promise<void> {
    let n = 0;
    while (n < this.tareas.length) {
      n = this.tareas.length;
      await Promise.allSettled(this.tareas);
    }
  }
}
