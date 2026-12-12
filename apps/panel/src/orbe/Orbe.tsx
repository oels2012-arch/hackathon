/**
 * El orbe: el asistente del dueño (T-031).
 * - Tocarlo abre el menú circular con las secciones (y "Hablar" al centro). Si ya está hablando, lo calla.
 * - Debajo, lo que dijo y las preguntas de ejemplo de la sección, pasando de una en una.
 * - Obedece los vuelos de vuelo.ts: va hasta algo de la pantalla, lo señala y regresa.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import '../estilo/escenario.css';
import type { EstadoAsistente } from '../asistente/useAsistente';
import type { IdSeccion, Seccion } from '../app/secciones';
import { useSinMovimiento } from '../graficas/movimiento';
import { OrbeParticulas } from './OrbeParticulas';
import { MenuCircular } from './MenuCircular';
import { PreguntasRotan } from './PreguntasRotan';
import { alPedirVuelo } from './vuelo';

interface Props {
  estado: EstadoAsistente;
  modoVoz: boolean;
  dicho: string;
  oido: string;
  volumen: () => number;
  onPreguntar: (texto: string) => void;
  onVoz: () => void;
  saludo?: string;
  /** Preguntas de ejemplo que pasan de una en una (panel). */
  preguntas?: string[];
  /** Con secciones, tocar el orbe abre el menú circular; sin ellas, tocarlo habla (como en el alta). */
  secciones?: Seccion[];
  seccion?: IdSeccion;
  onSeccion?: (s: Seccion) => void;
  /** Compatibilidad con el alta: tamaño y opciones fijas debajo del orbe. */
  modo?: 'grande' | 'chico';
  sugeridas?: string[];
}

const AYUDA: Record<EstadoAsistente, string> = {
  reposo: '',
  conectando: 'Conectando…',
  escuchando: 'Te escucho…',
  pensando: 'Pensando…',
  hablando: '',
};

const ESCALA_VUELO = 0.42;

export function Orbe({ estado, modoVoz, dicho, oido, volumen, onPreguntar, onVoz, saludo, preguntas, secciones, seccion, onSeccion, modo = 'grande', sugeridas }: Props) {
  const conMenu = !!secciones?.length;
  const grande = modo === 'grande';
  const [texto, setTexto] = useState('');
  const [menu, setMenu] = useState(false);
  const [senal, setSenal] = useState<DOMRect | null>(null);
  const bola = useRef<HTMLButtonElement>(null);
  const cuerpo = useRef<HTMLSpanElement>(null);
  const quieto = useSinMovimiento();
  const ocupado = estado === 'pensando' || estado === 'conectando';

  // Vuelos: el orbe se mueve con transform (no cambia el lugar de nada más en la pantalla).
  useEffect(() => alPedirVuelo(({ rect, listo }) => {
    const el = cuerpo.current;
    setSenal(rect);
    if (!el || quieto) { listo(); return; }
    let hecho = false;
    const fin = () => { if (!hecho) { hecho = true; el.removeEventListener('transitionend', fin); listo(); } };
    el.addEventListener('transitionend', fin);
    setTimeout(fin, 1200); // por si el navegador no avisa
    if (!rect) { el.style.transform = ''; delete el.dataset.vuela; return; }
    const r = el.getBoundingClientRect();
    const actual = el.style.transform ? new DOMMatrix(getComputedStyle(el).transform) : new DOMMatrix();
    const cx = r.left + r.width / 2 - actual.m41;
    const cy = r.top + r.height / 2 - actual.m42;
    const lado = (r.width / (actual.a || 1)) * ESCALA_VUELO;
    // Se para justo arriba a la izquierda del destino, sin salirse de la pantalla.
    const x = Math.min(innerWidth - lado / 2, Math.max(lado / 2, rect.left - lado * 0.15));
    const y = Math.min(innerHeight - lado / 2, Math.max(lado / 2, rect.top - lado * 0.15));
    el.dataset.vuela = '';
    el.style.transform = `translate(${x - cx}px, ${y - cy}px) scale(${ESCALA_VUELO})`;
  }), [quieto]);

  const cerrarMenu = useCallback((devolverFoco: boolean) => {
    setMenu(false);
    if (devolverFoco) bola.current?.focus();
  }, []);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t || ocupado) return;
    setTexto('');
    onPreguntar(t);
  };

  const tocar = () => {
    if (modoVoz || !conMenu) { onVoz(); return; }
    setMenu((m) => !m);
  };

  const etiqueta = modoVoz ? 'Terminar la plática por voz' : !conMenu ? 'Hablar con tu asistente' : menu ? 'Cerrar el menú de secciones' : 'Abrir el menú: secciones y hablar';
  const subtitulo = estado === 'hablando' || (estado === 'reposo' && dicho) ? dicho : estado === 'escuchando' && oido ? `“${oido}”` : AYUDA[estado];

  return (
    <div className={`orbe orbe--${modo}${menu ? ' orbe--menu' : ''}`} data-estado={estado}>
      {grande && saludo && <p className="orbe__saludo">{saludo}</p>}
      <div className="orbe__escena">
        <button
          ref={bola}
          type="button"
          className="orbe__bola"
          aria-label={etiqueta}
          aria-expanded={modoVoz || !conMenu ? undefined : menu}
          aria-pressed={modoVoz || undefined}
          disabled={estado === 'conectando'}
          onClick={tocar}
        >
          <span ref={cuerpo} className="orbe__cuerpo">
            <OrbeParticulas estado={estado} volumen={volumen} chico={!grande} />
            {modoVoz && <span className="orbe__vivo" aria-hidden="true" />}
          </span>
        </button>
        {menu && secciones && (
          <MenuCircular
            secciones={secciones}
            actual={seccion ?? secciones[0]!.id}
            onElegir={(s) => { setMenu(false); onSeccion?.(s); }}
            onHablar={() => { setMenu(false); onVoz(); }}
            onCerrar={cerrarMenu}
          />
        )}
      </div>
      {grande && <p className="orbe__dicho" role="status" aria-live="polite">{subtitulo}</p>}
      {grande && preguntas && <PreguntasRotan preguntas={preguntas} onPreguntar={onPreguntar} desactivado={ocupado} />}
      <form className="orbe__forma" onSubmit={enviar} role="search">
        <label className="visually-hidden" htmlFor={`pregunta-${modo}`}>Pregúntale a tu asistente</label>
        <input
          id={`pregunta-${modo}`}
          className="orbe__entrada"
          type="text"
          autoComplete="off"
          enterKeyHint="send"
          placeholder={grande ? 'Toca el orbe o escribe aquí' : 'Pregunta otra cosa…'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={ocupado}
          maxLength={500}
        />
        <button type="submit" className="orbe__enviar" disabled={ocupado || !texto.trim()} aria-label="Preguntar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </button>
      </form>
      {!grande && <p className="visually-hidden" role="status" aria-live="polite">{subtitulo}</p>}
      {grande && sugeridas && (
        <ul className="sugeridas" aria-label="Opciones">
          {sugeridas.map((x) => (
            <li key={x}><button type="button" className="sugeridas__op" disabled={ocupado} onClick={() => onPreguntar(x)}>{x}</button></li>
          ))}
        </ul>
      )}
      {senal && (
        <span
          className="senal"
          aria-hidden="true"
          style={{ '--s-x': `${senal.left}px`, '--s-y': `${senal.top}px`, '--s-w': `${senal.width}px`, '--s-h': `${senal.height}px` } as CSSProperties}
        />
      )}
    </div>
  );
}
