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
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { animate } from 'motion';
import { createPortal } from 'react-dom';
import '../estilo/escenario.css';
import './orbe.css';
import type { EstadoAsistente } from '../asistente/useAsistente';
import type { IdSeccion, Seccion } from '../app/secciones';
import { useSinMovimiento } from '../graficas/movimiento';
import { OrbeParticulas } from './OrbeParticulas';
import { MenuCircular } from './MenuCircular';
import { PreguntasRotan } from './PreguntasRotan';
import { alPedirVuelo, puntoJunto } from './vuelo';
import { BANDA_MOVIL, hayRespuesta, mirarA, puntoPresentador, tamPresentador, xEnTarima } from './presentador';
import { usePresentaEscena, useSalidaBajoBarra } from './presentaEscena';
import { Karaoke } from '../vistas/Karaoke';
import { useEnsayoHabla, volumenDeEnsayo } from './ensayo';
import { desbloquearAudio } from '../voz/desbloquear';
import { conDetalle, useMicro, type Volumen } from '../voz/micro';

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
/** 12 dic · Tamaño del orbe cuando acompaña un dato (px): chico, para no tapar nada. */
const TAM_JUNTO = { movil: 44, escritorio: 58 } as const;
/** Resorte del vuelo: llega en ~0.55 s, con un rebote mínimo; si cambia de destino a medio camino, conserva la velocidad. */
const RESORTE = { type: 'spring', visualDuration: 0.55, bounce: 0.18 } as const;
/** 14 dic · Resorte del presentador: un poco más pausado (camina de un punto a otro, no brinca). */
const RESORTE_PRESENTA = { type: 'spring', visualDuration: 0.7, bounce: 0.12 } as const;

