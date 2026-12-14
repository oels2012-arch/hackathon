/**
 * Pendiente 7 (Eddy, 12 dic) · Ventana de vidrio de las ediciones en vivo.
 * Se monta sola encima del panel (como "Próximamente"), sin tocar el árbol de App: `montarEdicionEnVivo()`.
 *
 * Coreografía (rápida, ~1.2 s): la ventana emerge con el tinte de la sección → el título se arma palabra por palabra →
 * las filas entran en cascada → la fila del cambio se enciende con el color de la sección → el valor viejo se tacha y
 * se aparta → el nuevo entra palabra por palabra (o la cifra RUEDA dígito por dígito hasta el valor nuevo).
 * Abajo: "¿Lo guardo?" con Guardar / No (la voz también puede decir que sí). Al guardar: palomita + "Guardado" y se
 * cierra sola; "Listo" la cierra antes. Esc = No (o cerrar, si ya se guardó). El foco entra al abrir y regresa al cerrar.
 * Reduced motion: solo fundidos, la cifra aparece ya en su valor.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { dinero } from '../palabras';
import { descartarPropuesta } from '../datos/almacen';
import { confirmarYAnotar } from '../escenas/config/piezasConfig';
import { TextoArmado } from '../escenas/textoArmado';
import { useSinMovimiento } from '../graficas/movimiento';
import { cerrarEdicion, enfocarCaja, estadoEdicion, estaEscribiendo, observarAlmacen, suscribirEdicion, type FilaEdicion, type VistaEdicion } from './edicion';
import './edicion.css';

const SALIDA_MS = 380; // = --dur-media
const CIERRE_SOLO_MS = 1900;
/** Tiempos de la coreografía (s): las filas entran, la del cambio se enciende, el viejo se tacha y el nuevo llega. */
const T = { titulo: 0.12, filas: 0.28, fila: 0.06, tacha: 0.45, nuevo: 0.62 } as const;

