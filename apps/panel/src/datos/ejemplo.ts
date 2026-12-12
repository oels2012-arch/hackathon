/**
 * Datos de ejemplo (ficticios) para la demo mientras no existen las tablas `cita` (T-020) y
 * `lista_espera`/`oferta` (T-040). Mismos ids y nombres que la semilla de `db/clientes/semilla`.
 * Las citas se generan alrededor de "hoy" con un azar fijo: siempre salen iguales para el mismo día.
 * Este archivo SÍ lleva palabras de giro: son datos, no textos de pantalla.
 */
import type { Vocabulario } from '@deskathon/shared';

export interface PersonaEj { id: string; nombre: string; servicios: string[]; carga: number }
export interface ServicioEj { id: string; nombre: string; duracion_min: number; precio_centavos: number; peso: number }
export interface ClienteEj { id: string; nombre: string; ritmo: 'frecuente' | 'normal' | 'perdido' }
export interface CitaEj { id: string; persona_id: string; servicio_id: string; cliente_id: string; inicio: Date; fin: Date; estado: 'confirmada' | 'atendida' | 'cancelada' | 'no_vino'; /** T-022: cita real apartada desde la página. */ nueva?: boolean; origen?: string }
export interface EsperaEj { id: string; cliente_id: string; servicio_id: string; desde: Date; preferencia: string | null }
export interface OfertaEj { id: string; cliente_id: string; persona_id: string; servicio_id: string; inicio: Date; estado: 'pendiente' | 'aprobada' | 'rechazada' }

export interface Datos {
  negocio: { id: string; slug: string; nombre: string; giro: string; dueno: string; moneda: string; vocabulario: Vocabulario };
  abre: number; // hora
  cierra: number;
  dias: number[]; // 0 = domingo
  personas: PersonaEj[];
  servicios: ServicioEj[];
  clientes: ClienteEj[];
  citas: CitaEj[];
  espera: EsperaEj[];
  ofertas: OfertaEj[];
  /** Lugares del local (silla, mesa…) con su persona y su posición en el plano (0–1). Para el mapa del local. */
  lugares?: LugarEj[];
  /** Clientes que llegaron por primera vez esta semana (nombres). */
  nuevos?: string[];
  /** Notas del dueño por cliente (id → nota). */
  notas?: Record<string, string>;
  /** Turno de cada persona (nombre → [entra, sale] en horas). */
  turnos?: Record<string, [number, number]>;
}
export interface LugarEj { id: string; nombre: string; persona: string; x: number; y: number }

interface Plantilla extends Omit<Datos, 'citas' | 'espera' | 'ofertas'> {
  /** Hueco que se libera hoy y la persona de la lista de espera que puede tomarlo. */
  cancelacionHoy: { persona: string; hora: number; servicio: string; quienCancela: string; quienLlena: string };
  espera: { cliente: string; servicio: string; diasAtras: number; preferencia: string | null }[];
}

const NOMBRES_EXTRA = [
  'Daniel Ruiz', 'Andrés Vega', 'Óscar Medina', 'Raúl Castro', 'Emilio Navarro', 'Hugo Domínguez', 'Iván Ríos',
  'Sergio Luna', 'Pablo Herrera', 'Tomás Aguilar', 'Rodrigo Peña', 'Arturo Salinas', 'Mauricio León', 'Diego Campos',
  'Fernando Ibarra', 'Gael Ortega', 'Héctor Lozano', 'Joel Paredes', 'Kevin Rosales', 'Manuel Soto',
];

function cid(n: number, base = '60000000-0000-4000-8000-0000000000') {
  return `${base}${String(n).padStart(2, '0')}`;
}

