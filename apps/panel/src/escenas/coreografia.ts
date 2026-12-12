/**
 * COREOGRAFÍA de las escenas: el único lugar con tiempos y curvas (segundos, para `motion`).
 * Sale de los tokens de movimiento (tokens.css: --dur-rapida 160 ms, --dur-media 380 ms, --dur-lenta 720 ms,
 * --curva-entra, --curva-sale). Ritmo medio. Salidas ≈ 60 % de la entrada.
 *
 * Lenguaje de movimiento (4 reglas):
 * 1. Una curva madre: todo entra con CURVA.entra y sale con CURVA.sale.
 * 2. Tres duraciones (rápida, media, lenta); nadie inventa otras.
 * 3. Dirección: lo nuevo llega desde abajo o desde arriba "cayendo"; lo que se va sube y se desvanece.
 * 4. Gesto firma: los íconos y las líneas se TRAZAN antes de llenarse; lo protagonista se marca con la estrella.
 */
import type { Transition, Variants } from 'motion/react';

export const DUR = { rapida: 0.16, media: 0.38, lenta: 0.72 } as const;

export const CURVA = {
  entra: [0.2, 0.8, 0.2, 1],
  sale: [0.4, 0, 1, 1],
  /** Para algo que ya está en pantalla y viaja de A a B (reagendar). */
  viaja: [0.65, 0, 0.35, 1],
} as const satisfies Record<string, [number, number, number, number]>;

/** Escalonados (segundos entre una pieza y la siguiente). */
export const PASO = {
  fila: 0.07,
  columna: 0.09,
  dia: 0.16,
  bloque: 0.012,
  icono: 0.06,
} as const;

/** Cuándo arranca cada capa dentro de la escena (segundos desde que entra). */
export const TIEMPO = {
  texto: 0.1,
  grafico: 0.45,
  /** La marca de "lo más importante" (estrella, día más lleno) llega al final. */
  remate: 1.6,
  /** Cambio de estado demostrativo (lugar que se libera, cita que se mueve, venta que suma). */
  cambio: 2.2,
} as const;

/** Asentarse: resorte sin rebote exagerado (algo pesado que llega a su lugar). */
export const RESORTE: Transition = { type: 'spring', stiffness: 320, damping: 26, mass: 0.9 };

export const entra = (delay = 0, dur: number = DUR.media): Transition => ({ duration: dur, ease: CURVA.entra, delay });
export const sale = (dur: number = DUR.media * 0.6): Transition => ({ duration: dur, ease: CURVA.sale });

/**
 * Raíz de cada escena (T-038, cambio tipo motion graphics): una línea del color de la sección se traza de lado a
 * lado (GUIA) y desde ella se abre la escena como una persiana (de la línea hacia arriba y hacia abajo). Luego
 * las líneas del insight suben en escalera, el gráfico se arma pieza por pieza y la cifra cuenta.
 * Al salir: la persiana se cierra hacia la línea y la línea se recoge.
 */
const ABIERTO = 'inset(-30% -30% -30% -30%)';
const CERRADO = 'inset(49% 0% 49% 0%)';
export const ESCENA: Variants = {
  oculto: { opacity: 0, clipPath: CERRADO },
  visible: {
    opacity: 1, clipPath: ABIERTO,
    transition: { opacity: { duration: DUR.rapida }, clipPath: { duration: DUR.lenta, ease: CURVA.viaja, delay: 0.18 } },
  },
  sale: { opacity: 0, clipPath: CERRADO, transition: { clipPath: { duration: DUR.media, ease: CURVA.sale }, opacity: { duration: DUR.media, delay: DUR.rapida } } },
};

/** La línea guía de donde nace la escena. */
export const GUIA: Variants = {
  oculto: { scaleX: 0, opacity: 1 },
  visible: { scaleX: [0, 1, 1], opacity: [1, 1, 0], transition: { duration: 1.1, times: [0, 0.3, 1], ease: CURVA.entra } },
  sale: { scaleX: [1, 0], opacity: 1, transition: { duration: DUR.media, ease: CURVA.sale } },
};

/** Línea del insight: sube desde su máscara, una tras otra (escalera). */
export const LINEA: Variants = {
  oculto: { opacity: 0, y: '105%' },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: entra(TIEMPO.texto + 0.3 + i * 0.14, DUR.lenta) }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** Fila de tabla o lista: entra de izquierda a derecha, una por una. */
export const FILA: Variants = {
  oculto: { opacity: 0, x: -16 },
  visible: (i: number) => ({ opacity: 1, x: 0, transition: entra(TIEMPO.grafico + Math.min(i, 8) * PASO.fila) }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** Aparece en su lugar (cifras, piezas sueltas). */
export const APARECE: Variants = {
  oculto: { opacity: 0, y: 10 },
  visible: (delay: number = TIEMPO.grafico) => ({ opacity: 1, y: 0, transition: entra(delay) }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** Cae desde arriba y se asienta (citas en el calendario). `custom` = retraso. */
export const CAE: Variants = {
  oculto: { opacity: 0, y: -28 },
  visible: (delay: number) => ({ opacity: 1, y: 0, transition: entra(delay, DUR.media) }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** Crece desde su base (columnas: abajo; barras: izquierda). `custom` = retraso. */
export const CRECE_Y: Variants = {
  oculto: { scaleY: 0, opacity: 0 },
  visible: (delay: number) => ({ scaleY: 1, opacity: 1, transition: entra(delay, DUR.lenta) }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};
export const CRECE_X: Variants = {
  oculto: { scaleX: 0, opacity: 0 },
  visible: (delay: number) => ({ scaleX: 1, opacity: 1, transition: entra(delay, DUR.lenta) }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** Gesto firma: la línea se traza. `custom` = retraso. */
export const TRAZO: Variants = {
  oculto: { pathLength: 0, opacity: 0 },
  visible: (delay: number) => ({ pathLength: 1, opacity: 1, transition: { pathLength: entra(delay, DUR.lenta), opacity: entra(delay, DUR.rapida) } }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** La marca de lo más importante: aparece creciendo con un giro corto. `custom` = retraso. */
export const REMATE: Variants = {
  oculto: { opacity: 0, scale: 0.6, rotate: -20 },
  visible: (delay: number = TIEMPO.remate) => ({ opacity: 1, scale: 1, rotate: 0, transition: { ...RESORTE, delay } }),
  sale: { opacity: 0, transition: sale(DUR.rapida) },
};

/** Para pasar a los hijos: oculto → visible → sale. */
export const ETAPAS = { initial: 'oculto', animate: 'visible', exit: 'sale' } as const;
