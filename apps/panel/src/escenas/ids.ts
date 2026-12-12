/**
 * Ids de las escenas (contrato con el orbe y la voz). Son claves internas, no texto de pantalla:
 * por eso este archivo es la única excepción de escenas/ en test/sin-palabras-de-giro.test.ts.
 */
export const IDS = [
  'hoy.resumen', 'hoy.sillas', 'hoy.siguiente',
  'citas.semana', 'citas.dia', 'citas.agendar', 'citas.reagendar', 'citas.cancelaciones', 'citas.espera',
  'clientes.todos', 'clientes.nuevos', 'clientes.frecuentes', 'clientes.ficha',
  'ventas.dia', 'ventas.barbero', 'ventas.servicio', 'ventas.registrar',
  'equipo.ocupacion', 'equipo.horarios',
  'config.inicio',
] as const;

export type IdEscena = (typeof IDS)[number];

/** Alias sin palabras de giro para usarlos en el resto del código. */
export const ID_MAPA: IdEscena = 'hoy.sillas';
export const ID_VENTAS_PERSONA: IdEscena = 'ventas.barbero';

export function esIdEscena(x: unknown): x is IdEscena {
  return typeof x === 'string' && (IDS as readonly string[]).includes(x);
}
