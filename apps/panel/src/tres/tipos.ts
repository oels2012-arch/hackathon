/** T-055 · Tipos que comparten la parte ligera (medir, Capa3D) y el motor 3D (que trae three). Solo tipos. */
import type { Coreo } from './elegir';
import type { Icono3D } from './iconos';

export type Rgb = [number, number, number];

/** Caja en px CSS, relativa a la esquina del lienzo (x, y = esquina superior izquierda). */
export interface Caja { x: number; y: number; w: number; h: number }

export interface Anclas {
  W: number;
  H: number;
  /** Hueco propio del emblema (respuesta). */
  emblema?: Caja;
  titulo?: Caja;
  /** La cifra protagonista: dónde queda el texto final y con qué letra. */
  dato?: { cx: number; cy: number; texto: string; fuente: string; tam: number; espaciado: number; color: Rgb };
  /** Columnas (crecen hacia arriba). */
  verticales?: { cajas: Caja[]; colores: Rgb[]; prota: number };
  /** Barras horizontales o segmentos de partes (crecen hacia la derecha). */
  horizontales?: { cajas: Caja[]; colores: Rgb[]; prota: number };
  /** Línea de una serie larga (área), en px del lienzo. */
  linea?: { puntos: [number, number][]; grosor: number };
  /** Donde nace el remate de destellos. */
  foco?: { x: number; y: number };
  /** Comparación (cifra con su periodo anterior): para la altura de las pilas de monedas. */
  par?: { actual: number; anterior: number };
}

export interface Colores { tono: Rgb; suave: Rgb; texto: Rgb; fondo: Rgb; noche: boolean }

export interface Pedido {
  coreo: Coreo;
  icono: Icono3D;
  remate: boolean;
  /** Si el ícono aterriza en su hueco (respuesta) o pasa de largo (escena). */
  emblema: boolean;
  anclas: Anclas;
  colores: Colores;
}

export interface Avisos {
  /** El motor está listo para dejar el texto/gráfica real: la capa lo destapa. Devuelve false si aún no (la cifra sigue contando). */
  entregar(): boolean;
  /** El equipo no da 40 cuadros/s: la capa vuelve al armado CSS. */
  lento(): void;
  /** La toma terminó (o la quitaron): lo que estuviera escondido se destapa ya. */
  soltar(): void;
}

export interface Toma {
  /** Desarma lo 3D (la salida) en `ms`. */
  salir(ms?: number): void;
}
