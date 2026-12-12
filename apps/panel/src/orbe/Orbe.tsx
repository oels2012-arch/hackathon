/**
 * El orbe: el asistente del dueño (T-031).
 * - T-039: tocarlo (clic, Enter o Espacio) = hablar de inmediato.
 * - T-043: con la plática abierta, tocarlo = silenciar / activar MI micrófono. Nunca corta al asistente:
 *   termina sus oraciones. Prendido = me escucha; tenue = mi micrófono está en mute. Sin aro alrededor.
 *   Las secciones se abren con el botón de cuadritos a la izquierda de la caja (menú circular).
 * - Debajo, lo que dijo y las preguntas de ejemplo de la sección, pasando de una en una.
 * - T-051: junto al orbe grande, una etiqueta corta del estado ("Te escucho…", "Pensando…"), sin caja; en el dock la
 *   misma etiqueta va en su línea, a la derecha del orbe.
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
import { desbloquearAudio } from '../voz/desbloquear';
import { useMicro, type Volumen } from '../voz/micro';

interface Props {
  estado: EstadoAsistente;
  modoVoz: boolean;
  dicho: string;
  oido: string;
  volumen: Volumen;
  onPreguntar: (texto: string) => void;
  onVoz: () => void;
  saludo?: string;
  /** Preguntas de ejemplo que pasan de una en una (panel). */
  preguntas?: string[];
  /** Con secciones aparece el botón que abre el menú circular. Tocar el orbe SIEMPRE habla. */
  secciones?: Seccion[];
  seccion?: IdSeccion;
  onSeccion?: (s: Seccion) => void;
  /**
   * grande = reposo, al centro · dock = hay escena: orbe pequeño abajo con su línea y la caja de texto
   * · chico = compatibilidad con el alta.
   */
  modo?: 'grande' | 'chico' | 'dock';
  sugeridas?: string[];
  /** T-048 · Entrada del panel (solo el grande): 'espera' = aún no aparece; 'arma' = sus partículas llegan. */
  entrada?: 'espera' | 'arma';
}

const AYUDA: Record<EstadoAsistente, string> = {
  reposo: '',
  conectando: 'Conectando…',
  escuchando: 'Te escucho…',
  pensando: 'Pensando…',
  hablando: '',
};

const ESCALA_VUELO = 0.42;
const TAM_VUELO = 64;

