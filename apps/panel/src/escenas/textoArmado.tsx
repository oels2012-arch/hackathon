/**
 * TEXTO ARMADO (T-040): cada texto de las escenas se ARMA al entrar y se DESARMA al salir, tipo motion graphics.
 *
 * - Por palabra: cada palabra sube desde detrás de su máscara con un giro corto que se endereza (escalera de 70 ms).
 * - Por letra, solo en el dato (cifras, dinero, porcentajes): las letras caen en su lugar una tras otra y toman el
 *   color de la sección (`--tono`, que sale de los tokens --seccion-* / --tono-*). Así el dato real destaca.
 * - Al salir: las palabras suben y se desvanecen en cascada corta (antes de que entre la escena nueva:
 *   el Escenario usa AnimatePresence en modo espera).
 * - Con prefers-reduced-motion: solo fundido corto, sin escalera ni desplazamientos.
 * - Sin cajas ni subrayados detrás de las palabras. El lector de pantalla lee la frase completa una sola vez.
 *
 * Hereda los estados oculto → visible → sale de la escena (variantes de motion). Si el texto aparece después de
 * que la escena ya entró, usar `propio`.
 */
import { Fragment, type ElementType, type ReactNode } from 'react';
import { motion, type Variants } from 'motion/react';
import { useSinMovimiento } from '../graficas/movimiento';
import { CURVA, DUR, TIEMPO } from './coreografia';
import './textoArmado.css';

/** Escalonados del armado (segundos). Rango de investigacion/04: 60–120 ms por palabra, 20–40 ms por letra. */
export const ARMADO = { palabra: 0.07, letra: 0.028, salida: 0.022 } as const;

interface Tiempo { t: number; s: number }

/** Palabra: sube desde su máscara y se endereza. */
const PALABRA: Variants = {
  oculto: { y: '110%', rotate: 7, opacity: 0 },
  visible: ({ t }: Tiempo) => ({ y: '0%', rotate: 0, opacity: 1, transition: { duration: DUR.lenta, ease: CURVA.entra, delay: t } }),
  sale: ({ s }: Tiempo) => ({ y: '-110%', rotate: -4, opacity: 0, transition: { duration: DUR.media * 0.6, ease: CURVA.sale, delay: s } }),
};

/** Letra del dato: cae en su lugar, un poco más chica al principio, y se asienta. */
const LETRA: Variants = {
  oculto: { y: '-0.6em', scale: 0.7, opacity: 0 },
  visible: ({ t }: Tiempo) => ({ y: 0, scale: 1, opacity: 1, transition: { duration: DUR.media, ease: CURVA.entra, delay: t } }),
  sale: ({ s }: Tiempo) => ({ y: '-0.4em', opacity: 0, transition: { duration: DUR.rapida, ease: CURVA.sale, delay: s } }),
};

/** Palabra dato: no se desplaza; la arman sus letras. */
const DATO: Variants = {
  oculto: { opacity: 0 },
  visible: ({ t }: Tiempo) => ({ opacity: 1, transition: { duration: DUR.rapida, delay: t } }),
  sale: ({ s }: Tiempo) => ({ opacity: 0, transition: { duration: DUR.rapida, ease: CURVA.sale, delay: s + DUR.rapida } }),
};

/** Sin movimiento: fundido corto, todo a la vez. */
const QUIETO: Variants = {
  oculto: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DUR.rapida } },
  sale: { opacity: 0, transition: { duration: DUR.rapida } },
};

/** Una palabra con cifra ($, %, números) es el dato del insight. */
const esDato = (p: string) => /\d/.test(p);

interface Props {
  texto: string;
  /** Etiqueta del contenedor (h2, p, span, dt…). */
  como?: ElementType;
  className?: string;
  id?: string;
  /** Cuándo empieza a armarse (s desde que entra la escena). */
  retraso?: number;
  /** Pintar de color de sección y armar por letra las palabras con cifra. */
  acento?: boolean;
  /** true si el texto aparece cuando la escena ya entró (no hereda la entrada). */
  propio?: boolean;
}

export function TextoArmado({ texto, como: Como = 'span', className, id, retraso = TIEMPO.texto, acento = true, propio = false }: Props) {
  const quieto = useSinMovimiento();
  const palabras = texto.split(/\s+/).filter(Boolean);
  const n = palabras.length;
  const etapas = propio ? { initial: 'oculto', animate: 'visible', exit: 'sale' } : {};
  // Tras un dato armado por letra, la palabra siguiente espera un poco más (las letras se enciman con ella: ritmo medio).
  let t = retraso;
  return (
    <Como className={`armado ${className ?? ''}`} id={id}>
      <span className="visually-hidden">{texto}</span>
      <motion.span className="armado__piezas" aria-hidden="true" {...etapas}>
        {palabras.map((p, i) => {
          const s = i * ARMADO.salida;
          const mio: Tiempo = { t, s };
          const dato = acento && esDato(p);
          t += dato ? ARMADO.palabra + Math.min(p.length, 8) * ARMADO.letra * 0.5 : ARMADO.palabra;
          const pieza: ReactNode = dato && !quieto
            ? [...p].map((l, j) => (
              <motion.span key={j} className="armado__letra" variants={LETRA} custom={{ t: mio.t + 0.08 + j * ARMADO.letra, s: mio.s }}>{l}</motion.span>
            ))
            : p;
          return (
            <Fragment key={`${p}-${i}`}>
              <span className="armado__mascara">
                <motion.span className={`armado__palabra${dato ? ' armado__palabra--dato' : ''}`} variants={quieto ? QUIETO : dato ? DATO : PALABRA} custom={mio}>
                  {pieza}
                </motion.span>
              </span>
              {i < n - 1 ? ' ' : null}
            </Fragment>
          );
        })}
      </motion.span>
    </Como>
  );
}

/** Cifra que sube desde su máscara mientras cuenta (envuelve al número del Contador). */
export function Sube({ retraso = TIEMPO.grafico, children }: { retraso?: number; children: ReactNode }) {
  const quieto = useSinMovimiento();
  return (
    <span className="armado__mascara armado__mascara--cifra" aria-hidden="true">
      <motion.span className="armado__palabra" variants={quieto ? QUIETO : PALABRA} custom={{ t: retraso, s: 0 }}>{children}</motion.span>
    </span>
  );
}
