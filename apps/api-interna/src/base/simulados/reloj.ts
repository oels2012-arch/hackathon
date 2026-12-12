import type { Reloj } from '../puertos';

export const relojSistema: Reloj = { ahora: () => new Date() };

/** Reloj fijo para pruebas; se mueve a mano. */
export class RelojFijo implements Reloj {
  private ms: number;
  constructor(inicio: Date) {
    this.ms = inicio.getTime();
  }
  ahora(): Date {
    return new Date(this.ms);
  }
  avanzar(ms: number): void {
    this.ms += ms;
  }
}