const BARBERIA: Plantilla = {
  negocio: {
    id: '10000000-0000-4000-8000-000000000001', slug: 'el-guero-barberia', nombre: 'El Güero Barbería', giro: 'barbería', dueno: 'Don Beto', moneda: 'MXN',
    vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' },
  },
  abre: 10, cierra: 20, dias: [1, 2, 3, 4, 5, 6],
  personas: [
    { id: '20000000-0000-4000-8000-000000000001', nombre: 'Beto', servicios: ['s1', 's2', 's3'], carga: 0.82 },
    { id: '20000000-0000-4000-8000-000000000002', nombre: 'Toño', servicios: ['s1', 's3'], carga: 0.7 },
    { id: '20000000-0000-4000-8000-000000000003', nombre: 'Memo', servicios: ['s1', 's2', 's3'], carga: 0.58 },
  ],
  servicios: [
    { id: 's1', nombre: 'Corte', duracion_min: 30, precio_centavos: 15000, peso: 0.55 },
    { id: 's2', nombre: 'Barba', duracion_min: 20, precio_centavos: 10000, peso: 0.15 },
    { id: 's3', nombre: 'Corte + barba', duracion_min: 45, precio_centavos: 22000, peso: 0.3 },
  ],
  clientes: [
    { id: cid(1), nombre: 'José Luis Hernández', ritmo: 'frecuente' },
    { id: cid(2), nombre: 'Juan Carlos Ramírez', ritmo: 'normal' },
    { id: cid(3), nombre: 'Miguel Ángel Torres', ritmo: 'perdido' },
    { id: cid(4), nombre: 'Luis Fernando Gómez', ritmo: 'normal' },
    { id: cid(5), nombre: 'Ricardo Sánchez', ritmo: 'perdido' },
    { id: cid(6), nombre: 'Alejandro Flores', ritmo: 'frecuente' },
    { id: cid(7), nombre: 'Jorge Morales', ritmo: 'normal' },
    { id: cid(8), nombre: 'Eduardo Cruz', ritmo: 'frecuente' },
    { id: cid(9), nombre: 'Francisco Reyes', ritmo: 'perdido' },
    { id: cid(10), nombre: 'Santiago Mendoza', ritmo: 'normal' },
    ...NOMBRES_EXTRA.map((nombre, i) => ({ id: cid(11 + i), nombre, ritmo: (i % 5 === 0 ? 'perdido' : 'normal') as ClienteEj['ritmo'] })),
  ],
  cancelacionHoy: { persona: 'Toño', hora: 16, servicio: 's1', quienCancela: cid(2), quienLlena: cid(4) },
  espera: [
    { cliente: cid(4), servicio: 's1', diasAtras: 2, preferencia: 'Tardes' },
    { cliente: cid(7), servicio: 's3', diasAtras: 1, preferencia: 'Con Beto' },
    { cliente: cid(13), servicio: 's2', diasAtras: 3, preferencia: null },
    { cliente: cid(16), servicio: 's1', diasAtras: 0, preferencia: 'Sábado' },
  ],
  lugares: [
    { id: 'l1', nombre: 'Silla 1', persona: 'Beto', x: 0.2, y: 0.3 },
    { id: 'l2', nombre: 'Silla 2', persona: 'Toño', x: 0.5, y: 0.3 },
    { id: 'l3', nombre: 'Silla 3', persona: 'Memo', x: 0.8, y: 0.3 },
  ],
  nuevos: ['Gael Ortega', 'Kevin Rosales', 'Joel Paredes', 'Manuel Soto'],
  notas: { [cid(1)]: 'Prefiere degradado bajo y la barba cuadrada' },
  turnos: { Beto: [10, 20], Toño: [11, 19], Memo: [12, 20] },
};

