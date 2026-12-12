/**
 * TEXTO ARMADO (T-040 → T-049): cada texto se ARMA al entrar y se DESARMA al salir, como motion graphics.
 *
 * - Por palabra: cada palabra sube desde detrás de su máscara con un giro corto y un rebote pequeño (resorte).
 * - Por letra, solo en el dato (cifras, dinero, porcentajes): las letras caen una tras otra, se asientan con
 *   rebote y toman el color de la sección con un brillo suave. Así el dato real destaca.
 * - Al salir (la escena o la respuesta pone data-fase="sale"): las palabras suben y se van en cascada corta.
 * - Con prefers-reduced-motion: aparece todo de una vez (panel.css apaga las animaciones).
 * - Sin cajas ni subrayados detrás de las palabras. El lector de pantalla lee la frase completa una sola vez.
 *
 * T-049 · Rendimiento: el armado es CSS puro (transform/opacity en el compositor). Antes cada palabra y cada
 * letra era un componente de `motion` animado en JS: montar una escena costaba 70–270 ms de hilo principal en un
 * celular (CPU 4×) y el armado se trababa. Los tiempos se pasan como variables (--t entra, --s sale).
 *
 * `propio` (texto que aparece cuando la escena ya entró, dentro de un AnimatePresence propio): conserva la
 * versión con `motion` para que su salida la siga controlando ese AnimatePresence.
 */
import { Fragment, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { motion, type Variants } from 'motion/react';
import { useSinMovimiento } from '../graficas/movimiento';
import { CURVA, DUR, TIEMPO } from './coreografia';
import './textoArmado.css';

/** Escalonados del armado (segundos). Rango de investigacion/04: 60–120 ms por palabra, 20–40 ms por letra. */
export const ARMADO = { palabra: 0.075, letra: 0.032, salida: 0.025 } as const;

/** Una palabra con cifra ($, %, números) es el dato del insight. */
const esDato = (p: string) => /\d/.test(p);

interface Props {
  texto: string;
  /** Etiqueta del contenedor (h2, p, span, dt…). */
  como?: ElementType;
  className?: string;
  id?: string;
  /** Cuándo empieza a armarse (s desde que se monta). */
  retraso?: number;
  /** Pintar de color de sección y armar por letra las palabras con cifra. */
  acento?: boolean;
  /** true si el texto aparece cuando la escena ya entró y tiene su propio AnimatePresence. */
  propio?: boolean;
}

const tiempo = (t: number, s: number) => ({ '--t': `${t.toFixed(3)}s`, '--s': `${s.toFixed(3)}s` }) as CSSProperties;

export function TextoArmado(props: Props) {
  if (props.propio) return <TextoArmadoPropio {...props} />;
  const { texto, como: Como = 'span', className, id, retraso = TIEMPO.texto, acento = true } = props;
  const palabras = texto.split(/\s+/).filter(Boolean);
  const n = palabras.length;
  // Tras un dato armado por letra, la palabra siguiente espera un poco más (ritmo medio).
  let t = retraso;
  return (
    <Como className={`armado ${className ?? ''}`} id={id}>
      <span className="visually-hidden">{texto}</span>
      <span className="armado__piezas" aria-hidden="true">
        {palabras.map((p, i) => {
          const s = i * ARMADO.salida;
          const dato = acento && esDato(p);
          const mio = t;
          t += dato ? ARMADO.palabra + Math.min(p.length, 8) * ARMADO.letra * 0.5 : ARMADO.palabra;
          return (
            <Fragment key={`${p}-${i}`}>
              <span className="armado__mascara">
                {dato ? (
                  <span className="armado__palabra armado__palabra--dato" style={tiempo(mio, s)}>
                    {[...p].map((l, j) => <span key={j} className="armado__letra" style={tiempo(mio + 0.06 + j * ARMADO.letra, s)}>{l}</span>)}
                  </span>
                ) : (
                  <span className="armado__palabra" style={tiempo(mio, s)}>{p}</span>
                )}
              </span>
              {i < n - 1 ? ' ' : null}
            </Fragment>
          );
        })}
      </span>
    </Como>
  );
}

/** Cifra que sube desde su máscara mientras cuenta (envuelve al número del Contador). */
export function Sube({ retraso = TIEMPO.grafico, children }: { retraso?: number; children: ReactNode }) {
  return (
    <span className="armado__mascara armado__mascara--cifra" aria-hidden="true">
      <span className="armado__palabra armado__palabra--cifra" style={tiempo(retraso, 0)}>{children}</span>
    </span>
  );
}

/* ── Versión con motion (solo `propio`) ─────────────────────────────────────────────────────────────── */
interface Tiempo { t: number; s: number }
const PALABRA: Variants = {
  oculto: { y: '110%', rotate: 7, opacity: 0 },
  visible: ({ t }: Tiempo) => ({ y: '0%', rotate: 0, opacity: 1, transition: { duration: DUR.lenta, ease: CURVA.entra, delay: t } }),
  sale: ({ s }: Tiempo) => ({ y: '-110%', rotate: -4, opacity: 0, transition: { duration: DUR.media * 0.6, ease: CURVA.sale, delay: s } }),
};
const QUIETO: Variants = {
  oculto: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DUR.rapida } },
  sale: { opacity: 0, transition: { duration: DUR.rapida } },
};

function TextoArmadoPropio({ texto, como: Como = 'span', className, id, retraso = TIEMPO.texto }: Props) {
  const quieto = useSinMovimiento();
  const palabras = texto.split(/\s+/).filter(Boolean);
  const n = palabras.length;
  return (
    <Como className={`armado ${className ?? ''}`} id={id}>
      <span className="visually-hidden">{texto}</span>
      <motion.span className="armado__piezas" aria-hidden="true" initial="oculto" animate="visible" exit="sale">
        {palabras.map((p, i) => (
          <Fragment key={`${p}-${i}`}>
            <span className="armado__mascara">
              <motion.span className="armado__palabra armado__palabra--motion" variants={quieto ? QUIETO : PALABRA} custom={{ t: retraso + i * ARMADO.palabra, s: i * ARMADO.salida }}>
                {p}
              </motion.span>
            </span>
            {i < n - 1 ? ' ' : null}
          </Fragment>
        ))}
      </motion.span>
    </Como>
  );
}
