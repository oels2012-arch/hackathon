/**
 * T-055 · Qué coreografía 3D acompaña cada respuesta o cambio de sección. Pura y ligera (no importa three).
 *
 * La elección sale del TIPO de dato (una cifra se arma con dígitos, columnas crecen en perspectiva, un ranking
 * desliza barras, una lista trae vidrios flotantes…) y ROTA dentro de las que le quedan para que nunca se repita
 * la misma dos veces seguidas.
 */
import { ICONOS_DE, type Icono3D } from './iconos';

export const COREOS = [
  'icono',      // ícono 3D en tubo (de los SVG del panel) que gira y aterriza
  'orbita',     // ícono con anillos que lo orbitan (giroscopio) y se acomodan
  'digitos',    // la cifra se arma con dígitos 3D que caen y encajan; luego queda el texto real
  'flip',       // la cifra entra con fichas que voltean (tipo aeropuerto) barajando dígitos
  'particulas', // partículas que vuelan y forman el número o el ícono
  'monedas',    // monedas que caen y se apilan a los lados de la cifra de dinero
  'columnas',   // columnas 3D que crecen en perspectiva, la cámara hace paneo y se aplanan en la gráfica
  'barras',     // barras horizontales 3D que se deslizan en perspectiva y se aplanan en el ranking
  'cinta',      // cinta 3D que se dibuja (la ruta del dato) y se asienta en la línea
  'vidrio',     // láminas de vidrio inclinadas que llegan desde el fondo (sin borde: no parecen tarjetas)
  'destellos',  // confeti sutil de destellos ✦ desde lo protagonista
] as const;
export type Coreo = (typeof COREOS)[number];

/** Forma del dato (igual que vistas/Respuesta.formaDe), más 'seccion' para un cambio de sección sin gráfica. */
export type FormaDato = 'cifra' | 'cifra-par' | 'columnas' | 'area' | 'barras' | 'partes' | 'tabla' | 'ficha' | 'lista' | 'sugeridas' | 'seccion';

export interface Pista {
  forma: FormaDato;
  /** Tema (ventas, citas, clientes, equipo, config, hoy). */
  tema?: string | null;
  dinero?: boolean;
  /** Hay algo resaltado (día preguntado, el primero del ranking…). */
  protagonista?: boolean;
  /** La pieza vive en un hueco propio (respuesta) o es de paso (escena). */
  conHueco?: boolean;
}

export interface Plan {
  coreo: Coreo;
  icono: Icono3D;
  /** Destellos al final sobre lo protagonista (solo si la principal no es ya destellos). */
  remate: boolean;
  /** La coreografía usa el hueco del emblema (ícono, órbita, partículas del ícono). */
  emblema: boolean;
}

/** Candidatas por forma: primero las propias del dato; luego las de acompañamiento. */
export function candidatas(p: Pista): Coreo[] {
  switch (p.forma) {
    case 'cifra': return p.dinero ? ['digitos', 'monedas', 'flip', 'particulas', 'icono', 'orbita'] : ['digitos', 'flip', 'particulas', 'orbita', 'icono'];
    case 'cifra-par': return ['monedas', 'digitos', 'flip', 'particulas', 'icono'];
    case 'columnas': return ['columnas', 'cinta', 'icono', 'destellos', 'orbita'];
    case 'area': return ['cinta', 'vidrio', 'icono', 'particulas'];
    case 'barras': return ['barras', 'vidrio', 'icono', 'destellos', 'orbita'];
    case 'partes': return ['barras', 'orbita', 'vidrio', 'icono'];
    case 'tabla': case 'lista': return ['vidrio', 'icono', 'cinta', 'orbita', 'particulas'];
    case 'ficha': return ['vidrio', 'orbita', 'particulas', 'icono'];
    case 'sugeridas': return ['orbita', 'particulas', 'vidrio'];
    case 'seccion': return ['icono', 'vidrio', 'orbita', 'cinta', 'particulas'];
  }
}