// ── Cifra que rueda: cada dígito es una tira 0–9 que gira hasta su número ─────────────────────────────────────
function Rueda({ de, a, formato, retraso }: { de: number; a: number; formato: (n: number) => string; retraso: number }) {
  const quieto = useSinMovimiento();
  const [ya, setYa] = useState(quieto);
  useEffect(() => { if (quieto) { setYa(true); return; } const t = setTimeout(() => setYa(true), retraso * 1000); return () => clearTimeout(t); }, [retraso, quieto]);
  const final = formato(a);
  const n = Math.max(final.length, formato(de).length);
  const ver = (ya ? final : formato(de)).padStart(n, ' ');
  const meta = final.padStart(n, ' ');
  return (
    <span className="rueda">
      <span className="visually-hidden">{final}</span>
      <span className="rueda__cifras" aria-hidden="true">
        {[...ver].map((ch, k) => {
          const otro = meta[k]!;
          const digito = /\d/.test(ch) || /\d/.test(otro);
          if (!digito) return <span key={k} className="rueda__signo">{ch === ' ' ? '' : ch}</span>;
          const v = /\d/.test(ch) ? Number(ch) : 0;
          return (
            <span key={k} className="rueda__col" data-vacio={ch === ' ' || undefined} style={{ '--k': n - 1 - k } as CSSProperties}>
              <span className="rueda__tira" style={{ '--v': v } as CSSProperties}>
                {'0123456789'.split('').map((x) => <span key={x}>{x}</span>)}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

function Valor({ f, moneda }: { f: FilaEdicion; moneda: string }) {
  const formato = (n: number) => (f.numero?.formato === 'min' ? `${n} min` : dinero(n, moneda));
  if (f.modo === 'igual') return <span className="edicion__valor">{f.antes}</span>;
  return (
    <span className="edicion__valor">
      {f.antes && <s className="edicion__viejo" style={{ '--t': `${T.tacha}s` } as CSSProperties}><span className="visually-hidden">Antes: </span>{f.antes}</s>}
      {f.modo === 'sale' ? (
        <TextoArmado className="edicion__nuevo" texto={f.despues ?? ''} retraso={T.nuevo} acento={false} />
      ) : f.numero && f.modo === 'cambia' ? (
        <span className="edicion__nuevo edicion__nuevo--cifra"><Rueda de={f.numero.de} a={f.numero.a} formato={formato} retraso={T.nuevo} /></span>
      ) : (
        <TextoArmado className="edicion__nuevo" texto={f.despues ?? ''} retraso={T.nuevo} />
      )}
    </span>
  );
}

function Ventana({ vista, fase, saliendo, n }: { vista: VistaEdicion; fase: 'propuesta' | 'aplicada' | 'cerrada'; saliendo: boolean; n: number }) {
  const caja = useRef<HTMLElement>(null);
  const principal = useRef<HTMLButtonElement>(null);
  const aplicada = fase === 'aplicada';

  // El foco entra a la ventana (después de que la barra "¿Lo cambio?" de atrás tome el suyo) y regresa al cerrar.
  // Voz que actúa (14 dic) · Si el dueño está ESCRIBIENDO en la caja de preguntas, el foco se queda ahí: contesta
  // escribiendo "sí" o "no, mejor a 300" + Enter (igual que picar Guardar o No). Escape sigue cerrando la ventana.
  const escribiendo = useRef(false);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    // Al pasar del orbe grande a la escena, la caja de abajo es otra: se busca la que se ve ahora.
    escribiendo.current = estaEscribiendo();
    const t = setTimeout(() => {
      if (!escribiendo.current) { principal.current?.focus({ preventScroll: true }); return; }
      enfocarCaja();
    }, 80);
    return () => { clearTimeout(t); if (escribiendo.current) enfocarCaja(); else if (antes?.isConnected) antes.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => { if (aplicada && !escribiendo.current) principal.current?.focus({ preventScroll: true }); }, [aplicada]);
  useEffect(() => {
    const f = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !(document.activeElement as HTMLElement | null)?.matches?.('.orbe__entrada')) return;
      e.preventDefault();
      if (aplicada) cerrarEdicion(); else descartarPropuesta();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [aplicada]);

  // Guardado: se cierra sola.
  useEffect(() => {
    if (!aplicada) return;
    const t = setTimeout(cerrarEdicion, CIERRE_SOLO_MS);
    return () => clearTimeout(t);
  }, [aplicada]);

  const no = () => (aplicada ? cerrarEdicion() : descartarPropuesta());
  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); no(); return; }
    if (e.key !== 'Tab') return;
    // Tab se queda dentro de la ventana.
    const l = [...(caja.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    if (!l.length) return;
    const i = l.indexOf(document.activeElement as HTMLElement);
    const sig = e.shiftKey ? (i <= 0 ? l.length - 1 : i - 1) : (i + 1) % l.length;
    e.preventDefault();
    l[sig]!.focus();
  };

  return (
    <div className="edicion" data-sec={vista.seccion} data-fase={fase} data-saliendo={saliendo || undefined}>
      <section ref={caja} className="edicion__ventana" role="dialog" aria-modal="true" aria-labelledby={`edicion-titulo-${n}`} onKeyDown={teclas}>
        <TextoArmado como="h2" id={`edicion-titulo-${n}`} className="edicion__titulo" texto={vista.titulo} retraso={T.titulo} />
        <ul className="edicion__filas">
          {vista.filas.map((f, i) => (
            <li key={f.id} className="edicion__fila" data-modo={f.modo} style={{ '--i': i, '--t': `${T.filas + i * T.fila}s` } as CSSProperties}>
              <span className="edicion__etiqueta">{f.etiqueta}</span>
              <Valor f={f} moneda={vista.moneda} />
            </li>
          ))}
        </ul>
        <div className="edicion__pie" aria-live="polite">
          {aplicada ? (
            <>
              <span className="edicion__hecho">
                <svg className="edicion__palomita" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 L10 17.5 L19 7" /></svg>
                <TextoArmado key="guardado" texto="Guardado" retraso={0.1} acento={false} />
              </span>
              <button ref={principal} type="button" className="edicion__boton edicion__boton--principal" onClick={cerrarEdicion}>Listo</button>
            </>
          ) : (
            <>
              <TextoArmado key="pregunta" className="edicion__pregunta" texto={vista.pregunta} retraso={T.nuevo + 0.3} acento={false} />
              <span className="edicion__botones">
                <button ref={principal} type="button" className="edicion__boton edicion__boton--principal" onClick={() => confirmarYAnotar('clic')}>Guardar</button>
                <button type="button" className="edicion__boton" onClick={() => descartarPropuesta()}>No</button>
              </span>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** Raíz: sigue al estado; al cerrarse deja salir la ventana antes de quitarla. */
function EdicionEnVivo() {
  const e = useSyncExternalStore(suscribirEdicion, estadoEdicion, estadoEdicion);
  const [saliendo, setSaliendo] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (e.fase !== 'cerrada') { setSaliendo(false); setVisible(true); return; }
    if (!visible) return;
    setSaliendo(true);
    const t = setTimeout(() => { setVisible(false); setSaliendo(false); }, SALIDA_MS);
    return () => clearTimeout(t);
  }, [e.fase, e.n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!visible || !e.vista) return null;
  return <Ventana key={e.n} vista={e.vista} fase={e.fase} saliendo={saliendo} n={e.n} />;
}

let raiz: Root | null = null;

/** Monta la ventana una sola vez (en el navegador) y la pone a escuchar los cambios. */
export function montarEdicionEnVivo() {
  if (typeof document === 'undefined' || raiz) return;
  observarAlmacen();
  const nodo = document.createElement('div');
  nodo.className = 'edicion-raiz';
  document.body.appendChild(nodo);
  raiz = createRoot(nodo);
  raiz.render(<EdicionEnVivo />);
}