export function Orbe({ estado, modoVoz, dicho, oido, volumen, onPreguntar, onVoz, saludo, preguntas, secciones, seccion, onSeccion, modo = 'grande', sugeridas, entrada }: Props) {
  const conMenu = !!secciones?.length;
  const grande = modo === 'grande';
  const dock = modo === 'dock';
  const conLinea = grande || dock;
  const [texto, setTexto] = useState('');
  const [menu, setMenu] = useState(false);
  const [senal, setSenal] = useState<DOMRect | null>(null);
  const bola = useRef<HTMLButtonElement>(null);
  const botonMenu = useRef<HTMLButtonElement>(null);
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
    // El orbe grande se encoge al volar; el del dock vuela de su tamaño.
    const base = r.width / (actual.a || 1);
    const escala = Math.min(1, Math.max(ESCALA_VUELO, TAM_VUELO / base));
    const lado = base * escala;
    // Se para justo arriba a la izquierda del destino, sin salirse de la pantalla.
    const x = Math.min(innerWidth - lado / 2, Math.max(lado / 2, rect.left - lado * 0.15));
    const y = Math.min(innerHeight - lado / 2, Math.max(lado / 2, rect.top - lado * 0.15));
    el.dataset.vuela = '';
    el.style.transform = `translate(${x - cx}px, ${y - cy}px) scale(${escala})`;
  }), [quieto]);

  const cerrarMenu = useCallback((devolverFoco: boolean) => {
    setMenu(false);
    if (devolverFoco) botonMenu.current?.focus();
  }, []);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t || ocupado) return;
    desbloquearAudio(); // Pro contesta hablando también lo escrito: Safari necesita el toque.
    setTexto('');
    onPreguntar(t);
  };

  const tocar = () => {
    // Vibración corta donde exista (Android/Chrome). iOS Safari no tiene API web de vibración: ahí no se hace nada.
    try { navigator.vibrate?.(12); } catch { /* sin vibración */ }
    // Safari: el audio (y el medidor del micrófono) se desbloquea aquí, dentro del toque, antes de cualquier await.
    desbloquearAudio();
    setMenu(false);
    onVoz();
  };
  const hablarDesde = () => { desbloquearAudio(); onVoz(); };

  const enEscucha = estado === 'escuchando';
  const micro = useMicro();
  const etiqueta = micro === 'abierto' ? 'Silenciar mi micrófono' : micro === 'silenciado' ? 'Activar mi micrófono' : 'Hablar con tu asistente';
  const subtitulo = estado === 'hablando' || (estado === 'reposo' && dicho) ? dicho : estado === 'escuchando' && oido ? `“${oido}”` : AYUDA[estado];
  // T-051 · En el grande la etiqueta va pegada al orbe: la línea de abajo no la repite (solo la anuncia al lector).
  const etiquetaEstado = AYUDA[estado];
  const soloAyuda = grande && !!etiquetaEstado && subtitulo === etiquetaEstado;

  return (
    <div className={`orbe orbe--${modo}${menu ? ' orbe--menu' : ''}`} data-estado={estado} data-entrada={grande ? entrada : undefined}>
      {grande && saludo && <p className="orbe__saludo escalon" style={{ '--i': 0 } as CSSProperties}>{saludo}</p>}
      <div className="orbe__escena">
        <button
          ref={bola}
          type="button"
          className="orbe__bola"
          aria-label={etiqueta}
          aria-pressed={micro === 'abierto' || modoVoz}
          disabled={estado === 'conectando'}
          onClick={tocar}
        >
          <span ref={cuerpo} className="orbe__cuerpo">
            <OrbeParticulas estado={estado} volumen={volumen} chico={!grande} micro={micro} entrada={grande ? entrada : undefined} />
          </span>
        </button>
        {grande && (
          <span className="orbe__estado" data-estado={estado} aria-hidden="true">
            {etiquetaEstado && <span key={estado} className="orbe__estado-texto">{etiquetaEstado}</span>}
          </span>
        )}
        {menu && secciones && (
          <MenuCircular
            secciones={secciones}
            actual={seccion ?? secciones[0]!.id}
            onElegir={(s) => { setMenu(false); onSeccion?.(s); }}
            onHablar={() => { setMenu(false); hablarDesde(); }}
            onCerrar={cerrarMenu}
          />
        )}
      </div>
      <div className="orbe__lado">
        {conLinea && sugeridas && sugeridas.length > 0 && !subtitulo ? (
          <ul className="sugeridas" aria-label="Prueba con">
            {sugeridas.map((x) => (
              <li key={x}><button type="button" className="sugeridas__op" disabled={ocupado} onClick={() => onPreguntar(x)}>{x}</button></li>
            ))}
          </ul>
        ) : conLinea ? (
          <div className="orbe__linea escalon" style={{ '--i': 1 } as CSSProperties}>
            {soloAyuda
              ? <p className="visually-hidden" role="status" aria-live="polite">{subtitulo}</p>
              : subtitulo
              ? <p key={subtitulo} className={`orbe__dicho${subtitulo === etiquetaEstado ? ' orbe__dicho--estado' : ''}`} role="status" aria-live="polite">{subtitulo}</p>
              : preguntas ? <PreguntasRotan preguntas={preguntas} onPreguntar={onPreguntar} desactivado={ocupado} /> : null}
            {!subtitulo && <p className="visually-hidden" role="status" aria-live="polite" />}
          </div>
        ) : null}
        <form className="orbe__forma escalon" style={{ '--i': 2 } as CSSProperties} onSubmit={enviar} role="search">
          {conMenu && (
            <button
              ref={botonMenu}
              type="button"
              className="orbe__enviar orbe__secciones"
              aria-expanded={menu}
              aria-label={menu ? 'Cerrar las secciones' : 'Ver las secciones'}
              onClick={() => setMenu((m) => !m)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" /></svg>
            </button>
          )}
          <label className="visually-hidden" htmlFor={`pregunta-${modo}`}>Pregúntale a tu asistente</label>
          <input
            id={`pregunta-${modo}`}
            className="orbe__entrada"
            type="text"
            autoComplete="off"
            enterKeyHint="send"
            placeholder={grande ? 'Toca el orbe o escribe aquí' : 'Escribe aquí…'}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={ocupado}
            maxLength={500}
          />
          {conMenu && !texto.trim() ? (
            <button type="button" className="orbe__enviar orbe__micro" aria-pressed={micro === 'abierto' || enEscucha} aria-label={micro === 'abierto' ? 'Silenciar mi micrófono' : micro === 'silenciado' ? 'Activar mi micrófono' : enEscucha ? 'Dejar de escuchar' : 'Hablar'} onClick={hablarDesde}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
            </button>
          ) : (
            <button type="submit" className="orbe__enviar" disabled={ocupado || !texto.trim()} aria-label="Preguntar">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
            </button>
          )}
        </form>
      </div>
      {!conLinea && <p className="visually-hidden" role="status" aria-live="polite">{subtitulo}</p>}
      {!conLinea && sugeridas && (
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
