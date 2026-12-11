/** El orbe: el agente del panel. Toca para hablar o escribe. Estados: reposo, escuchando, pensando (R18, R22). */
import { useCallback, useState, type FormEvent } from 'react';
import { useVoz } from './voz';

export type EstadoOrbe = 'reposo' | 'escuchando' | 'pensando';

interface Props {
  modo: 'grande' | 'chico';
  pensando: boolean;
  onPreguntar: (texto: string) => void;
  saludo?: string;
  sugeridas?: string[];
}

export function Orbe({ modo, pensando, onPreguntar, saludo, sugeridas }: Props) {
  const [texto, setTexto] = useState('');
  const alTerminar = useCallback((t: string) => { setTexto(''); onPreguntar(t); }, [onPreguntar]);
  const voz = useVoz(alTerminar);
  const estado: EstadoOrbe = pensando ? 'pensando' : voz.escuchando ? 'escuchando' : 'reposo';

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t || pensando) return;
    setTexto('');
    onPreguntar(t);
  };

  const etiquetaBoton = estado === 'escuchando' ? 'Dejar de escuchar' : 'Hablar con el panel';
  const ayuda = estado === 'pensando' ? 'Pensando…' : estado === 'escuchando' ? (voz.parcial || 'Te escucho…') : voz.error;

  return (
    <div className={`orbe orbe--${modo}`} data-estado={estado}>
      {modo === 'grande' && saludo && <p className="orbe__saludo">{saludo}</p>}
      <button
        type="button"
        className="orbe__bola"
        aria-label={etiquetaBoton}
        aria-pressed={estado === 'escuchando'}
        disabled={pensando || !voz.disponible}
        title={voz.disponible ? etiquetaBoton : 'Tu navegador no escucha; escribe tu pregunta'}
        onClick={() => (voz.escuchando ? voz.parar() : voz.empezar())}
      >
        <span className="orbe__luz" aria-hidden="true" />
        <span className="orbe__luz orbe__luz--2" aria-hidden="true" />
        <span className="orbe__brillo" aria-hidden="true" />
      </button>
      <form className="orbe__forma" onSubmit={enviar} role="search">
        <label className="visually-hidden" htmlFor={`pregunta-${modo}`}>Pregúntale al panel</label>
        <input
          id={`pregunta-${modo}`}
          className="orbe__entrada"
          type="text"
          autoComplete="off"
          enterKeyHint="send"
          placeholder={modo === 'grande' ? 'Pregúntame lo que quieras' : 'Pregunta otra cosa…'}
          value={estado === 'escuchando' ? voz.parcial : texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={pensando}
          maxLength={500}
        />
        <button type="submit" className="orbe__enviar" disabled={pensando || !texto.trim()} aria-label="Preguntar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </button>
      </form>
      <p className="orbe__ayuda" role="status" aria-live="polite">{ayuda ?? ''}</p>
      {modo === 'grande' && sugeridas && (
        <ul className="sugeridas" aria-label="Preguntas de ejemplo">
          {sugeridas.map((s) => (
            <li key={s}><button type="button" className="sugeridas__op" disabled={pensando} onClick={() => onPreguntar(s)}>{s}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