/** Las que usan el hueco del emblema (si la pantalla no tiene hueco, se juegan "de paso"). */
const CON_EMBLEMA: ReadonlySet<Coreo> = new Set(['icono', 'orbita']);
/** Las de partículas usan el emblema cuando no hay cifra que formar. */
const formaCifra = (f: FormaDato) => f === 'cifra' || f === 'cifra-par';

/** Memoria de la rotación (por pestaña). */
const memoria = { ultimas: [] as Coreo[], vuelta: 0, iconos: {} as Record<string, number> };

/** Para las pruebas. */
export function reiniciarRotacion() { memoria.ultimas = []; memoria.vuelta = 0; memoria.iconos = {}; }

/**
 * Elige la siguiente coreografía. Nunca repite la anterior; evita las 3 últimas si hay con qué.
 * La primera candidata (la del dato) gana a menos que se haya usado hace poco.
 */
export function elegir(p: Pista): Plan {
  // Para revisar una coreografía en particular: ?tres=<nombre> (la pone primero en la lista).
  const forzada = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tres') : null;
  const lista = forzada && (COREOS as readonly string[]).includes(forzada) ? [forzada as Coreo] : candidatas(p);
  const recientes = memoria.ultimas.slice(-3);
  const anterior = memoria.ultimas.at(-1);
  // Recorre desde un punto que avanza con cada elección (así las de acompañamiento también salen).
  const n = lista.length;
  const inicio = memoria.vuelta % 2 === 0 ? 0 : memoria.vuelta % n;
  let coreo: Coreo | undefined;
  for (let k = 0; k < n && !coreo; k++) { const c = lista[(inicio + k) % n]!; if (!recientes.includes(c)) coreo = c; }
  for (let k = 0; k < n && !coreo; k++) { const c = lista[(inicio + k) % n]!; if (c !== anterior) coreo = c; }
  coreo ??= lista[0]!;
  memoria.ultimas.push(coreo);
  if (memoria.ultimas.length > 6) memoria.ultimas.shift();
  memoria.vuelta++;

  const tema = p.tema && ICONOS_DE[p.tema] ? p.tema : 'otro';
  const opciones = p.dinero && tema !== 'ventas' ? ['dinero' as Icono3D, ...ICONOS_DE[tema]!] : ICONOS_DE[tema]!;
  const i = memoria.iconos[tema] ?? 0;
  memoria.iconos[tema] = i + 1;
  const icono = opciones[i % opciones.length]!;

  const emblema = Boolean(p.conHueco) && (CON_EMBLEMA.has(coreo) || (coreo === 'particulas' && !formaCifra(p.forma)));
  const remate = Boolean(p.protagonista) && coreo !== 'destellos' && ['columnas', 'barras', 'digitos', 'flip', 'monedas', 'cinta'].includes(coreo);
  return { coreo, icono, remate, emblema };
}

/** La coreografía que de verdad se juega según lo que hay en pantalla (si falta su ancla, una que sí cabe). */
export function coreoEfectivo(c: Coreo, hay: { dato: boolean; verticales: boolean; horizontales: boolean }): Coreo {
  if ((c === 'digitos' || c === 'flip' || c === 'monedas') && !hay.dato) return 'particulas';
  if (c === 'columnas' && !hay.verticales) return hay.horizontales ? 'barras' : 'icono';
  if (c === 'barras' && !hay.horizontales) return hay.verticales ? 'columnas' : 'vidrio';
  return c;
}

/** La misma pantalla (llave) siempre recibe el mismo plan (React puede pintar dos veces en desarrollo). */
const porLlave = new Map<string, Plan>();
const porObjeto = new WeakMap<object, Plan>();
export function planPara(llave: string | object, p: Pista): Plan {
  const ya = typeof llave === 'string' ? porLlave.get(llave) : porObjeto.get(llave);
  if (ya) return ya;
  const plan = elegir(p);
  if (typeof llave === 'string') {
    porLlave.set(llave, plan);
    if (porLlave.size > 24) porLlave.delete(porLlave.keys().next().value!);
  } else porObjeto.set(llave, plan);
  return plan;
}
