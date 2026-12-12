/** Orbe sencillo del alta (el del panel ahora trae menú de secciones). Toca para hablar o escribe. */
import { useState, type FormEvent } from 'react';
import type { EstadoAsistente } from '../asistente/useAsistente';
import { OrbeParticulas } from '../orbe/OrbeParticulas';

interface Props {
  modo: 'grande' | 'chico';
  estado: EstadoAsistente;
  modoVoz: boolean;
  dicho: string;
  oido: string;
  volumen: () => number;
  onPreguntar: (texto: string) => void;
  onVoz: () => void;
  saludo?: string;
  sugeridas?: string[];
}

const AYUDA: Record<EstadoAsistente, string> = {
  reposo: '',
  conectando: 'Conectando…',
  escuchando: 'Te escucho…',
  pensando: 'Pensando…',
  hablando: '',
};

export function OrbeAlta({ modo, estado, modoVoz, dicho, oido, volumen, onPreguntar, onVoz, saludo, sugeridas }: Props) {
  const [texto, setTexto] = useState('');
  const ocupado = estado === 'pensando' || estado === 'conectando';

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t || ocupado) return;
    setTexto('');
    onPreguntar(t);
  };

  const etiqueta = modoVoz ? 'Terminar la plática por voz' : 'Hablar con tu asistente';
  const subtitulo = estado === 'hablando' || (estado === 'reposo' && dicho) ? dicho : estado === 'escuchando' && oido ? `“${oido}”` : AYUDA[estado];

  return (
    <div className={`orbe orbe--${modo}`} data-estado={estado}>
      {modo === 'grande' && saludo && <p className="orbe__saludo">{saludo}</p>}
      <button type="button" className="orbe__bola" aria-label={etiqueta} aria-pressed={modoVoz} disabled={estado === 'conectando'} onClick={onVoz}>
        <OrbeParticulas estado={estado} volumen={volumen} chico={modo === 'chico'} />
        {modoVoz && <span className="orbe__vivo" aria-hidden="true" />}
      </button>
      {modo === 'grande' && <p className="orbe__dicho" role="status" aria-live="polite">{subtitulo}</p>}
      <form className="orbe__forma" onSubmit={enviar} role="search">
        <label className="visually-hidden" htmlFor={`pregunta-${modo}`}>Pregúntale a tu asistente</label>
        <input
          id={`pregunta-${modo}`}
          className="orbe__entrada"
          type="text"
          autoComplete="off"
          enterKeyHint="send"
          placeholder={modo === 'grande' ? 'Toca el orbe o escribe aquí' : 'Pregunta otra cosa…'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={ocupado}
          maxLength={500}
        />
        <button type="submit" className="orbe__enviar" disabled={ocupado || !texto.trim()} aria-label="Preguntar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </button>
      </form>
      {modo === 'chico' && <p className="visually-hidden" role="status" aria-live="polite">{subtitulo}</p>}
      {modo === 'grande' && sugeridas && (
        <ul className="sugeridas" aria-label="Preguntas de ejemplo">
          {sugeridas.map((s) => (
            <li key={s}><button type="button" className="sugeridas__op" disabled={ocupado} onClick={() => onPreguntar(s)}>{s}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
