/** Piezas comunes de las escenas: marco, insight en escalera (línea por línea), contador, marcas. */
import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { MotionConfig, motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { palabras } from '../palabras';
import { useSinMovimiento } from '../graficas/movimiento';
import { Estrella } from '../graficas/Estrella';
import { APARECE, ESCENA, ETAPAS, FILA, GUIA, REMATE, TIEMPO, TRAZO } from './coreografia';
import { Sube, TextoArmado } from './textoArmado';
import { vocabularioEjemplo } from './datos';

/** Vocabulario del negocio (persona, lugar…). Por defecto, el del negocio de ejemplo. */
export const VocabularioEscenas = createContext<Vocabulario | null>(null);
export function useVocabulario(): Vocabulario {
  return palabras(useContext(VocabularioEscenas) ?? vocabularioEjemplo());
}

export type Tono = 'hoy' | 'agenda' | 'clientes' | 'ventas' | 'equipo' | 'config' | 'alerta' | 'espera';

interface MarcoProps { id: string; tono: Tono; frase: string; clase: string; children: ReactNode; pie?: ReactNode }

/** Marco de toda escena: insight centrado arriba, gráfico protagonista abajo. Entra y sale como un cambio de toma. */
export function Escena({ id, tono, frase, clase, children, pie }: MarcoProps) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.section className={`escena escena--${clase}`} data-tono={tono} data-escena={id} variants={ESCENA} {...ETAPAS}>
        <motion.span className="escena__guia" variants={GUIA} aria-hidden="true" />
        <Insight texto={frase} />
        <div className="escena__grafico">{children}</div>
        {pie}
      </motion.section>
    </MotionConfig>
  );
}

/**
 * Insight: texto corto centrado que se ARMA palabra por palabra (el dato, por letra y en el color de la sección)
 * y se desarma al salir. Ver textoArmado.tsx (T-040). El lector de pantalla lee la frase completa.
 */
export function Insight({ texto }: { texto: string }) {
  return <TextoArmado como="h2" className="insight" texto={texto} retraso={TIEMPO.texto} />;
}

/** Cuenta de `desde` a `hasta` empezando en `retraso` s. Sin movimiento: el valor final directo. */
export function useCuenta(hasta: number, desde = 0, retraso: number = TIEMPO.grafico, ms = 1100): number {
  const quieto = useSinMovimiento();
  const [x, setX] = useState(quieto ? hasta : desde);
  useEffect(() => {
    if (quieto) { setX(hasta); return; }
    let raf = 0;
    setX(desde);
    const espera = setTimeout(() => {
      const t0 = performance.now();
      const paso = (t: number) => {
        const k = Math.min(1, (t - t0) / ms);
        setX(desde + (hasta - desde) * (1 - Math.pow(1 - k, 3)));
        if (k < 1) raf = requestAnimationFrame(paso);
      };
      raf = requestAnimationFrame(paso);
    }, retraso * 1000);
    return () => { clearTimeout(espera); cancelAnimationFrame(raf); };
  }, [hasta, desde, retraso, ms, quieto]);
  return x;
}

/** Número protagonista que cuenta. `formato` convierte el valor en texto. */
export function Contador({ valor, desde = 0, retraso, formato, clase = '' }: { valor: number; desde?: number; retraso?: number; formato: (n: number) => string; clase?: string }) {
  const cuenta = useCuenta(valor, desde, retraso);
  // Si el dato es entero (citas, personas), nunca se ven decimales mientras cuenta.
  const x = Number.isInteger(valor) ? Math.round(cuenta) : cuenta;
  return (
    <span className={`contador ${clase}`} aria-label={formato(valor)}>
      <Sube retraso={retraso}>{formato(x)}</Sube>
    </span>
  );
}

/** Estrella que marca "lo más" (día más lleno, el que más vende). */
export function Marca({ retraso = TIEMPO.remate, clase = '' }: { retraso?: number; clase?: string }) {
  return (
    <motion.span className={`marca ${clase}`} variants={REMATE} custom={retraso} aria-hidden="true">
      <Estrella />
    </motion.span>
  );
}

/** Palomita que se traza: "listo, quedó". T-045: solo el trazo, sin anillo alrededor. */
export function Palomita({ retraso, clase = '', propia = false }: { retraso: number; clase?: string; /** true si aparece después de que la escena ya entró. */ propia?: boolean }) {
  return (
    <motion.svg className={`palomita ${clase}`} viewBox="0 0 48 48" aria-hidden="true" variants={APARECE} custom={retraso} {...(propia ? { initial: 'oculto', animate: 'visible' } : {})}>
      <motion.path d="M8 25 l11 11 l21 -24" variants={TRAZO} custom={retraso + 0.1} />
    </motion.svg>
  );
}

/**
 * T-045 · Ícono de línea que se DIBUJA al entrar (cada trazo, uno tras otro) y se destraza al salir.
 * `trazos`: rutas SVG en un lienzo de 48×48. Es protagonista: va grande, del color de la sección.
 */
export function IconoTrazo({ trazos, retraso = TIEMPO.grafico, clase = '' }: { trazos: string[]; retraso?: number; clase?: string }) {
  return (
    <svg className={`icono-trazo ${clase}`} viewBox="0 0 48 48" aria-hidden="true">
      {trazos.map((d, i) => <motion.path key={i} d={d} variants={TRAZO} custom={retraso + i * 0.12} />)}
    </svg>
  );
}

/** Íconos de línea de las escenas de Citas (48×48). */
export const TRAZOS = {
  calendario: ['M8 12 H40 V40 H8 Z', 'M8 20 H40', 'M16 6 V14 M32 6 V14'],
  agendado: ['M8 12 H40 V40 H8 Z', 'M8 20 H40', 'M16 6 V14 M32 6 V14', 'M17 30 L22 35 L32 25'],
  cancelado: ['M8 12 H40 V40 H8 Z', 'M8 20 H40', 'M16 6 V14 M32 6 V14', 'M19 26 L29 36 M29 26 L19 36'],
  espera: ['M12 6 H36 M12 42 H36', 'M14 6 C14 18 34 18 34 24 C34 30 14 30 14 42', 'M34 6 C34 18 14 18 14 24 C14 30 34 30 34 42', 'M18 38 H30'],
} as const;

/**
 * T-045 · Un renglón de lista sin caja: dato a la izquierda (hora, cifra), nombre grande y un detalle.
 * Cada texto se arma palabra por palabra; el renglón entra de lado y sale en escalera inversa.
 */
export function Renglon({ i, dato, titulo, detalle, estiloDetalle, id, destacado = false }: {
  i: number; dato?: string; titulo: string; detalle?: string; estiloDetalle?: CSSProperties; id?: string; destacado?: boolean;
}) {
  const t = TIEMPO.grafico + 0.3 + i * 0.12;
  return (
    <motion.li className={`renglon${destacado ? ' es-destacado' : ''}`} variants={FILA} custom={i} id={id}>
      {dato && <TextoArmado className="renglon__dato" texto={dato} retraso={t} />}
      <TextoArmado className="renglon__titulo" texto={titulo} retraso={t + 0.06} acento={false} />
      {detalle && <span className="renglon__detalle" style={estiloDetalle}><TextoArmado texto={detalle} retraso={t + 0.14} acento={false} /></span>}
    </motion.li>
  );
}

/** Variable CSS del color de cada persona (0, 1, 2…). */
export function colorPersona(i: number): CSSProperties {
  return { '--p': `var(--persona-${i % 4})` } as CSSProperties;
}
