/** Piezas comunes de las escenas: marco, insight palabra por palabra, contador, marcas. */
import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { MotionConfig, motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { palabras } from '../palabras';
import { useSinMovimiento } from '../graficas/movimiento';
import { Estrella } from '../graficas/Estrella';
import { APARECE, ESCENA, ETAPAS, PALABRA, REMATE, TIEMPO, TRAZO } from './coreografia';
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
        <Insight texto={frase} />
        <div className="escena__grafico">{children}</div>
        {pie}
      </motion.section>
    </MotionConfig>
  );
}

/** Texto corto centrado que entra palabra por palabra (el lector de pantalla lee la frase completa). */
export function Insight({ texto }: { texto: string }) {
  const piezas = texto.split(/\s+/).filter(Boolean);
  return (
    <h2 className="insight" aria-label={texto}>
      {piezas.map((p, i) => (
        <span key={`${p}-${i}`} className="insight__mascara" aria-hidden="true">
          <motion.span className="insight__palabra" variants={PALABRA} custom={i}>{p}</motion.span>
        </span>
      ))}
    </h2>
  );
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
  const x = useCuenta(valor, desde, retraso);
  return (
    <span className={`contador ${clase}`} aria-label={formato(valor)}>
      <span aria-hidden="true">{formato(x)}</span>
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

/** Palomita que se traza: "listo, quedó". */
export function Palomita({ retraso, clase = '', propia = false }: { retraso: number; clase?: string; /** true si aparece después de que la escena ya entró. */ propia?: boolean }) {
  return (
    <motion.svg className={`palomita ${clase}`} viewBox="0 0 48 48" aria-hidden="true" variants={APARECE} custom={retraso} {...(propia ? { initial: 'oculto', animate: 'visible' } : {})}>
      <motion.circle cx="24" cy="24" r="21" variants={TRAZO} custom={retraso} />
      <motion.path d="M14 25 l7 7 l13 -15" variants={TRAZO} custom={retraso + 0.2} />
    </motion.svg>
  );
}

/** Variable CSS del color de cada persona (0, 1, 2…). */
export function colorPersona(i: number): CSSProperties {
  return { '--p': `var(--persona-${i % 4})` } as CSSProperties;
}

/** Leyenda: quién es cada color. */
export function Leyenda({ personas, retraso = TIEMPO.grafico }: { personas: { nombre: string; color: number }[]; retraso?: number }) {
  return (
    <motion.ul className="leyenda" variants={APARECE} custom={retraso}>
      {personas.map((p) => (
        <li key={p.nombre} style={colorPersona(p.color)}><span className="leyenda__punto" aria-hidden="true" />{p.nombre}</li>
      ))}
    </motion.ul>
  );
}
