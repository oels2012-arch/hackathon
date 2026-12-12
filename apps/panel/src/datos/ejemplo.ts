/**
 * Datos de ejemplo (ficticios) para la demo mientras no existen las tablas `cita` (T-020) y
 * `lista_espera`/`oferta` (T-040). Mismos ids y nombres que la semilla de `db/clientes/semilla` (los primeros 30 clientes,
 * los 3 primeros servicios y las 3 personas).
 *
 * T-044 · Historia creíble: ~100 días hacia atrás y 1 semana por delante, ~170 clientes con nombres mexicanos y un ritmo
 * propio (el más fiel viene cada 4–5 días: ~15–22 visitas en 3 meses), barbero y servicio favorito, hora preferida,
 * cancelaciones (~6 %), "no vino" (~3 %) y clientes de paso (sin cita). Viernes y sábado más llenos.
 * Todo con semilla fija y anclado al calendario (la historia de cada cliente no cambia de un día a otro); los perdidos y los
 * nuevos se cuentan desde hoy, para que la demo siempre tenga caras nuevas esta semana.
 * Este archivo SÍ lleva palabras de giro: son datos, no textos de pantalla.
 */
import type { Vocabulario } from '@deskathon/shared';

export type Ritmo = 'consentido' | 'frecuente' | 'normal' | 'ocasional' | 'perdido' | 'nuevo' | 'paso';
export interface PersonaEj { id: string; nombre: string; servicios: string[]; carga: number }
export interface ServicioEj { id: string; nombre: string; duracion_min: number; precio_centavos: number; peso: number }
export interface ClienteEj { id: string; nombre: string; ritmo: Ritmo }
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
  /** Dirección y teléfono del local (para "¿dónde estamos?"). */
  local?: { direccion: string; telefono: string };
}
export interface LugarEj { id: string; nombre: string; persona: string; x: number; y: number }

interface Plantilla extends Omit<Datos, 'citas' | 'espera' | 'ofertas' | 'nuevos'> {
  /** Hueco que se libera hoy y la persona de la lista de espera que puede tomarlo. */
  cancelacionHoy: { persona: string; hora: number; servicio: string; quienCancela: string; quienLlena: string };
  espera: { cliente: string; servicio: string; diasAtras: number; preferencia: string | null }[];
  /** Clientes de paso (sin cita, no se guardan como clientes) en un día normal. */
  dePaso: number;
}

/** Id de cliente: mismos que la semilla para los primeros (…000000000001). */
function cid(n: number, base = '60000000-0000-4000-8000-') {
  return `${base}${String(n).padStart(12, '0')}`;
}
const ID_DE_PASO = '60000000-0000-4000-8000-0000000009ff';

// ── Azar con semilla ──────────────────────────────────────────────────────────────────────────────────────
const SEMILLA = 20261212;

