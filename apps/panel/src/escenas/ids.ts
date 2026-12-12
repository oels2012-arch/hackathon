/** Ids de las escenas (contrato con el orbe, la voz y app/secciones.ts). Genéricos por giro. */
export const IDS = [
  'hoy.resumen', 'hoy.lugares', 'hoy.siguiente',
  'citas.semana', 'citas.dia', 'citas.agendar', 'citas.reagendar', 'citas.cancelaciones', 'citas.espera',
  'clientes.todos', 'clientes.nuevos', 'clientes.frecuentes', 'clientes.ficha',
  'ventas.dia', 'ventas.persona', 'ventas.servicio', 'ventas.registrar',
  'equipo.ocupacion', 'equipo.horarios',
  'config.inicio',
] as const;

export type IdEscena = (typeof IDS)[number];

export function esIdEscena(x: unknown): x is IdEscena {
  return typeof x === 'string' && (IDS as readonly string[]).includes(x);
}
