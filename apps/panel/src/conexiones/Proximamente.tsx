/**
 * Pendiente 8 (Eddy, 12 dic) · "¿Puedo conectar WhatsApp?" → "Próximamente podrás conectar WhatsApp e Instagram"
 * y DOS ventanas emergentes de vidrio (del color de la sección) con los logos oficiales como protagonistas.
 * Se monta sola encima del panel (`abrirProximamente()`), sin tocar el árbol de App.
 * Esc, "Entendido" o tocar fuera la cierran y el foco regresa a donde estaba. Reduced motion = solo fundidos.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LogoApp } from './logos';
import './conexiones.css';
import './proximamente.css';

const APPS = [
  { app: 'whatsapp' as const, nombre: 'WhatsApp' },
  { app: 'instagram' as const, nombre: 'Instagram' },
];
const SALIDA_MS = 380; // = --dur-media

function Proximamente({ alCerrar }: { alCerrar: () => void }) {
  const [saliendo, setSaliendo] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const cerrar = () => { if (!saliendo) { setSaliendo(true); setTimeout(alCerrar, SALIDA_MS); } };
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    boton.current?.focus({ preventScroll: true });
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); cerrarRef.current(); } };
    addEventListener('keydown', f);
    return () => { removeEventListener('keydown', f); antes?.focus?.({ preventScroll: true }); };
  }, []);

  return (
    <div className="proximamente" data-saliendo={saliendo || undefined} onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
      <section className="proximamente__caja" role="dialog" aria-modal="false" aria-labelledby="proximamente-titulo">
        <h2 id="proximamente-titulo" className="proximamente__titulo">Próximamente</h2>
        <p className="proximamente__sub">Conecta tu WhatsApp e Instagram</p>
        <ul className="proximamente__ventanas">
          {APPS.map((a, k) => (
            <li key={a.app} className="proximamente__ventana" data-app={a.app} style={{ '--i': k } as CSSProperties}>
              <span className="proximamente__logo"><LogoApp app={a.app} /></span>
              <span className="proximamente__nombre">{a.nombre}</span>
            </li>
          ))}
        </ul>
        <button ref={boton} type="button" className="proximamente__cerrar" onClick={cerrar}>Entendido</button>
      </section>
    </div>
  );
}

let raiz: Root | null = null;
let nodo: HTMLDivElement | null = null;

/** Abre las dos ventanas (si ya están abiertas, no hace nada). Toman el color de la sección actual. */
export function abrirProximamente() {
  if (typeof document === 'undefined' || nodo) return;
  nodo = document.createElement('div');
  nodo.className = 'proximamente-raiz';
  const seccion = document.querySelector<HTMLElement>('.panel')?.dataset.seccion;
  if (seccion) nodo.dataset.seccion = seccion;
  document.body.appendChild(nodo);
  raiz = createRoot(nodo);
  raiz.render(<Proximamente alCerrar={cerrarProximamente} />);
}

export function cerrarProximamente() {
  raiz?.unmount();
  nodo?.remove();
  raiz = null;
  nodo = null;
}
