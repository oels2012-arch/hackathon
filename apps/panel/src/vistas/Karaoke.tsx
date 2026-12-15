/**
 * 12 dic · Karaoke (pendiente 4 de Eddy): lo que el asistente dice aparece en pantalla armándose PALABRA POR PALABRA.
 * - Va de frase en frase (un renglón o dos): la palabra que está diciendo se enciende con el color de la sección,
 *   las ya dichas quedan en el color del texto y las que faltan aún no se ven (ocupan su lugar: nada brinca).
 * - Sin caja ni fondo detrás de las palabras; letra grande; flota justo encima del pie.
 * - Al terminar de hablar se completa la frase y se desvanece.
 * - Con reduced motion: la frase aparece completa, sin animación.
 * Es solo visual (aria-hidden): el lector de pantalla ya escucha lo dicho en la línea del orbe (role=status).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useSinMovimiento } from '../graficas/movimiento';
import './karaoke.css';

interface Props {
  texto: string;
  activo: boolean;
  /** Tono de la respuesta (alerta usa su rojo; lo demás, el color de la sección). */
  tono?: string;
  /** Avisa lo que ya se dijo (hasta la palabra actual): así el orbe se mueve justo cuando se nombra algo. */
  onAvance?: (dichoHasta: string) => void;
}

/** Máximo de palabras por frase en pantalla. */
const MAX_FRASE = 7;

/** Cuánto tarda en decir una palabra (ms): base + letras + pausa si termina en puntuación. Pura. */
export function msDePalabra(p: string): number {
  const letras = p.replace(/[^\p{L}\p{N}]/gu, '').length;
  return 170 + letras * 32 + (/[.,;:!?…]$/.test(p) ? 260 : 0);
}

/** Parte el texto en frases cortas (por puntuación o cada MAX_FRASE palabras). Pura. */
export function frasesDe(texto: string): string[][] {
  const frases: string[][] = [];
  let actual: string[] = [];
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    actual.push(p);
    if (/[.!?;:…]$/.test(p) || actual.length >= MAX_FRASE) { frases.push(actual); actual = []; }
  }
  if (actual.length) frases.push(actual);
  return frases;
}

export function Karaoke({ texto, activo, tono, onAvance }: Props) {
  const quieto = useSinMovimiento();
  const frases = useMemo(() => frasesDe(texto), [texto]);
  const total = useMemo(() => frases.reduce((n, f) => n + f.length, 0), [frases]);
  // k = índice global de la palabra que está diciendo.
  const [k, setK] = useState(0);
  const [visible, setVisible] = useState(false);
  const previo = useRef({ texto: '', i: 0 });
  const avance = useRef(onAvance);
  avance.current = onAvance;
  useEffect(() => {
    if (!visible) { avance.current?.(''); return; }
    avance.current?.(frases.flat().slice(0, k + 1).join(' '));
  }, [k, visible, frases]);

  useEffect(() => {
    if (!texto || !activo) return;
    // Si el texto solo creció (llega por partes), sigue desde donde iba; si es otro, empieza de cero.
    const sigue = previo.current.texto && texto.startsWith(previo.current.texto);
    let i = sigue ? previo.current.i : 0;
    previo.current = { texto, i };
    setK(i);
    setVisible(true);
    const todas = frases.flat();
    let t: ReturnType<typeof setTimeout>;
    const siguiente = () => {
      if (i >= todas.length - 1) return;
      t = setTimeout(() => { i += 1; previo.current.i = i; setK(i); siguiente(); }, msDePalabra(todas[i]!));
    };
    siguiente();
    return () => clearTimeout(t);
  }, [texto, activo, frases]);

  // Dejó de hablar: se completa lo que iba y se desvanece.
  useEffect(() => {
    if (activo || !visible) return;
    previo.current = { texto: '', i: 0 };
    setK((x) => Math.max(x, total - 1));
    const t = setTimeout(() => setVisible(false), 1400);
    return () => clearTimeout(t);
  }, [activo, visible, total]);

  if (!visible || !frases.length) return null;

  // Qué frase toca y qué palabra de ella.
  let resto = Math.min(k, total - 1);
  let f = 0;
  while (f < frases.length - 1 && resto >= frases[f]!.length) { resto -= frases[f]!.length; f += 1; }
  const frase = frases[f]!;
  const color = tono === 'alerta' ? 'var(--tono-alerta)' : 'var(--sec, var(--color-acento))';
  // Vive en la línea del orbe del pie (junto al lugar del orbe); si esa línea no se ve (móvil con aviso), flota encima del pie.
  // 14 dic · En celular, si el orbe está presentando en su tarima, lo dicho va a su lado (orbe__habla).
  const habla = document.querySelector('.pie[data-presenta="tarima"]') ? document.querySelector<HTMLElement>('.orbe__habla') : null;
  const linea = habla ?? document.querySelector<HTMLElement>('.orbe--dock .orbe__linea');
  const enLinea = Boolean(habla || (linea && linea.offsetParent !== null));
  const destino = enLinea ? linea! : document.querySelector('.panel') ?? document.body;

  return createPortal(
    <div className={`karaoke${enLinea ? ' karaoke--linea' : ''}`} aria-hidden="true" data-sale={!activo || undefined} style={{ '--karaoke-tono': color } as CSSProperties}>
      <p key={f} className="karaoke__frase">
        {frase.map((p, i) => (
          <span key={i} className={`karaoke__palabra${i < resto ? ' es-dicha' : i === resto ? ' es-ahora' : ' es-falta'}`} data-quieto={quieto || undefined}>
            {p}
          </span>
        ))}
      </p>
    </div>,
    destino,
  );
}