export function Orbe({ estado: estadoReal, modoVoz, dicho, oido, volumen: volumenReal, onPreguntar, onVoz, saludo, preguntas, secciones, seccion, onSeccion, modo = 'grande', sugeridas, entrada }: Props) {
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
  // Ensayo (solo desarrollo): el orbe habla con un volumen sintético.
  const ensayo = useEnsayoHabla();
  const estado: EstadoAsistente = ensayo ? 'hablando' : estadoReal;
  // Volumen estable (no reinicia el dibujo): lee del real o del ensayo según toque.
  const volRef = useRef<Volumen>(volumenReal);
  volRef.current = ensayo ? conDetalle(volumenDeEnsayo, () => 0, volumenDeEnsayo) : volumenReal;
  const volumen = useMemo<Volumen>(() => conDetalle(
    () => volRef.current(),
    () => volRef.current.entrada?.() ?? 0,
    () => volRef.current.salida?.() ?? volRef.current(),
  ), []);
  const ocupado = estado === 'pensando' || estado === 'conectando';

  // Vuelos: el orbe se mueve con transform (no cambia el lugar de nada más en la pantalla). 12 dic · con resorte (motion).
  // 14 dic · Además PRESENTA: se hace grande y se para junto a lo que explica (presentador.ts), lo mira y regresa al pie.
  const pos = useRef({ x: 0, y: 0, s: 1 });
  /** Tamaño (px) del orbe mientras presenta; null = está en su lugar de siempre. */
  const presenta = useRef<number | null>(null);
  const turno = useRef(0);
  const enPresentacion = useRef(false);
  useEffect(() => alPedirVuelo(({ rect, listo, opciones }) => {
    const el = cuerpo.current;
    const junto = Boolean(opciones?.junto);
    // Mientras presenta, manda quien presenta: los otros vuelos (p. ej. "señalar" la escena) no lo interrumpen.
    if (opciones?.presenta) enPresentacion.current = true;
    else if (opciones?.suelta) enPresentacion.current = false;
    else if (enPresentacion.current) { listo(); return; }
    setSenal(junto ? null : rect);
    if (!el || quieto) { listo(); return; }
    // Si el vuelo se interrumpe con otro, el aviso de "llegué" sale igual (a más tardar en 1.2 s).
    let hecho = false;
    const fin = () => { if (!hecho) { hecho = true; listo(); } };
    setTimeout(fin, 1200);
    const mio = ++turno.current;
    const pie = el.closest<HTMLElement>('.pie');
    // Centro "de casa" y su lado real: se miden en el botón (no se mueve), así no importa si va a medio vuelo.
    const r = (el.parentElement ?? el).getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const base = r.width;
    if (!rect) {
      mirarA(null);
      delete el.dataset.junto;
      el.style.removeProperty('--orbe-tinte');
      const lado = presenta.current;
      if (lado) {
        // De regreso al pie: se encoge a su tamaño de casa y, al llegar, deja de ser presentador.
        marcar(pie, null);
        pos.current = { x: 0, y: 0, s: base / lado };
        void animate(el, { x: 0, y: 0, scale: base / lado }, RESORTE).then(() => {
          if (turno.current === mio) {
            presenta.current = null;
            delete el.dataset.presenta; delete el.dataset.vuela;
            el.style.removeProperty('--lado-presenta');
            pos.current = { x: 0, y: 0, s: 1 };
            void animate(el, { scale: 1 }, { duration: 0 });
          }
          fin();
        });
        return;
      }
      pos.current = { x: 0, y: 0, s: 1 };
      void animate(el, { x: 0, y: 0, scale: 1 }, RESORTE).then(() => { if (pos.current.s === 1 && !pos.current.x) delete el.dataset.vuela; fin(); });
      return;
    }
    if (opciones?.presenta) {
      const W = innerWidth;
      const techo = (document.querySelector('.barra')?.getBoundingClientRect().bottom ?? 0) + 8;
      let lado = tamPresentador(W);
      let objetivo = rect;
      const p = puntoPresentador(rect, opciones.presenta.columna, lado, { w: W, h: innerHeight, techo, piso: pie?.getBoundingClientRect().top ?? innerHeight });
      let x: number, y: number;
      if (p.modo === 'lado') {
        marcar(pie, 'lado');
        ({ x, y, lado } = p);
      } else {
        // Celular: el pie crece y le hace su tarima arriba (el contenido se recorre, nada queda debajo).
        const nueva = !!pie && pie.dataset.presenta !== 'tarima';
        if (pie) pie.style.setProperty('--banda', `${BANDA_MOVIL}px`);
        marcar(pie, 'tarima');
        const pr = pie?.getBoundingClientRect();
        const pad = pie ? parseFloat(getComputedStyle(pie).paddingTop) : 0;
        y = (pr?.top ?? innerHeight - BANDA_MOVIL) + pad + BANDA_MOVIL / 2;
        x = xEnTarima(rect.left + rect.width / 2, W, lado);
        // La página crece un cuadro después (el pie reserva su alto): entonces se vuelve a asomar lo que explica.
        const quienEl = opciones.presenta.el;
        if (nueva && quienEl) setTimeout(() => asomar(quienEl, techo, pie), 180);
      }
      // Si lo que explica quedó fuera de la franja visible (abajo del pie o arriba), la pantalla se recorre.
      const piso = (pie?.getBoundingClientRect().top ?? innerHeight) - PISO_AIRE;
      const quien = opciones.presenta.el?.getBoundingClientRect() ?? rect;
      if (quien.bottom > piso || quien.top < techo) {
        const delta = deltaAsomar(quien, techo, piso);
        if (Math.abs(delta) > 2) {
          scrollBy({ top: delta, behavior: 'smooth' });
          objetivo = new DOMRect(rect.left, rect.top - delta, rect.width, rect.height);
          if (p.modo === 'lado') y = Math.min(piso - lado / 2, Math.max(techo + lado / 2, objetivo.top + objetivo.height / 2));
        }
      }
      // Lo que dice va JUNTO al orbe (orbe__habla vive en <body>): en celular a su derecha, en la tarima; en escritorio
      // debajo de él (o arriba si no cabe), sin meterse a la columna. Se desliza con él (transform, barato).
      const habla = document.querySelector<HTMLElement>('.orbe__habla');
      if (habla) {
        let hx: number, hy: number, hw: number, hh: number;
        if (p.modo === 'lado') {
          const col = opciones.presenta.columna;
          const libre = x < col.left ? 2 * (col.left - 12 - x) : 2 * (x - (col.left + col.width) - 12);
          hw = Math.max(160, Math.min(lado + 60, libre, 2 * x - 16));
          hh = 120;
          hx = x - hw / 2;
          hy = y + lado / 2 + 4 + hh <= piso + PISO_AIRE ? y + lado / 2 + 4 : y - lado / 2 - hh - 4;
          habla.dataset.lado = '';
        } else {
          hx = x + lado / 2 + 16;
          hw = W - hx - 16;
          hh = BANDA_MOVIL;
          hy = y - BANDA_MOVIL / 2;
          delete habla.dataset.lado;
        }
        habla.style.width = `${Math.round(hw)}px`;
        habla.style.height = `${Math.round(hh)}px`;
        habla.style.transform = `translate(${Math.round(hx)}px, ${Math.round(hy)}px)`;
      }
      // Los ojos miran el centro de lo que explica.
      mirarA({ x: objetivo.left + objetivo.width / 2, y: objetivo.top + objetivo.height / 2 });
      if (presenta.current !== lado) {
        // Cambia de tamaño REAL (el lienzo se dibuja nítido a su nuevo tamaño) conservando cómo se ve en este cuadro.
        const visto = pos.current.s * (presenta.current ?? base);
        el.style.setProperty('--lado-presenta', `${lado}px`);
        el.dataset.presenta = '';
        presenta.current = lado;
        void animate(el, { x: pos.current.x, y: pos.current.y, scale: visto / lado }, { duration: 0 });
      }
      el.dataset.vuela = '';
      el.dataset.junto = '';
      if (opciones.tinte) el.style.setProperty('--orbe-tinte', opciones.tinte);
      // Ya está ahí (p. ej. la pantalla se movió un pelito): no se reinicia el resorte.
      if (pos.current.s === 1 && Math.abs(pos.current.x - (x - cx)) < 2 && Math.abs(pos.current.y - (y - cy)) < 2) { fin(); return; }
      pos.current = { x: x - cx, y: y - cy, s: 1 };
      void animate(el, { x: x - cx, y: y - cy, scale: 1 }, RESORTE_PRESENTA).then(fin);
      return;
    }
    let x: number, y: number, escala: number;
    if (junto) {
      const tam = innerWidth < 700 ? TAM_JUNTO.movil : TAM_JUNTO.escritorio;
      escala = Math.min(1, tam / base);
      const p = puntoJunto(rect, base * escala, { w: innerWidth, h: innerHeight }, 10, opciones?.arriba);
      ({ x, y } = p);
      if (p.lado) escala = p.lado / base;
      el.dataset.junto = '';
      if (opciones?.tinte) el.style.setProperty('--orbe-tinte', opciones.tinte);
    } else {
      // El orbe grande se encoge al volar; el del dock vuela de su tamaño. Se para arriba a la izquierda del destino.
      escala = Math.min(1, Math.max(ESCALA_VUELO, TAM_VUELO / base));
      const lado = base * escala;
      x = Math.min(innerWidth - lado / 2, Math.max(lado / 2, rect.left - lado * 0.15));
      y = Math.min(innerHeight - lado / 2, Math.max(lado / 2, rect.top - lado * 0.15));
    }
    el.dataset.vuela = '';
    pos.current = { x: x - cx, y: y - cy, s: escala };
    void animate(el, { x: x - cx, y: y - cy, scale: escala }, RESORTE).then(fin);
  }), [quieto]);
  // Si el orbe se va (p. ej. vuelve el reposo) a media presentación, se quitan las marcas: los lados reaparecen.
  useEffect(() => () => { mirarA(null); marcar(cuerpo.current?.closest<HTMLElement>('.pie') ?? document.querySelector<HTMLElement>('.pie'), null); }, []);

  // 14 dic · En una ESCENA (no en una respuesta) también presenta lo que va diciendo, palabra por palabra.
  const enEscena = dock && estado === 'hablando' && !!dicho;
  const [dichoHasta, setDichoHasta] = useState('');
  usePresentaEscena(enEscena, dichoHasta);
  useSalidaBajoBarra(dock);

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
      {/* Celular: lo que dice va en la tarima, al lado del orbe presentador (el Karaoke lo pone aquí). */}
      {dock && createPortal(<div className="orbe__habla" aria-hidden="true" />, document.body)}
      {enEscena && <KaraokeEscena texto={dicho} onAvance={setDichoHasta} />}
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

/** El karaoke de la escena solo si no hay una respuesta (ella trae el suyo). */
function KaraokeEscena({ texto, onAvance }: { texto: string; onAvance: (t: string) => void }) {
  return hayRespuesta() ? null : <Karaoke texto={texto} activo onAvance={onAvance} />;
}

/** Aire entre lo que se explica y el pie (el desvanecido de arriba del pie no lo debe tapar). */
const PISO_AIRE = 44;

/** Cuánto recorrer la pantalla para que `r` quede entre `techo` y `piso` (si no cabe, se ve su inicio). */
function deltaAsomar(r: DOMRect, techo: number, piso: number): number {
  if (r.top < techo) return r.top - techo;
  return Math.min(r.bottom - piso, r.top - techo);
}

/** Recorre la pantalla (suave) para que se vea lo que explica, encima del pie. */
function asomar(el: Element, techo: number, pie: HTMLElement | null) {
  if (!el.isConnected) return;
  const piso = (pie?.getBoundingClientRect().top ?? innerHeight) - PISO_AIRE;
  const r = el.getBoundingClientRect();
  if (r.bottom > piso || r.top < techo) scrollBy({ top: deltaAsomar(r, techo, piso), behavior: 'smooth' });
}

/**
 * Avisa por atributos (no con :has, que se recalcula con cada palabra del karaoke) cómo está presentando:
 * pie[data-presenta=tarima] (crece en celular), .panel[data-presenta] (apaga los lados) y orbe__habla[data-activa].
 */
function marcar(pie: HTMLElement | null, modo: 'lado' | 'tarima' | null) {
  const panel = pie?.closest<HTMLElement>('.panel');
  const habla = document.querySelector<HTMLElement>('.orbe__habla');
  if (pie) { if (modo === 'tarima') pie.dataset.presenta = 'tarima'; else delete pie.dataset.presenta; }
  if (panel) { if (modo) panel.dataset.presenta = modo; else delete panel.dataset.presenta; }
  if (habla) { if (modo) habla.dataset.activa = ''; else delete habla.dataset.activa; }
}