const UNAS: Plantilla = {
  negocio: {
    id: '10000000-0000-4000-8000-000000000002', slug: 'unas-lupita', nombre: 'Uñas Lupita', giro: 'uñas', dueno: 'Lupita', moneda: 'MXN',
    vocabulario: { cliente: 'clienta', clientes: 'clientas', persona: 'manicurista', personas: 'manicuristas', lugar: 'mesa', lugares: 'mesas', servicio: 'servicio', servicios: 'servicios' },
  },
  abre: 11, cierra: 19, dias: [2, 3, 4, 5, 6],
  personas: [
    { id: '20000000-0000-4000-8000-000000000201', nombre: 'Lupita', servicios: ['u1', 'u2'], carga: 0.8 },
    { id: '20000000-0000-4000-8000-000000000202', nombre: 'Karla', servicios: ['u1'], carga: 0.65 },
  ],
  servicios: [
    { id: 'u1', nombre: 'Manicure', duracion_min: 45, precio_centavos: 25000, peso: 0.6 },
    { id: 'u2', nombre: 'Uñas acrílicas', duracion_min: 90, precio_centavos: 45000, peso: 0.4 },
  ],
  clientes: ['Daniela Ortiz', 'Valeria Castillo', 'Ximena Vargas', 'Fernanda Ríos', 'Paola Méndez', 'Andrea Luna', 'Sofía Herrera', 'Mariana Cruz', 'Regina Soto', 'Camila Ortega', 'Renata Peña', 'Lucía Navarro']
    .map((nombre, i) => ({ id: cid(i + 1, '60000000-0000-4000-8000-0000000002'), nombre, ritmo: (i % 4 === 3 ? 'perdido' : i % 3 === 0 ? 'frecuente' : 'normal') as ClienteEj['ritmo'] })),
  cancelacionHoy: { persona: 'Karla', hora: 15, servicio: 'u1', quienCancela: cid(2, '60000000-0000-4000-8000-0000000002'), quienLlena: cid(5, '60000000-0000-4000-8000-0000000002') },
  espera: [
    { cliente: cid(5, '60000000-0000-4000-8000-0000000002'), servicio: 'u1', diasAtras: 1, preferencia: 'Tardes' },
    { cliente: cid(9, '60000000-0000-4000-8000-0000000002'), servicio: 'u2', diasAtras: 2, preferencia: 'Con Lupita' },
  ],
  lugares: [
    { id: 'm1', nombre: 'Mesa 1', persona: 'Lupita', x: 0.3, y: 0.35 },
    { id: 'm2', nombre: 'Mesa 2', persona: 'Karla', x: 0.7, y: 0.35 },
  ],
  nuevos: ['Renata Peña', 'Lucía Navarro'],
  turnos: { Lupita: [11, 19], Karla: [12, 19] },
};

export const NEGOCIOS_EJEMPLO = { 'el-guero-barberia': BARBERIA, 'unas-lupita': UNAS } as const;
export type SlugEjemplo = keyof typeof NEGOCIOS_EJEMPLO;
export const SLUG_POR_DEFECTO: SlugEjemplo = 'el-guero-barberia';

/** Azar con semilla (mulberry32): mismos datos cada vez para el mismo día. */
function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function elegirPorPeso<T extends { peso: number }>(lista: T[], r: number): T {
  const total = lista.reduce((s, x) => s + x.peso, 0);
  let acc = 0;
  for (const x of lista) {
    acc += x.peso / total;
    if (r <= acc) return x;
  }
  return lista[lista.length - 1]!;
}

