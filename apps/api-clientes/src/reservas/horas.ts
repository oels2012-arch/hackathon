// Horas libres de reserva. Función pura, sin BD ni librerías (zona horaria con Intl).

export interface Horario {
  persona_id: string;
  dia_semana: number; // 0 = domingo … 6 = sábado
  abre: string; // 'HH:MM' hora local del negocio
  cierra: string; // 'HH:MM'
}
export interface Ocupado {
  persona_id: string;
  inicio: Date;
  fin: Date;
}
export interface EntradaHorasLibres {
  horarios: Horario[];
  /** Personas que hacen el servicio y están activas (el orden define quién se asigna primero). */
  personas: string[];
  duracionMin: number;
  ocupados: Ocupado[];
  /** Día local del negocio, 'YYYY-MM-DD'. */
  fecha: string;
  ahora: Date;
  zona: string;
  pasoMin?: number;
  margenMin?: number;
  persona?: string | 'cualquiera';
}
export interface HoraLibre {
  inicio: Date; // UTC
  personas: string[]; // libres a esa hora; la primera es la que se asigna
}

const MIN = 60_000;

/** "a-b-c" o "a:b" → números (0 si falta una parte). */
const partes = (t: string, sep: string): [number, number, number] => {
  const [a = 0, b = 0, c = 0] = t.split(sep).map(Number);
  return [a, b, c];
};

/** Desfase (ms) de la zona respecto a UTC en el instante dado. */
function desfase(utcMs: number, zona: string): number {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: zona, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(utcMs / 1000) * 1000;
}

/** Fecha local 'YYYY-MM-DD' + 'HH:MM' en la zona → instante UTC. */
function localAUtc(fecha: string, hhmm: string, zona: string): number {
  const [y, mo, d] = partes(fecha, '-');
  const [h, mi] = partes(hhmm, ':');
  const nominal = Date.UTC(y, mo - 1, d, h, mi);
  let t = nominal - desfase(nominal, zona);
  t = nominal - desfase(t, zona); // segunda pasada por si cambia el desfase (horario de verano)
  return t;
}

export function horasLibres(e: EntradaHorasLibres): HoraLibre[] {
  const paso = (e.pasoMin ?? 15) * MIN;
  const margen = (e.margenMin ?? 30) * MIN;
  const dur = e.duracionMin * MIN;
  const minimo = e.ahora.getTime() + margen;
  const [y, mo, d] = partes(e.fecha, '-');
  const diaSemana = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();

  const elegidas =
    e.persona && e.persona !== 'cualquiera'
      ? e.personas.filter((p) => p === e.persona)
      : e.personas;

  const porHora = new Map<number, string[]>();
  for (const pid of elegidas) {
    const ocup = e.ocupados.filter((o) => o.persona_id === pid);
    for (const h of e.horarios) {
      if (h.persona_id !== pid || h.dia_semana !== diaSemana) continue;
      const abre = localAUtc(e.fecha, h.abre, e.zona);
      const cierra = localAUtc(e.fecha, h.cierra, e.zona);
      for (let t = abre; t + dur <= cierra; t += paso) {
        if (t < minimo) continue;
        if (ocup.some((o) => t < o.fin.getTime() && t + dur > o.inicio.getTime())) continue;
        const lista = porHora.get(t) ?? [];
        if (!lista.includes(pid)) lista.push(pid);
        porHora.set(t, lista);
      }
    }
  }
  return [...porHora.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, personas]) => ({
      inicio: new Date(t),
      personas: e.personas.filter((p) => personas.includes(p)), // orden de `personas`
    }));
}
