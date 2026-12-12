/**
 * Cuentas que la pantalla saca de lo que ya entrega api-interna (sin pedir eventos uno por uno).
 * "Evento" = cualquiera de los 4 avisos: negocio registrado, cita creada, cita cancelada, hueco llenado.
 */
import type { TipoAviso, VistaEvento, VistaNegocio, VistaPorDia, VistaResumen } from '@deskathon/shared';

export const eventosDelDia = (d: VistaPorDia) =>
  d.negocios_nuevos + d.citas_creadas + d.citas_canceladas + d.huecos_llenados;

export type Cifras = {
  negocios: number;
  negociosNuevos: number;
  hoy: number;
  semana: number;
  semanaAnterior: number;
  dineroRecuperado: number;
};

/** La serie viene ordenada por día y termina en "hoy" de api-interna. */
export function cifrasClave(resumen: VistaResumen, serie: VistaPorDia[]): Cifras {
  const orden = [...serie].sort((a, b) => a.dia.localeCompare(b.dia));
  const suma = (filas: VistaPorDia[]) => filas.reduce((t, d) => t + eventosDelDia(d), 0);
  const ultimo = orden.at(-1);
  return {
    negocios: resumen.negocios_total,
    negociosNuevos: resumen.negocios_nuevos,
    hoy: ultimo && ultimo.dia === resumen.hasta ? eventosDelDia(ultimo) : 0,
    semana: suma(orden.slice(-7)),
    semanaAnterior: suma(orden.slice(-14, -7)),
    dineroRecuperado: resumen.dinero_recuperado_centavos,
  };
}

export type Reciente = {
  clave: string;
  tipo: TipoAviso;
  /** Instante ISO (UTC); se pinta en hora de la Ciudad de México. */
  fecha: string;
  negocio: string;
  montoCentavos: number | null;
  /** El negocio llegó por un aviso antes que su alta (pendiente de datos). */
  pendiente: boolean;
};

/** Lo más reciente = eventos sueltos de GET /eventos (ya vienen de lo nuevo a lo viejo). */
export function actividadReciente(eventos: VistaEvento[], negocios: VistaNegocio[] = []): Reciente[] {
  const pendientes = new Set(negocios.filter((n) => n.pendiente_datos).map((n) => n.negocio_id));
  return eventos.map((e) => ({
    clave: e.evento_id, tipo: e.tipo, fecha: e.ocurrio_en, negocio: e.negocio_nombre,
    montoCentavos: e.monto_centavos, pendiente: pendientes.has(e.negocio_id),
  }));
}

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
export const dinero = (centavos: number) => MXN.format(centavos / 100);
export const numero = (n: number) => n.toLocaleString('es-MX');

/** "2026-12-11" → "jue 11 dic" sin moverse de huso (se lee como día calendario). */
export function diaCorto(fecha: string): string {
  const [a, m, d] = fecha.slice(0, 10).split('-').map(Number);
  const f = new Date(Date.UTC(a!, m! - 1, d!));
  return f.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/\./g, '');
}

const HORA_MX = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
/** "2026-12-11T23:10:00Z" → "jue 11 dic, 17:10" en hora de la Ciudad de México. */
export function momentoCorto(iso: string): string {
  return HORA_MX.format(new Date(iso)).replace(/\./g, '');
}
