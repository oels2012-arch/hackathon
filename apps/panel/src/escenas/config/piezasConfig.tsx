/**
 * T-054 · Piezas de edición en línea (Configuración y Registrar venta). Minimalistas: sin cajas, solo el dato grande
 * con una línea fina debajo; al tocarlo se vuelve campo. Todo cambio pasa por la barra "¿Lo cambio?" (Confirmar).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { base } from '../datos';
import { confirmarPropuesta, descartarPropuesta, useAlmacen, type Hecho, type Propuesta } from '../../datos/almacen';
import { anotarCambio } from '../../historico/registro';
import { CURVA, DUR, QUIETO } from '../coreografia';
import { enfocarCaja, estaEscribiendo } from '../../edicion/edicion';

/** Entrada y salida de cada pieza (fila, barra): sube al entrar, se va hacia arriba al salir. */
// Con nombres de etapa (oculto/visible/sale) como las escenas: así los hijos con sus variantes se arman en cascada.
export const ENTRA_SALE = {
  variants: {
    oculto: QUIETO ? { opacity: 0 } : { opacity: 0, y: 18 },
    visible: { opacity: 1, y: 0, transition: { duration: QUIETO ? DUR.rapida : DUR.media, ease: CURVA.entra } },
    sale: QUIETO ? { opacity: 0, transition: { duration: DUR.rapida } } : { opacity: 0, y: -14, transition: { duration: DUR.media * 0.6, ease: CURVA.sale } },
  },
  initial: 'oculto',
  animate: 'visible',
  exit: 'sale',
} as const;

/** ¿Se acaba de cambiar esta marca? (resalta y la cifra entra contando). */
export function useRecien(marca: string): boolean {
  const { resaltar } = useAlmacen();
  const [ahora, setAhora] = useState(() => Date.now());
  const vivo = !!resaltar && resaltar.marca === marca && ahora - resaltar.cuando < 4000;
  useEffect(() => {
    if (!resaltar || resaltar.marca !== marca) return;
    setAhora(Date.now());
    const t = setTimeout(() => setAhora(Date.now()), 4100);
    return () => clearTimeout(t);
  }, [resaltar, marca]);
  return vivo;
}

/** El valor visible: al cambiar, el nuevo entra desde abajo (y en el color de la sección si se acaba de guardar). */
export function Valor({ texto, recien }: { texto: string; recien?: boolean }) {
  return (
    <span className="campo__valor" data-recien={recien ? '' : undefined}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={texto}
          className="campo__texto"
          initial={QUIETO ? { opacity: 0 } : { opacity: 0, y: '70%' }}
          animate={{ opacity: 1, y: 0, transition: { duration: DUR.media, ease: CURVA.entra } }}
          exit={QUIETO ? { opacity: 0 } : { opacity: 0, y: '-70%', transition: { duration: DUR.rapida, ease: CURVA.sale } }}
        >{texto}</motion.span>
      </AnimatePresence>
    </span>
  );
}

interface PropsCampo {
  /** Texto que se ve (ya con formato). */
  texto: string;
  /** Lo que se edita en el campo. */
  inicial: string;
  etiqueta: string;
  tipo?: 'numero' | 'texto' | 'hora';
  /** Regresa false si el valor no sirve (el campo se queda abierto). */
  alCambiar: (valor: string) => boolean | void;
  recien?: boolean;
  /** Propuesta pendiente para este campo: se ve "antes → después". */
  propuesto?: string;
  ancho?: 'corto' | 'largo';
}

