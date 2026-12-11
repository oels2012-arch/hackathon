// Puertos de api-interna: solo lo que necesita (base y reloj). Mismo patrón que api-clientes, sin importarlo.
export type Fila = Record<string, unknown>;

export interface Consultor {
  consulta<T = Fila>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface BaseDatos extends Consultor {
  ejecutar(sql: string): Promise<void>;
  transaccion<T>(fn: (tx: Consultor) => Promise<T>): Promise<T>;
}
export interface Reloj {
  ahora(): Date;
}
export interface Puertos {
  bd: BaseDatos;
  reloj: Reloj;
}
