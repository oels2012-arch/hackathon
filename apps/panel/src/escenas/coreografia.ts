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
  /** T-042: el gráfico se arma antes (0.35 s) para que la escena nueva llene la pantalla mientras la vieja se va. */
  grafico: 0.35,
  /** La marca de "lo más importante" (estrella, día más lleno) llega al final. */
  remate: 1.6,
  /** Cambio de estado demostrativo (lugar que se libera, cita que se mueve, venta que suma). */
  cambio: 2.2,
} as const;

/** Asentarse: resorte sin rebote exagerado (algo pesado que llega a su lugar). */
export const RESORTE: Transition = { type: 'spring', stiffness: 320, damping: 26, mass: 0.9 };

/**
 * T-049 · Resortes "de motion graphics" con duración visual fija (motion los convierte en curva linear() y los
 * corre en el compositor con WAAPI, porque animamos `transform` y `opacity`, no x/y sueltos).
 * POP = rebote corto (palabras, piezas) · REBOTE = rebote marcado (barras, columnas, la marca).
 */
const POP = (delay = 0, dur: number = DUR.lenta): Transition => ({ type: 'spring', visualDuration: dur * 0.75, bounce: 0.28, delay });
const REBOTE = (delay = 0, dur: number = DUR.lenta): Transition => ({ type: 'spring', visualDuration: dur * 0.8, bounce: 0.42, delay });

/**
 * Movimiento reducido (prefers-reduced-motion): sin armado, solo fundido. Se lee una vez al cargar.
 * `MotionConfig reducedMotion="user"` ya quita transformaciones, pero no el trazo (pathLength) ni la persiana
 * (clipPath): por eso aquí cada variante tiene su versión de solo fundido.
 */
export const QUIETO = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const fundido = (delay = 0, dur: number = DUR.media): Transition => ({ duration: dur, ease: 'linear', delay: delay * 0.4 });

export const entra = (delay = 0, dur: number = DUR.media): Transition =>
  QUIETO ? fundido(delay, DUR.rapida) : { duration: dur, ease: CURVA.entra, delay };
export const sale = (dur: number = DUR.media * 0.6, delay = 0): Transition =>
  QUIETO ? fundido(0, DUR.rapida) : { duration: dur, ease: CURVA.sale, delay };

/**
 * DESARME (T-040): al salir, el gráfico se desarma en el orden inverso al que se armó. Lo que llegó al final
 * (remate, detalles) se va primero; lo primero que llegó (la base del protagonista) se va al último.
 * `c` = el mismo retraso de entrada (custom). Todo el desarme cabe en ≈ 0.6 s; luego la persiana se cierra.
 */
const DESARME_MAX = 0.2;
export const desarme = (c: number = TIEMPO.grafico): number =>
  QUIETO ? 0 : Math.min(DESARME_MAX, Math.max(0, (TIEMPO.remate + 0.4 - c) * 0.2));
const SALE_PIEZA = DUR.media * 0.7;

/** Solo fundido (movimiento reducido): misma estructura de etapas, sin desplazamientos. */
const FUNDE: Variants = {
  oculto: { opacity: 0 },
  visible: (delay: number = TIEMPO.grafico) => ({ opacity: 1, transition: fundido(delay, DUR.rapida) }),
  sale: { opacity: 0, transition: fundido(0, DUR.rapida) },
};

/**
 * Raíz de cada escena (T-038, cambio tipo motion graphics): una línea del color de la sección se traza de lado a
 * lado (GUIA) y desde ella se abre la escena como una persiana (de la línea hacia arriba y hacia abajo). Luego
 * las líneas del insight suben en escalera, el gráfico se arma pieza por pieza y la cifra cuenta.
 * Al salir (T-040): primero se desarman las piezas (afterChildren) mientras la línea vuelve a trazarse; luego la
 * persiana se cierra hacia la línea y todo se funde. Así la siguiente sección entra con el escenario limpio.
 */
