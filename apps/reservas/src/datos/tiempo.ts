/** Fechas y horas siempre en la zona del negocio (no en la del teléfono del cliente). */

/** 'AAAA-MM-DD' del instante dado, en la zona. */
export function diaEnZona(instante: Date, zona: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instante);
}

/** Suma días a un 'AAAA-MM-DD' (aritmética de calendario, sin zona). */
export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado, del día de calendario. */
export function diaSemana(fecha: string): number {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay();
}

/** Los próximos `n` días del negocio, empezando hoy. */
export function proximosDias(zona: string, n = 7, ahora = new Date()): string[] {
  const hoy = diaEnZona(ahora, zona);
  return Array.from({ length: n }, (_, i) => sumarDias(hoy, i));
}

const cal = (fecha: string, op: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-MX', { ...op, timeZone: 'UTC' }).format(new Date(`${fecha}T12:00:00Z`));

export const nombreDiaCorto = (fecha: string) => cal(fecha, { weekday: 'short' }).replace('.', '');
export const numeroDia = (fecha: string) => cal(fecha, { day: 'numeric' });
export const mesCorto = (fecha: string) => cal(fecha, { month: 'short' }).replace('.', '');
export const fechaLarga = (fecha: string) => cal(fecha, { weekday: 'long', day: 'numeric', month: 'long' });

/** "4:30 p.m." en la zona del negocio. */
export function hora(instante: string, zona: string): string {
  return new Intl.DateTimeFormat('es-MX', { timeZone: zona, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(instante))
    .replace(/\s/g, ' ')
    .replace('a. m.', 'a.m.')
    .replace('p. m.', 'p.m.');
}

/** "sábado 12 de diciembre, 4:30 p.m." */
export function cuando(instante: string, zona: string): string {
  return `${fechaLarga(diaEnZona(new Date(instante), zona))}, ${hora(instante, zona)}`;
}

export function dinero(centavos: number, moneda = 'MXN'): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: centavos % 100 ? 2 : 0 }).format(centavos / 100);
}

/** "lunes 14 a las 11:15 a.m." (día de la semana + número, en la zona del negocio). */
export function diaYHora(instante: string, zona: string): string {
  const f = diaEnZona(new Date(instante), zona);
  const h = hora(instante, zona);
  return `${cal(f, { weekday: 'long' })} ${numeroDia(f)} ${h.startsWith('1:') ? 'a la' : 'a las'} ${h}`;
}