/** Un dato que se toca y se edita en su lugar. Enter guarda (propone), Escape cancela. */
export function Campo({ texto, inicial, etiqueta, tipo = 'texto', alCambiar, recien, propuesto, ancho = 'corto' }: PropsCampo) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(inicial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!editando) setValor(inicial); }, [inicial, editando]);
  useEffect(() => { if (editando) { ref.current?.focus(); ref.current?.select(); } }, [editando]);

  const listo = () => {
    if (valor.trim() === inicial.trim() || !valor.trim()) { setEditando(false); return; }
    if (alCambiar(valor.trim()) !== false) setEditando(false);
  };

  if (editando) {
    return (
      <input
        ref={ref}
        className={`campo__entrada campo__entrada--${ancho}`}
        aria-label={etiqueta}
        value={valor}
        type={tipo === 'hora' ? 'time' : 'text'}
        inputMode={tipo === 'numero' ? 'decimal' : undefined}
        step={tipo === 'hora' ? 900 : undefined}
        onChange={(e) => setValor(e.target.value)}
        onBlur={listo}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); listo(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setValor(inicial); setEditando(false); }
        }}
      />
    );
  }
  return (
    <button type="button" className="campo" data-propuesto={propuesto ? '' : undefined} aria-label={`${etiqueta}: ${texto}. Toca para cambiar`} onClick={() => setEditando(true)}>
      <Valor texto={texto} recien={recien} />
      {propuesto && <span className="campo__propuesto" aria-hidden="true">→ {propuesto}</span>}
    </button>
  );
}

/** Guarda la propuesta pendiente y la anota en el histórico con su deshacer. */
export function confirmarYAnotar(via: 'clic' | 'voz' = 'clic'): Hecho | null {
  const { d, ahora } = base();
  const h = confirmarPropuesta(d, ahora);
  if (!h) return null;
  anotarCambio({ que: h.propuesta.que, antes: h.propuesta.antes, despues: h.propuesta.despues, via, deshacer: h.deshacer });
  return h;
}

/** La barra "¿Lo cambio?": entra desde abajo cuando hay algo pendiente y se va al contestar. */
export function Confirmar({ cual, alConfirmar, textoSi = 'Sí, guardar' }: { cual: (p: Propuesta) => boolean; alConfirmar?: (h: Hecho) => void; textoSi?: string }) {
  const { propuesta } = useAlmacen();
  const visible = propuesta && cual(propuesta) ? propuesta : null;
  const si = useRef<HTMLButtonElement>(null);
  // Al aparecer: el foco va al "Sí" (Tab/Enter) y la barra se trae a la vista (no se queda debajo del pie).
  useEffect(() => {
    if (!visible) return;
    // Voz que actúa · Si el dueño está escribiendo en la caja de preguntas, ahí se queda (contesta "sí" escribiendo).
    if (estaEscribiendo()) enfocarCaja(); else si.current?.focus({ preventScroll: true });
    // Con la ventana de edición en vivo abierta, no se mueve la página de atrás (el sí se da en la ventana).
    const t = setTimeout(() => !document.querySelector('.edicion') && si.current?.closest('.confirmar')?.scrollIntoView({ block: 'center', behavior: QUIETO ? 'auto' : 'smooth' }), 700);
    return () => clearTimeout(t);
  }, [visible]);
  return (
    <AnimatePresence>
      {visible && (
        <motion.div key={visible.pregunta} className="confirmar" role="alertdialog" aria-live="polite" aria-label={visible.pregunta} {...ENTRA_SALE}>
          <p className="confirmar__pregunta">{visible.pregunta}</p>
          <div className="confirmar__botones">
            <button ref={si} type="button" className="boton boton--principal" onClick={() => { const h = confirmarYAnotar('clic'); if (h) alConfirmar?.(h); }}>{textoSi}</button>
            <button type="button" className="boton boton--claro" onClick={() => descartarPropuesta()}>No</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Fila de un editor: entra y sale; `recien` la marca con la línea del color de la sección. */
export function Fila({ children, recien, clase = '' }: { children: ReactNode; recien?: boolean; clase?: string }) {
  return (
    <motion.li layout={!QUIETO} className={`editor__fila ${clase}`} data-recien={recien ? '' : undefined} {...ENTRA_SALE}>
      {children}
    </motion.li>
  );
}

// ── Horas ────────────────────────────────────────────────────────────────────────────────────────────────
/** 9.5 → "09:30" (para el campo de hora). */
export const aCampoHora = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
/** "09:30", "9", "9:30" → 9.5 (null si no es hora). */
export function deCampoHora(x: string): number | null {
  const m = x.trim().match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2] ?? 0);
  return h <= 23 && mm <= 59 ? h + mm / 60 : null;
}
/** "$180", "180", "180.50" → centavos (null si no es número). */
export function deCampoDinero(x: string): number | null {
  const n = Number(x.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