export const ESCENA: Variants = QUIETO
  ? {
    oculto: { opacity: 0 },
    visible: { opacity: 1, transition: fundido(0, DUR.media) },
    sale: { opacity: 0, transition: fundido(0, DUR.rapida) },
  }
  : {
    // T-049: sin persiana (clip-path repintaba toda la escena en cada cuadro). La raíz solo funde; el armado lo
    // hacen las piezas (texto, trazos, barras). Al salir, las piezas se desarman y la raíz se funde al final.
    oculto: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: DUR.rapida } },
    sale: { opacity: 0, transition: { duration: DUR.rapida, delay: DESARME_MAX + DUR.media * 0.8 - DUR.rapida * 0.5 } },
  };

/**
 * T-042 · Empalme entre escenas: la nueva se monta este tiempo después de que la vieja empieza a salir,
 * ≈ 300 ms antes de que la vieja termine (salida ≈ DESARME_MAX + persiana ≈ 0.5 s). Nunca hay pantalla vacía.
 */
// T-045: sin barrido, el empalme es más corto (≈ 100 ms): lo nuevo ya se arma mientras lo viejo termina de cerrarse.
export const EMPALME_MS = QUIETO ? 60 : Math.round((DESARME_MAX + DUR.media * 0.8 - 0.4) * 1000);

/** La línea guía de donde nace la escena (y adonde regresa al salir). */
export const GUIA: Variants = QUIETO
  ? { oculto: { opacity: 0 }, visible: { opacity: 0 }, sale: { opacity: 0 } }
  : {
    oculto: { transform: 'scaleX(0)', opacity: 1 },
    visible: { transform: ['scaleX(0)', 'scaleX(1)', 'scaleX(1)'], opacity: [1, 1, 0], transition: { duration: 1.1, times: [0, 0.3, 1], ease: CURVA.entra } },
    sale: { transform: ['scaleX(0)', 'scaleX(1)'], opacity: 1, transition: { duration: DUR.media, ease: CURVA.entra, delay: DESARME_MAX * 0.5 } },
  };

/** Línea del insight: sube desde su máscara, una tras otra (escalera); al salir sigue subiendo y se va. */
export const LINEA: Variants = QUIETO ? FUNDE : {
  oculto: { opacity: 0, transform: 'translateY(105%)' },
  visible: (i: number) => ({ opacity: 1, transform: 'translateY(0%)', transition: POP(TIEMPO.texto + 0.3 + i * 0.14) }),
  sale: (i: number = 0) => ({ opacity: 0, transform: 'translateY(-105%)', transition: sale(SALE_PIEZA, i * 0.05) }),
};

/** Fila de tabla o lista: entra de izquierda a derecha, una por una; sale hacia la derecha de abajo hacia arriba. */
const tFila = (i: number) => TIEMPO.grafico + Math.min(i, 8) * PASO.fila;
export const FILA: Variants = QUIETO ? { ...FUNDE, visible: (i: number) => ({ opacity: 1, transition: fundido(tFila(i), DUR.rapida) }) } : {
  oculto: { opacity: 0, transform: 'translateX(-28px)' },
  visible: (i: number) => ({ opacity: 1, transform: 'translateX(0px)', transition: { transform: POP(tFila(i)), opacity: entra(tFila(i), DUR.rapida) } }),
  sale: (i: number = 0) => ({ opacity: 0, transform: 'translateX(32px)', transition: sale(SALE_PIEZA, desarme(tFila(i))) }),
};

/** Aparece en su lugar (cifras, piezas sueltas); al salir sube un poco y se desvanece. */
export const APARECE: Variants = QUIETO ? FUNDE : {
  oculto: { opacity: 0, transform: 'translateY(18px) scale(0.92)' },
  visible: (delay: number = TIEMPO.grafico) => ({ opacity: 1, transform: 'translateY(0px) scale(1)', transition: { transform: POP(delay), opacity: entra(delay, DUR.rapida) } }),
  sale: (delay: number = TIEMPO.grafico) => ({ opacity: 0, transform: 'translateY(-14px) scale(0.96)', transition: sale(SALE_PIEZA, desarme(delay)) }),
};