export function inicioDelDia(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function sumarDias(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Arma el negocio de ejemplo con ~10 semanas de historia y 1 semana por delante. */
export function crearDatos(slug: SlugEjemplo = 'el-guero-barberia', ahora: Date = new Date()): Datos {
  const p = NEGOCIOS_EJEMPLO[slug];
  const hoy = inicioDelDia(ahora);
  const rnd = azar(hoy.getFullYear() * 1000 + hoy.getMonth() * 40 + hoy.getDate() + slug.length);
  const citas: CitaEj[] = [];
  const activos = p.clientes.filter((c) => c.ritmo !== 'perdido');
  const perdidos = p.clientes.filter((c) => c.ritmo === 'perdido');
  const frecuentes = p.clientes.filter((c) => c.ritmo === 'frecuente');
  let n = 0;

  for (let d = -70; d <= 6; d++) {
    const dia = sumarDias(hoy, d);
    if (!p.dias.includes(dia.getDay())) continue;
    // Viernes y sábado más llenos; el futuro, menos (aún no reservan).
    const extra = dia.getDay() >= 5 ? 0.12 : 0;
    const futuro = d > 0 ? 0.45 + 0.08 * (6 - d) * 0.1 : 1;
    for (const persona of p.personas) {
      let minuto = p.abre * 60;
      while (minuto < p.cierra * 60) {
        const servicios = p.servicios.filter((s) => persona.servicios.includes(s.id));
        const servicio = elegirPorPeso(servicios, rnd());
        const fin = minuto + servicio.duracion_min;
        if (fin > p.cierra * 60) break;
        const ocupa = rnd() < (persona.carga + extra) * futuro;
        if (ocupa) {
          const r = rnd();
          // Los "perdidos" solo aparecen hace más de 40 días; los frecuentes se repiten más.
          const pool = d < -40 && r < 0.25 ? perdidos : r < 0.35 && frecuentes.length ? frecuentes : activos;
          const cliente = pool[Math.floor(rnd() * pool.length)]!;
          const inicio = new Date(dia);
          inicio.setMinutes(minuto);
          const finD = new Date(dia);
          finD.setMinutes(fin);
          const pasada = finD <= ahora;
          const q = rnd();
          const estado: CitaEj['estado'] = !pasada ? 'confirmada' : q < 0.05 ? 'cancelada' : q < 0.08 ? 'no_vino' : 'atendida';
          citas.push({ id: `c${++n}`, persona_id: persona.id, servicio_id: servicio.id, cliente_id: cliente.id, inicio, fin: finD, estado });
        }
        minuto = fin + (ocupa ? 0 : 10);
        minuto = Math.ceil(minuto / 10) * 10;
      }
    }
  }

  // La cancelación de hoy: el hueco que el llenahuecos quiere llenar.
  const can = p.cancelacionHoy;
  const personaCan = p.personas.find((x) => x.nombre === can.persona)!;
  const servCan = p.servicios.find((s) => s.id === can.servicio)!;
  // Hoy si aún no pasa la hora; si ya pasó (o hoy no abre), el siguiente día que abre.
  let diaCan = hoy;
  for (let i = 0; i < 8; i++) {
    const d = sumarDias(hoy, i);
    const ini = new Date(d);
    ini.setHours(can.hora, 0, 0, 0);
    if (p.dias.includes(d.getDay()) && ini > ahora) { diaCan = d; break; }
  }
  const iniCan = new Date(diaCan);
  iniCan.setHours(can.hora, 0, 0, 0);
  const finCan = new Date(iniCan.getTime() + servCan.duracion_min * 60000);
  // Quita lo que se traslape con ese hueco para esa persona.
  for (let i = citas.length - 1; i >= 0; i--) {
    const c = citas[i]!;
    if (c.persona_id === personaCan.id && c.inicio < finCan && c.fin > iniCan) citas.splice(i, 1);
  }
  {
    citas.push({ id: 'c-cancelada-hoy', persona_id: personaCan.id, servicio_id: servCan.id, cliente_id: can.quienCancela, inicio: iniCan, fin: finCan, estado: 'cancelada' });
  }
  citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  const espera: EsperaEj[] = p.espera.map((e, i) => ({ id: `e${i + 1}`, cliente_id: e.cliente, servicio_id: e.servicio, desde: sumarDias(ahora, -e.diasAtras), preferencia: e.preferencia }));
  const ofertas: OfertaEj[] = [{ id: 'o1', cliente_id: can.quienLlena, persona_id: personaCan.id, servicio_id: servCan.id, inicio: iniCan, estado: 'pendiente' }];

  const { cancelacionHoy: _c, espera: _e, ...base } = p;
  return { ...base, citas, espera, ofertas };
}