/** mulberry32. */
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
/** Número fijo en [0, 1) para unos enteros (mismo resultado siempre). */
function h(...xs: number[]): number {
  let s = SEMILLA;
  for (const x of xs) s = Math.imul(s ^ (x + 0x9e3779b9), 0x85ebca6b) ^ (s >>> 13);
  return azar(s)();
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

// ── Nombres ───────────────────────────────────────────────────────────────────────────────────────────────
const PRIMEROS_30: [string, Ritmo][] = [
  ['José Luis Hernández', 'consentido'], ['Juan Carlos Ramírez', 'frecuente'], ['Miguel Ángel Torres', 'perdido'], ['Luis Fernando Gómez', 'frecuente'],
  ['Ricardo Sánchez', 'perdido'], ['Alejandro Flores', 'consentido'], ['Jorge Morales', 'normal'], ['Eduardo Cruz', 'frecuente'],
  ['Francisco Reyes', 'perdido'], ['Santiago Mendoza', 'normal'], ['Daniel Ruiz', 'perdido'], ['Andrés Vega', 'frecuente'],
  ['Óscar Medina', 'normal'], ['Raúl Castro', 'normal'], ['Emilio Navarro', 'ocasional'], ['Hugo Domínguez', 'perdido'],
  ['Iván Ríos', 'normal'], ['Sergio Luna', 'frecuente'], ['Pablo Herrera', 'normal'], ['Tomás Aguilar', 'ocasional'],
  ['Rodrigo Peña', 'perdido'], ['Arturo Salinas', 'consentido'], ['Mauricio León', 'normal'], ['Diego Campos', 'frecuente'],
  ['Fernando Ibarra', 'ocasional'], ['Gael Ortega', 'nuevo'], ['Héctor Lozano', 'normal'], ['Joel Paredes', 'nuevo'],
  ['Kevin Rosales', 'nuevo'], ['Manuel Soto', 'nuevo'],
];
const NOMBRES = [
  'Adrián', 'Alan', 'Alberto', 'Alfonso', 'Antonio', 'Armando', 'Benjamín', 'Bruno', 'Carlos', 'César', 'Christian', 'Cristóbal',
  'David', 'Emiliano', 'Enrique', 'Erick', 'Ernesto', 'Esteban', 'Fabián', 'Felipe', 'Gabriel', 'Gerardo', 'Gilberto', 'Gonzalo',
  'Guillermo', 'Gustavo', 'Ignacio', 'Isaac', 'Jaime', 'Javier', 'Jesús', 'Joaquín', 'Jonathan', 'Julio', 'Leonardo', 'Lorenzo',
  'Marco Antonio', 'Mario', 'Martín', 'Matías', 'Moisés', 'Nicolás', 'Octavio', 'Omar', 'Orlando', 'Patricio', 'Rafael', 'Ramón',
  'Rubén', 'Salvador', 'Samuel', 'Saúl', 'Sebastián', 'Ulises', 'Valentín', 'Víctor', 'Alexis', 'Brandon', 'Axel', 'Iker',
];
const APELLIDOS = [
  'García', 'Martínez', 'López', 'González', 'Pérez', 'Rodríguez', 'Jiménez', 'Ramos', 'Vázquez', 'Castillo', 'Ortiz', 'Gutiérrez',
  'Chávez', 'Ramírez', 'Romero', 'Álvarez', 'Mendoza', 'Moreno', 'Silva', 'Rojas', 'Contreras', 'Guerrero', 'Estrada', 'Delgado',
  'Cervantes', 'Fuentes', 'Cabrera', 'Carrillo', 'Espinoza', 'Valdez', 'Juárez', 'Trejo', 'Bautista', 'Zamora', 'Acosta', 'Velázquez',
  'Montes', 'Sandoval', 'Rangel', 'Pacheco', 'Escobar', 'Figueroa', 'Villarreal', 'Cortés', 'Maldonado', 'Arellano', 'Beltrán', 'Solís',
];
/** Reparto de ritmos de los clientes extra (de 140). */
const RITMOS_EXTRA: [Ritmo, number][] = [['consentido', 1], ['frecuente', 13], ['normal', 58], ['ocasional', 40], ['perdido', 18], ['nuevo', 10]];

function clientesExtra(cuantos: number, desde: number, usados: Set<string>): ClienteEj[] {
  const r = azar(SEMILLA + 7);
  const ritmos: Ritmo[] = RITMOS_EXTRA.flatMap(([x, n]) => Array<Ritmo>(n).fill(x));
  const out: ClienteEj[] = [];
  for (let i = 0; out.length < cuantos && i < 5000; i++) {
    const nombre = `${NOMBRES[Math.floor(r() * NOMBRES.length)]} ${APELLIDOS[Math.floor(r() * APELLIDOS.length)]}`;
    if (usados.has(nombre)) continue;
    usados.add(nombre);
    out.push({ id: cid(desde + out.length), nombre, ritmo: ritmos[out.length % ritmos.length]! });
  }
  // Mezcla fija de ritmos para que no queden en bloque (Fisher-Yates: igual en todos los navegadores; un sort al azar no).
  const rr = azar(SEMILLA + 11);
  const rs = out.map((c) => c.ritmo);
  for (let i = rs.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [rs[i], rs[j]] = [rs[j]!, rs[i]!]; }
  return out.map((c, i) => ({ ...c, ritmo: rs[i]! }));
}

const CLIENTES_BARBERIA: ClienteEj[] = (() => {
  const base = PRIMEROS_30.map(([nombre, ritmo], i) => ({ id: cid(i + 1), nombre, ritmo }));
  const usados = new Set(base.map((c) => c.nombre));
  return [...base, ...clientesExtra(140, 31, usados)];
})();

const BARBERIA: Plantilla = {
  negocio: {
    id: '10000000-0000-4000-8000-000000000001', slug: 'el-guero-barberia', nombre: 'El Güero Barbería', giro: 'barbería', dueno: 'Don Beto', moneda: 'MXN',
    vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' },
  },
  abre: 10, cierra: 20, dias: [1, 2, 3, 4, 5, 6],
  personas: [
    { id: '20000000-0000-4000-8000-000000000001', nombre: 'Beto', servicios: ['s1', 's2', 's3', 's4', 's5', 's6', 's7'], carga: 0.36 },
    { id: '20000000-0000-4000-8000-000000000002', nombre: 'Toño', servicios: ['s1', 's2', 's3', 's4', 's5', 's7'], carga: 0.4 },
    { id: '20000000-0000-4000-8000-000000000003', nombre: 'Memo', servicios: ['s1', 's2', 's3', 's4', 's5', 's7'], carga: 0.24 },
  ],
  // Los 3 primeros = semilla de la base (mismo precio). `peso` = qué tanto se pide.
  servicios: [
    { id: 's1', nombre: 'Corte', duracion_min: 30, precio_centavos: 15000, peso: 0.36 },
    { id: 's2', nombre: 'Barba', duracion_min: 20, precio_centavos: 10000, peso: 0.1 },
    { id: 's3', nombre: 'Corte + barba', duracion_min: 45, precio_centavos: 22000, peso: 0.22 },
    { id: 's4', nombre: 'Degradado', duracion_min: 40, precio_centavos: 18000, peso: 0.16 },
    { id: 's5', nombre: 'Corte de niño', duracion_min: 25, precio_centavos: 12000, peso: 0.08 },
    { id: 's6', nombre: 'Afeitado clásico', duracion_min: 30, precio_centavos: 16000, peso: 0.05 },
    { id: 's7', nombre: 'Cejas', duracion_min: 10, precio_centavos: 5000, peso: 0.03 },
  ],
  clientes: CLIENTES_BARBERIA,
  cancelacionHoy: { persona: 'Toño', hora: 16, servicio: 's1', quienCancela: cid(2), quienLlena: cid(4) },
  espera: [
    { cliente: cid(4), servicio: 's1', diasAtras: 2, preferencia: 'Tardes' },
    { cliente: cid(7), servicio: 's3', diasAtras: 1, preferencia: 'Con Beto' },
    { cliente: cid(13), servicio: 's2', diasAtras: 3, preferencia: null },
    { cliente: cid(16), servicio: 's1', diasAtras: 0, preferencia: 'Sábado' },
    { cliente: cid(19), servicio: 's4', diasAtras: 4, preferencia: 'Con Toño' },
    { cliente: cid(27), servicio: 's5', diasAtras: 1, preferencia: 'Mañanas' },
  ],
  lugares: [
    { id: 'l1', nombre: 'Silla 1', persona: 'Beto', x: 0.2, y: 0.3 },
    { id: 'l2', nombre: 'Silla 2', persona: 'Toño', x: 0.5, y: 0.3 },
    { id: 'l3', nombre: 'Silla 3', persona: 'Memo', x: 0.8, y: 0.3 },
  ],
  notas: {
    [cid(1)]: 'Prefiere degradado bajo y la barba cuadrada',
    [cid(6)]: 'Siempre con Toño; le gusta platicar de futbol',
    [cid(22)]: 'Trae a su hijo cada mes (corte de niño)',
  },
  turnos: { Beto: [10, 20], Toño: [11, 19], Memo: [12, 20] },
  local: { direccion: 'Av. Juárez 214, Centro', telefono: '55 1234 5678' },
  dePaso: 7,
};

const UNAS: Plantilla = {
  negocio: {
    id: '10000000-0000-4000-8000-000000000002', slug: 'unas-lupita', nombre: 'Uñas Lupita', giro: 'uñas', dueno: 'Lupita', moneda: 'MXN',
    vocabulario: { cliente: 'clienta', clientes: 'clientas', persona: 'manicurista', personas: 'manicuristas', lugar: 'mesa', lugares: 'mesas', servicio: 'servicio', servicios: 'servicios' },
  },
  abre: 11, cierra: 19, dias: [2, 3, 4, 5, 6],
  personas: [
    { id: '20000000-0000-4000-8000-000000000201', nombre: 'Lupita', servicios: ['u1', 'u2'], carga: 0.55 },
    { id: '20000000-0000-4000-8000-000000000202', nombre: 'Karla', servicios: ['u1'], carga: 0.45 },
  ],
  servicios: [
    { id: 'u1', nombre: 'Manicure', duracion_min: 45, precio_centavos: 25000, peso: 0.6 },
    { id: 'u2', nombre: 'Uñas acrílicas', duracion_min: 90, precio_centavos: 45000, peso: 0.4 },
  ],
  clientes: ['Daniela Ortiz', 'Valeria Castillo', 'Ximena Vargas', 'Fernanda Ríos', 'Paola Méndez', 'Andrea Luna', 'Sofía Herrera', 'Mariana Cruz', 'Regina Soto', 'Camila Ortega', 'Renata Peña', 'Lucía Navarro']
    .map((nombre, i) => ({ id: `60000000-0000-4000-8000-0000000002${String(i + 1).padStart(2, '0')}`, nombre, ritmo: (i % 4 === 3 ? 'perdido' : i % 3 === 0 ? 'frecuente' : i >= 10 ? 'nuevo' : 'normal') as Ritmo })),
  cancelacionHoy: { persona: 'Karla', hora: 15, servicio: 'u1', quienCancela: '60000000-0000-4000-8000-000000000202', quienLlena: '60000000-0000-4000-8000-000000000205' },
  espera: [
    { cliente: '60000000-0000-4000-8000-000000000205', servicio: 'u1', diasAtras: 1, preferencia: 'Tardes' },
    { cliente: '60000000-0000-4000-8000-000000000209', servicio: 'u2', diasAtras: 2, preferencia: 'Con Lupita' },
  ],
  lugares: [
    { id: 'm1', nombre: 'Mesa 1', persona: 'Lupita', x: 0.3, y: 0.35 },
    { id: 'm2', nombre: 'Mesa 2', persona: 'Karla', x: 0.7, y: 0.35 },
  ],
  turnos: { Lupita: [11, 19], Karla: [12, 19] },
  dePaso: 1,
};

export const NEGOCIOS_EJEMPLO = { 'el-guero-barberia': BARBERIA, 'unas-lupita': UNAS } as const;
export type SlugEjemplo = keyof typeof NEGOCIOS_EJEMPLO;
export const SLUG_POR_DEFECTO: SlugEjemplo = 'el-guero-barberia';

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

/** Número de día del calendario (no cambia con la hora ni con el horario de verano). */
const numDia = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

/** Días de historia hacia atrás (~3 meses) y por delante. */
export const DIAS_HISTORIA = 100;
const DIAS_ADELANTE = 7;

/** Cada cuánto viene (días) según su ritmo, y cuándo dejó de venir / empezó a venir. */
interface Perfil { ciclo: number; fase: number; persona: number; servicio: number; hora: number; hastaHace?: number; desdeHace?: number }

const CICLO: Record<Exclude<Ritmo, 'paso'>, [number, number]> = {
  consentido: [4, 5], frecuente: [7, 10], normal: [10, 16], ocasional: [20, 35], perdido: [12, 20], nuevo: [10, 18],
};

/** Qué tanto se llena cada día de la semana (dom…sáb). */
const DIA_FUERZA = [0, 0.75, 0.8, 0.9, 1, 1.3, 1.45];
/** Hora preferida de llegada (peso por franja). Más gente en la tarde y al salir del trabajo. */
const FRANJAS = [{ h: 10.5, peso: 0.2 }, { h: 12.5, peso: 0.18 }, { h: 15, peso: 0.25 }, { h: 17.5, peso: 0.37 }];

/** Índice de la persona, según cuánto trabajo carga cada una. */
const quienPorCarga = (p: Plantilla, r: number) => p.personas.indexOf(elegirPorPeso(p.personas.map((x) => ({ x, peso: x.carga })), r).x);

function perfil(p: Plantilla, c: ClienteEj, i: number): Perfil {
  const r = (k: number) => h(i, k);
  const ritmo = c.ritmo === 'paso' ? 'normal' : c.ritmo;
  const [a, b] = CICLO[ritmo];
  const ciclo = a + Math.floor(r(1) * (b - a + 1));
  const persona = quienPorCarga(p, r(2));
  const suyos = p.servicios.filter((s) => p.personas[persona]!.servicios.includes(s.id));
  const servicio = p.servicios.indexOf(elegirPorPeso(suyos, r(3)));
  const franja = elegirPorPeso(FRANJAS, r(4));
  return {
    ciclo, fase: Math.floor(r(5) * ciclo), persona, servicio, hora: franja.h + (r(6) - 0.5) * 2,
    ...(c.ritmo === 'perdido' ? { hastaHace: 35 + Math.floor(r(7) * 55) } : {}),
    ...(c.ritmo === 'nuevo' ? { desdeHace: Math.floor(r(8) * 20) } : {}),
  };
}

interface Pedido { cliente: number; servicio: number; persona: number; hora: number; dePaso: boolean; k: number }

/** Arma el negocio de ejemplo con ~100 días de historia y 1 semana por delante. */
export function crearDatos(slug: SlugEjemplo = 'el-guero-barberia', ahora: Date = new Date()): Datos {
  const p = NEGOCIOS_EJEMPLO[slug];
  const hoy = inicioDelDia(ahora);
  const nHoy = numDia(hoy);
  const abre = (dow: number) => p.dias.includes(dow);
  const perfiles = p.clientes.map((c, i) => perfil(p, c, i));

  // 1) Quién quiere venir cada día.
  const pedidos = new Map<number, Pedido[]>();
  const pedir = (dia: number, x: Pedido) => { const l = pedidos.get(dia) ?? []; l.push(x); pedidos.set(dia, l); };
  p.clientes.forEach((c, i) => {
    if (c.ritmo === 'paso') return;
    const f = perfiles[i]!;
    const desde = nHoy - DIAS_HISTORIA;
    const hasta = nHoy + DIAS_ADELANTE;
    const kMin = Math.floor((desde - f.fase) / f.ciclo) - 1;
    const kMax = Math.ceil((hasta - f.fase) / f.ciclo) + 1;
    for (let k = kMin; k <= kMax; k++) {
      let dia = f.fase + k * f.ciclo + Math.round((h(i, k, 9) - 0.5) * f.ciclo * 0.35);
      // Cae en día cerrado: se pasa al día anterior o al siguiente que abre.
      for (let t = 0; t < 3 && !abre(new Date(dia * 86400000).getUTCDay()); t++) dia += h(i, k, 10) < 0.5 ? -1 : 1;
      // Muchos se esperan al viernes o al sábado.
      const dow = new Date(dia * 86400000).getUTCDay();
      if (dow >= 1 && dow <= 3 && h(i, k, 20) < 0.25) dia += (h(i, k, 21) < 0.5 ? 5 : 6) - dow;
      if (dia < desde || dia > hasta || !abre(new Date(dia * 86400000).getUTCDay())) continue;
      if (f.hastaHace !== undefined && dia > nHoy - f.hastaHace) continue;
      if (f.desdeHace !== undefined && dia < nHoy - f.desdeHace) continue;
      // A veces pide otro servicio u otra persona (no siempre lo mismo).
      const otroServ = h(i, k, 11) < 0.22;
      const otraPers = h(i, k, 12) < 0.15;
      const persona = otraPers ? Math.floor(h(i, k, 13) * p.personas.length) : f.persona;
      const suyos = p.servicios.filter((s) => p.personas[persona]!.servicios.includes(s.id));
      const servicio = otroServ || !suyos.includes(p.servicios[f.servicio]!) ? p.servicios.indexOf(elegirPorPeso(suyos, h(i, k, 14))) : f.servicio;
      pedir(dia, { cliente: i, servicio, persona, hora: f.hora + (h(i, k, 15) - 0.5) * 1.5, dePaso: false, k });
    }
    // El nuevo: su primera visita es justo el día que llegó.
    if (f.desdeHace !== undefined) {
      let dia = nHoy - f.desdeHace;
      while (!abre(new Date(dia * 86400000).getUTCDay())) dia--;
      if (!(pedidos.get(dia) ?? []).some((x) => x.cliente === i)) pedir(dia, { cliente: i, servicio: f.servicio, persona: f.persona, hora: f.hora, dePaso: false, k: -1 });
    }
  });

  // 2) Se acomodan en la agenda de cada persona (sin encimarse, dentro de su turno).
  const citas: CitaEj[] = [];
  let n = 0;
  for (let dia = nHoy - DIAS_HISTORIA; dia <= nHoy + DIAS_ADELANTE; dia++) {
    const fecha = sumarDias(hoy, dia - nHoy);
    const dow = fecha.getDay();
    if (!abre(dow)) continue;
    const enDias = dia - nHoy;
    const lista = [...(pedidos.get(dia) ?? [])];
    // Lo de mañana en adelante: no todos han apartado todavía.
    const aparto = (x: Pedido) => enDias <= 0 || h(x.cliente, x.k, 16) < Math.max(0.3, 0.92 - enDias * 0.09);
    const reservados = lista.filter(aparto);
    // Clientes de paso (solo días que ya pasaron u hoy).
    const paso: Pedido[] = [];
    if (p.dePaso > 0 && enDias <= 0) {
      const cuantos = Math.round(p.dePaso * DIA_FUERZA[dow]! * (0.7 + h(dia, 21) * 0.6));
      for (let j = 0; j < cuantos; j++) {
        const persona = quienPorCarga(p, h(dia, j, 22));
        const suyos = p.servicios.filter((s) => p.personas[persona]!.servicios.includes(s.id));
        paso.push({ cliente: -1, servicio: p.servicios.indexOf(elegirPorPeso(suyos, h(dia, j, 23))), persona, hora: p.abre + h(dia, j, 24) * (p.cierra - p.abre - 0.5), dePaso: true, k: j });
      }
    }
    const delDia = [...reservados, ...paso].sort((a, b) => a.hora - b.hora);

    const ocupado: [number, number][][] = p.personas.map(() => []);
    const libre = (k: number, ini: number, fin: number) => ocupado[k]!.every(([a, b]) => fin <= a || ini >= b);
    for (const x of delDia) {
      const s = p.servicios[x.servicio]!;
      const quiere = Math.round((x.hora * 60) / 10) * 10;
      const orden = [x.persona, ...p.personas.map((_, k) => k).filter((k) => k !== x.persona)];
      let lugar: { k: number; ini: number } | null = null;
      for (const k of x.dePaso ? orden : orden.slice(0, 1).concat(h(x.cliente, x.k, 18) < 0.5 ? orden.slice(1) : [])) {
        const persona = p.personas[k]!;
        if (!persona.servicios.includes(s.id)) continue;
        const [entra, sale] = p.turnos?.[persona.nombre] ?? [p.abre, p.cierra];
        for (const delta of [0, 10, -10, 20, -20, 30, -30, 40, 50, 60, -40, -60, 70, 80, 90, 100, 110, 120]) {
          const ini = quiere + delta;
          if (ini < entra * 60 || ini + s.duracion_min > sale * 60) continue;
          if (libre(k, ini, ini + s.duracion_min)) { lugar = { k, ini }; break; }
        }
        if (lugar) break;
      }
      if (!lugar) continue;
      ocupado[lugar.k]!.push([lugar.ini, lugar.ini + s.duracion_min]);
      const inicio = new Date(fecha);
      inicio.setMinutes(lugar.ini);
      const fin = new Date(fecha);
      fin.setMinutes(lugar.ini + s.duracion_min);
      // El de paso solo existe si ya llegó (no hay "de paso" en el futuro).
      if (x.dePaso && inicio > ahora) continue;
      const q = h(dia, x.cliente, x.k, 19);
      const estado: CitaEj['estado'] = fin > ahora ? 'confirmada' : x.dePaso ? 'atendida' : q < 0.06 ? 'cancelada' : q < 0.09 ? 'no_vino' : 'atendida';
      citas.push({ id: `c${++n}`, persona_id: p.personas[lugar.k]!.id, servicio_id: s.id, cliente_id: x.dePaso ? ID_DE_PASO : p.clientes[x.cliente]!.id, inicio, fin, estado });
    }
  }

  // 3) La cancelación de hoy: el lugar que la lista de espera quiere llenar.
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
  citas.push({ id: 'c-cancelada-hoy', persona_id: personaCan.id, servicio_id: servCan.id, cliente_id: can.quienCancela, inicio: iniCan, fin: finCan, estado: 'cancelada' });
  citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  const espera: EsperaEj[] = p.espera.map((e, i) => ({ id: `e${i + 1}`, cliente_id: e.cliente, servicio_id: e.servicio, desde: sumarDias(ahora, -e.diasAtras), preferencia: e.preferencia }));
  const ofertas: OfertaEj[] = [{ id: 'o1', cliente_id: can.quienLlena, persona_id: personaCan.id, servicio_id: servCan.id, inicio: iniCan, estado: 'pendiente' }];

  // Caras nuevas de esta semana: su primera visita fue en los últimos 7 días.
  const primera = new Map<string, Date>();
  for (const c of citas) if (c.estado === 'atendida' && c.cliente_id !== ID_DE_PASO && !primera.has(c.cliente_id)) primera.set(c.cliente_id, c.inicio);
  const hace7 = sumarDias(hoy, -6);
  const nuevos = p.clientes.filter((c) => { const f = primera.get(c.id); return f && f >= hace7 && f <= ahora; }).map((c) => c.nombre);

  const { cancelacionHoy: _c, espera: _e, dePaso: _p, ...base } = p;
  return { ...base, clientes: p.clientes.map((c) => ({ ...c })), citas, espera, ofertas, nuevos, notas: { ...(p.notas ?? {}) } };
}

/** Ventas sin cita (cliente de paso): cuentan en ventas y en la agenda, pero no son un cliente de la lista. */
export const esDePaso = (clienteId: string) => clienteId === ID_DE_PASO;
export const NOMBRE_DE_PASO = 'Cliente de paso';
