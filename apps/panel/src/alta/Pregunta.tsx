/**
 * Modo texto del alta: UNA pregunta, grande y centrada, con su campo para escribir. Sin orbe.
 * Cada pregunta entra palabra por palabra y sale antes de la siguiente (con reduced-motion: solo fundido).
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';

const SALIDA_MS = 260;

interface Props {
  /** Pregunta vigente (cambia → sale la anterior y entra esta). */
  pregunta: string;
  etiqueta?: string;
  opciones: string[];
  ocupado: boolean;
  /** Texto de ayuda dentro del campo. */
  ejemplo?: string;
  onResponder: (t: string) => void;
}

export function Pregunta({ pregunta, etiqueta, opciones, ocupado, ejemplo, onResponder }: Props) {
  const [mostrada, setMostrada] = useState({ pregunta, etiqueta, opciones });
  const [saliendo, setSaliendo] = useState(false);
  const [texto, setTexto] = useState('');
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pregunta === mostrada.pregunta) { setMostrada({ pregunta, etiqueta, opciones }); return; }
    setSaliendo(true);
    const t = setTimeout(() => { setMostrada({ pregunta, etiqueta, opciones }); setSaliendo(false); setTexto(''); }, SALIDA_MS);
    return () => clearTimeout(t);
  }, [pregunta, etiqueta, opciones.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!saliendo) campo.current?.focus({ preventScroll: true }); }, [mostrada.pregunta, saliendo]);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t || ocupado) return;
    onResponder(t);
  };

  const palabras = mostrada.pregunta.split(' ');
  return (
    <section className={`pregunta${saliendo ? ' pregunta--sale' : ''}`} aria-labelledby="pregunta-texto" key={mostrada.pregunta}>
      {mostrada.etiqueta && <p className="pregunta__etiqueta">{mostrada.etiqueta}</p>}
      <h1 id="pregunta-texto" className="pregunta__texto" tabIndex={-1} data-enfocar aria-label={mostrada.pregunta}>
        {palabras.map((p, i) => <span key={i} className="pregunta__palabra" style={{ ['--i' as string]: i }} aria-hidden="true">{p} </span>)}
      </h1>
      {mostrada.opciones.length > 0 && (
        <ul className="pregunta__opciones" aria-label="Respuestas rápidas">
          {mostrada.opciones.map((o, i) => (
            <li key={o} style={{ ['--i' as string]: i + palabras.length }}>
              <button type="button" className="pregunta__opcion" disabled={ocupado} onClick={() => onResponder(o)}>{o}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="pregunta__forma" onSubmit={enviar}>
        <label className="visually-hidden" htmlFor="respuesta">Tu respuesta</label>
        <input
          ref={campo}
          id="respuesta"
          className="pregunta__campo"
          type="text"
          autoComplete="off"
          enterKeyHint="send"
          placeholder={ejemplo ?? 'Escribe tu respuesta'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={ocupado}
          maxLength={500}
        />
        <button type="submit" className="pregunta__enviar" disabled={ocupado || !texto.trim()} aria-label="Contestar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </button>
      </form>
    </section>
  );
}