/** Cae desde arriba y se asienta (citas en el calendario); al salir se recoge hacia arriba. `custom` = retraso. */
export const CAE: Variants = QUIETO ? FUNDE : {
  oculto: { opacity: 0, transform: 'translateY(-36px)' },
  visible: (delay: number) => ({ opacity: 1, transform: 'translateY(0px)', transition: { transform: REBOTE(delay, DUR.media * 1.4), opacity: entra(delay, DUR.rapida) } }),
  sale: (delay: number = TIEMPO.grafico) => ({ opacity: 0, transform: 'translateY(-20px)', transition: sale(SALE_PIEZA, desarme(delay)) }),
};

/**
 * Crece desde su base (columnas: abajo; barras: izquierda) y al salir se encoge hacia la misma base, en escalera
 * inversa. La opacidad llega rápido para que la barra se vea sólida mientras crece. `custom` = retraso.
 */
export const CRECE_Y: Variants = QUIETO ? FUNDE : {
  oculto: { transform: 'scaleY(0)', opacity: 0 },
  visible: (delay: number) => ({ transform: 'scaleY(1)', opacity: 1, transition: { transform: REBOTE(delay, DUR.lenta * 1.2), opacity: entra(delay, DUR.rapida) } }),
  sale: (delay: number = TIEMPO.grafico) => ({
    transform: 'scaleY(0)', opacity: 0,
    transition: { transform: sale(SALE_PIEZA, desarme(delay)), opacity: sale(DUR.rapida, desarme(delay) + SALE_PIEZA - DUR.rapida) },
  }),
};
export const CRECE_X: Variants = QUIETO ? FUNDE : {
  oculto: { transform: 'scaleX(0)', opacity: 0 },
  visible: (delay: number) => ({ transform: 'scaleX(1)', opacity: 1, transition: { transform: REBOTE(delay, DUR.lenta * 1.2), opacity: entra(delay, DUR.rapida) } }),
  sale: (delay: number = TIEMPO.grafico) => ({
    transform: 'scaleX(0)', opacity: 0,
    transition: { transform: sale(SALE_PIEZA, desarme(delay)), opacity: sale(DUR.rapida, desarme(delay) + SALE_PIEZA - DUR.rapida) },
  }),
};

/** Gesto firma: la línea se traza y al salir se destraza. Movimiento reducido: el trazo ya está, solo funde. */
export const TRAZO: Variants = QUIETO
  ? {
    oculto: { pathLength: 1, opacity: 0 },
    visible: (delay: number) => ({ pathLength: 1, opacity: 1, transition: fundido(delay, DUR.rapida) }),
    sale: { opacity: 0, transition: fundido(0, DUR.rapida) },
  }
  : {
    oculto: { pathLength: 0, opacity: 0 },
    visible: (delay: number) => ({ pathLength: 1, opacity: 1, transition: { pathLength: entra(delay, DUR.lenta), opacity: entra(delay, DUR.rapida) } }),
    sale: (delay: number = TIEMPO.grafico) => ({
      pathLength: 0, opacity: 0,
      transition: { pathLength: sale(SALE_PIEZA, desarme(delay)), opacity: sale(DUR.rapida, desarme(delay) + SALE_PIEZA - DUR.rapida) },
    }),
  };

/** La marca de lo más importante: aparece creciendo con un giro corto; es lo primero que se va. `custom` = retraso. */
export const REMATE: Variants = QUIETO ? FUNDE : {
  oculto: { opacity: 0, transform: 'scale(0.3) rotate(-60deg)' },
  visible: (delay: number = TIEMPO.remate) => ({ opacity: 1, transform: 'scale(1) rotate(0deg)', transition: { transform: REBOTE(delay, DUR.lenta), opacity: entra(delay, DUR.rapida) } }),
  sale: { opacity: 0, transform: 'scale(0.4) rotate(40deg)', transition: sale(DUR.media * 0.6) },
};

/** Para pasar a los hijos: oculto → visible → sale. */
export const ETAPAS = { initial: 'oculto', animate: 'visible', exit: 'sale' } as const;
