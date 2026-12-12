/**
 * Cuentas que la pantalla saca de lo que ya entrega api-interna (sin pedir eventos uno por uno).
 * "Evento" = cualquiera de los 4 avisos: negocio registrado, cita creada, cita cancelada, hueco llenado.
 */
import type { VistaNegocio, VistaPorDia, VistaResumen } from '@deskathon/shared';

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

export type Reciente =
  | { tipo: 'negocio'; clave: string; fecha: string; nombre: string; giro: string; pendiente: boolean }
  | { tipo: 'dia'; clave: string; fecha: string; citas: number; canceladas: number; huecos: number; nuevos: number };

/**
 * Lo más reciente, de lo nuevo a lo viejo: altas de negocios (de /negocios) y días con movimiento (de /por-dia).
 * api-interna no tiene ruta de eventos sueltos; esto es lo más fino que se puede mostrar con lo que hay.
 */
export function actividadReciente(serie: VistaPorDia[], negocios: VistaNegocio[], limite = 8): Reciente[] {
  const dias: Reciente[] = serie.filter((d) => eventosDelDia(d) > 0).map((d) => ({
    tipo: 'dia', clave: `dia-${d.dia}`, fecha: d.dia,
    citas: d.citas_creadas, canceladas: d.citas_canceladas, huecos: d.huecos_llenados, nuevos: d.negocios_nuevos,
  }));
  const altas: Reciente[] = negocios.map((n) => ({
    tipo: 'negocio', clave: `neg-${n.negocio_id}`, fecha: n.registrado_en,
    nombre: n.nombre, giro: n.giro, pendiente: n.pendiente_datos,
  }));
  return [...dias, ...altas].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, limite);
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
