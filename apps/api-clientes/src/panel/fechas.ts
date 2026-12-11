// T-030 · Fechas del panel (PURO, sin librerías). Todo día es una fecha local 'AAAA-MM-DD' en la zona del negocio.
// Los límites de cada día/periodo y el "hoy" se calculan en SQL con la zona del negocio (ver sql.ts): aquí solo
// vive la aritmética de calendario que no depende de la zona.

const DIA_MS = 86_400_000;
const aUtc = (fecha: string) => Date.parse(`${fecha}T00:00:00Z`);
const deUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function sumarDias(fecha: string, n: number): string {
  return deUtc(aUtc(fecha) + n * DIA_MS);
}
/** 0 = domingo … 6 = sábado. */
export function diaSemana(fecha: string): number {
  return new Date(aUtc(fecha)).getUTCDay();
}
/** Lunes de la semana de esa fecha. */
export function inicioDeSemana(fecha: string): string {
  return sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));
}
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / DIA_MS);
}
/** Todas las fechas de desde a hasta, ambas incluidas. */
export function diasDelRango(desde: string, hasta: string): string[] {
  const n = diasEntre(desde, hasta);
  return Array.from({ length: n + 1 }, (_, i) => sumarDias(desde, i));
}
