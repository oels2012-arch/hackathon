// T-030 · Frases cortas (PURO) para el orbe y la pantalla: "Hoy vendiste $1,250 en 6 citas." (R11, R12).
import { diaSemana, inicioDeSemana, sumarDias } from './fechas';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function pesos(centavos: number): string {
  const enteros = Math.floor(centavos / 100);
  const resto = centavos % 100;
  const conComas = String(enteros).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `$${conComas}${resto ? `.${String(resto).padStart(2, '0')}` : ''}`;
}

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const diaMes = (f: string) => `${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}`;
/** "el miércoles 16 de diciembre" */
export const fechaBonita = (f: string) => `el ${DIAS[diaSemana(f)]} ${diaMes(f)}`;

export function etiquetaRango(desde: string, hasta: string, hoy: string): string {
  if (desde === hasta) {
    if (desde === hoy) return 'hoy';
    if (desde === sumarDias(hoy, 1)) return 'mañana';
    if (desde === sumarDias(hoy, -1)) return 'ayer';
    return fechaBonita(desde);
  }
  const lunes = inicioDeSemana(hoy);
  if (desde === lunes && hasta === sumarDias(lunes, 6)) return 'esta semana';
  if (desde.slice(0, 7) === hasta.slice(0, 7)) return `del ${Number(desde.slice(8))} al ${diaMes(hasta)}`;
  return `del ${diaMes(desde)} al ${diaMes(hasta)}`;
}

const noVino = (n: number) => (n ? `; ${n} ${n === 1 ? 'no vino' : 'no vinieron'}` : '');

export function fraseVentas(d: { etiqueta: string; persona?: string; total: number; citas: number; no_vino: number }): string {
  if (!d.citas) {
    const sujeto = d.persona ? `${d.persona} no tiene` : 'no hay';
    return `${mayuscula(d.etiqueta)} ${sujeto} ventas todavía${noVino(d.no_vino)}.`;
  }
  const quien = d.persona ? `${mayuscula(d.etiqueta)}, ${d.persona} vendió` : `${mayuscula(d.etiqueta)} vendiste`;
  return `${quien} ${pesos(d.total)} en ${plural(d.citas, 'cita', 'citas')}${noVino(d.no_vino)}.`;
}

export function fraseAgenda(d: { etiqueta: string; persona?: string; citas: number; por_marcar: number }): string {
  const marcar = d.por_marcar ? `; ${d.por_marcar} por marcar` : '';
  if (d.persona) {
    if (!d.citas) return `${mayuscula(d.etiqueta)} ${d.persona} no tiene citas.`;
    return `${mayuscula(d.etiqueta)} ${d.persona} tiene ${plural(d.citas, 'cita', 'citas')}${marcar}.`;
  }
  if (!d.citas) return `${mayuscula(d.etiqueta)} no hay citas.`;
  return `${mayuscula(d.etiqueta)} hay ${plural(d.citas, 'cita', 'citas')}${marcar}.`;
}

export function fraseClientes(d: { total: number; q?: string; hayMas?: boolean }): string {
  if (d.hayMas) return `Más de ${d.total} clientes${d.q ? ` con “${d.q}”` : ''}.`;
  if (!d.total) return d.q ? `No hay clientes con “${d.q}”.` : 'Todavía no hay clientes.';
  return `${plural(d.total, 'cliente', 'clientes')}${d.q ? ` con “${d.q}”` : ''}.`;
}

export function fraseFicha(d: { nombre: string; atendidas: number; ultima: string | null }): string {
  if (!d.atendidas) return `${d.nombre} todavía no tiene visitas.`;
  return `${d.nombre} vino ${plural(d.atendidas, 'vez', 'veces')}${d.ultima ? `; la última, ${d.ultima}` : ''}.`;
}

export function fraseEspera(n: number): string {
  return n ? `${plural(n, 'persona', 'personas')} en lista de espera.` : 'Nadie está en lista de espera.';
}

export function fraseInicio(d: { citas_hoy: number; por_marcar: number; vendido: number }): string {
  const citas = d.citas_hoy ? `Hoy hay ${plural(d.citas_hoy, 'cita', 'citas')}` : 'Hoy no hay citas';
  return `${citas}, ${d.por_marcar} por marcar y llevas ${pesos(d.vendido)}.`;
}

export const ETIQUETA_PERIODO = { hoy: 'hoy', semana: 'esta semana', mes: 'este mes' } as const;

/** Frase corta de /panel/datos (la pantalla pinta números; la frase es el insight). */
export function fraseDatos(d: {
  consulta: 'ventas' | 'citas' | 'clientes_nuevos' | 'cancelaciones' | 'ocupacion';
  periodo: keyof typeof ETIQUETA_PERIODO;
  total: number;
  citas?: number;
}): string {
  const et = mayuscula(ETIQUETA_PERIODO[d.periodo]);
  switch (d.consulta) {
    case 'ventas': return fraseVentas({ etiqueta: ETIQUETA_PERIODO[d.periodo], total: d.total, citas: d.citas ?? 0, no_vino: 0 });
    case 'citas': return d.total ? `${et} hay ${plural(d.total, 'cita', 'citas')}.` : `${et} no hay citas.`;
    case 'cancelaciones': return d.total ? `${et} hubo ${plural(d.total, 'cancelación', 'cancelaciones')}.` : `${et} no hubo cancelaciones.`;
    case 'clientes_nuevos':
      return d.total
        ? `${et} ${d.total === 1 ? 'llegó' : 'llegaron'} ${plural(d.total, 'cliente nuevo', 'clientes nuevos')}.`
        : `${et} no llegaron clientes nuevos.`;
    case 'ocupacion': return `${et} la ocupación va en ${d.total}%.`;
  }
}
