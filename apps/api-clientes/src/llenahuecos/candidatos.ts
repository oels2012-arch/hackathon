// Elige y ordena candidatos de la lista de espera para un hueco. Pura, sin BD ni IA (R7–R9, R5).

export interface Hueco {
  persona_id: string;
  /** Solo para redactar la razón. */
  persona_nombre?: string;
  inicio: Date;
  fin: Date;
}
export interface ServicioLista { id: string; duracionMin: number; nombre: string }
export interface EntradaLista {
  id: string;
  servicio: ServicioLista;
  /** null = quien sea. */
  persona_id: string | null;
  /** 0 = domingo … 6 = sábado, en día local del negocio. */
  dias_semana: number[];
  /** 'HH:MM' (o 'HH:MM:SS') hora local. */
  hora_desde: string;
  hora_hasta: string;
  /** Último día local 'YYYY-MM-DD' (inclusive), o null. */
  hasta_fecha: string | null;
  estado: 'activa' | 'atendida' | 'retirada' | 'vencida';
  creado: Date;
  cliente: { nombre: string };
}
export interface EntradaCandidatos {
  hueco: Hueco;
  lista: EntradaLista[];
  zona: string;
  ahora: Date;
  /** Antelación mínima para proponer (R5). Por defecto 30. */
  margenMin?: number;
}
export interface Candidato {
  lista_espera_id: string;
  cliente: { nombre: string };
  servicio: ServicioLista;
  /** 1 = primero. */
  orden: number;
  razon: string;
}

const MIN = 60_000;

function parteLocal(d: Date, zona: string) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: zona, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  }).formatToParts(d);
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  const y = g('year'), mo = g('month'), da = g('day');
  return {
    fecha: `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`,
    diaSemana: new Date(Date.UTC(y, mo - 1, da)).getUTCDay(),
    minutos: g('hour') * 60 + g('minute'),
  };
}

function aMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m || 0);
}

function horaLegible(hhmm: string): string {
  const m = aMinutos(hhmm);
  const h12 = Math.floor(m / 60) % 12 || 12;
  const mm = m % 60;
  return mm === 0 ? `${h12}` : `${h12}:${String(mm).padStart(2, '0')}`;
}

/**
 * Orden R8:
 * 1) mejor encaje de hora = menor distancia (min) entre el inicio del hueco y el CENTRO de la franja que pidió;
 * 2) el servicio que llena más el hueco (mayor duración);
 * 3) se anotó antes. Empate total: orden de entrada (sort estable).
 */
export function elegirCandidatos(e: EntradaCandidatos): Candidato[] {
  const { hueco, lista, zona, ahora } = e;
  const margen = (e.margenMin ?? 30) * MIN;
  if (hueco.inicio.getTime() < ahora.getTime() + margen) return [];

  const local = parteLocal(hueco.inicio, zona);
  const largoHueco = hueco.fin.getTime() - hueco.inicio.getTime();

  const validos = lista
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => {
      if (x.estado !== 'activa') return false;
      if (x.servicio.duracionMin * MIN > largoHueco) return false;
      if (x.persona_id !== null && x.persona_id !== hueco.persona_id) return false;
      if (!x.dias_semana.includes(local.diaSemana)) return false;
      if (x.hasta_fecha !== null && local.fecha > x.hasta_fecha) return false;
      const desde = aMinutos(x.hora_desde), hasta = aMinutos(x.hora_hasta);
      return local.minutos >= desde && local.minutos < hasta;
    })
    .map(({ x, i }) => ({
      x, i,
      distancia: Math.abs(local.minutos - (aMinutos(x.hora_desde) + aMinutos(x.hora_hasta)) / 2),
    }));

  validos.sort((a, b) =>
    a.distancia - b.distancia ||
    b.x.servicio.duracionMin - a.x.servicio.duracionMin ||
    a.x.creado.getTime() - b.x.creado.getTime() ||
    a.i - b.i);

  return validos.map(({ x }, k) => {
    const franja = `entre ${horaLegible(x.hora_desde)} y ${horaLegible(x.hora_hasta)}`;
    const razon = x.persona_id === null
      ? `le sirve cualquiera, ${franja}`
      : `pidió a ${hueco.persona_nombre ?? 'esa persona'} ${franja}`;
    return { lista_espera_id: x.id, cliente: x.cliente, servicio: x.servicio, orden: k + 1, razon };
  });
}
