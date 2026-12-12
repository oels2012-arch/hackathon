/**
 * T-031 · Preguntas de ejemplo debajo del orbe: pasan de una en una (la que sale se va hacia arriba,
 * la nueva sube desde abajo). Cambian con la sección. Se detienen si el cursor o el foco están encima,
 * para que dé tiempo de leer (WCAG 2.2.2). Tocar una la pregunta.
 */
import { useEffect, useRef, useState } from 'react';

interface Props { preguntas: string[]; onPreguntar: (t: string) => void; desactivado?: boolean }

const CADA_MS = 3800; // = --dur-pregunta

export function PreguntasRotan({ preguntas, onPreguntar, desactivado }: Props) {
  const [i, setI] = useState(0);
  const [saliente, setSaliente] = useState<{ texto: string; n: number } | null>(null);
  const [quieta, setQuieta] = useState(false);
  const clave = preguntas.join('|');
  const iRef = useRef(0);
  iRef.current = i;
  const lista = useRef(preguntas);
  lista.current = preguntas;

  useEffect(() => { setI(0); setSaliente(null); }, [clave]);

  useEffect(() => {
    if (quieta || lista.current.length < 2) return;
    const t = setInterval(() => {
      const x = iRef.current;
      const ps = lista.current;
      setSaliente({ texto: ps[x % ps.length]!, n: x });
      setI(x + 1);
    }, CADA_MS);
    return () => clearInterval(t);
  }, [quieta, clave]);

  const actual = preguntas[i % preguntas.length];
  if (!actual) return null;
  return (
    <div
      className="preguntas"
      onPointerEnter={() => setQuieta(true)}
      onPointerLeave={() => setQuieta(false)}
      onFocus={() => setQuieta(true)}
      onBlur={() => setQuieta(false)}
    >
      <span className="preguntas__pista" aria-hidden="true">Prueba:</span>
      <span className="preguntas__marco">
        {saliente && (
          <span key={'s' + saliente.n} className="preguntas__op preguntas__op--sale" aria-hidden="true" onAnimationEnd={() => setSaliente(null)}>
            “{saliente.texto}”
          </span>
        )}
        <button key={clave + i} type="button" className="preguntas__op preguntas__op--entra" disabled={desactivado} onClick={() => onPreguntar(actual)}>
          <span className="visually-hidden">Preguntar: </span>“{actual}”
        </button>
      </span>
    </div>
  );
}
