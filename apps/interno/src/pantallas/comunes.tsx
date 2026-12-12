/** Piezas compartidas: marco con menú, loader (é-reloj) y problema de página completa. */
import { useEffect, useRef, type ReactNode } from 'react';
import { modoEjemplo } from '../datos/api';

export function Marco({ conMenu, children }: { conMenu: boolean; children: ReactNode }) {
  return (
    <div className={conMenu ? 'pagina pagina--menu' : 'pagina'}>
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="lado">
        <p className="lado__marca"><span className="marca">¡YAKéDO!</span> <span className="lado__rotulo">Operación</span></p>
        {conMenu && (
          <nav aria-label="Secciones">
            <ul className="menu">
              <li><a className="menu__liga" href="#contenido" aria-current="page">Vista general</a></li>
            </ul>
          </nav>
        )}
        {modoEjemplo && <p className="lado__ejemplo">Datos de ejemplo (solo en desarrollo)</p>}
      </header>
      <main id="contenido" className="contenido" tabIndex={-1}>{children}</main>
    </div>
  );
}

/** Loader: la é-reloj de la marca girando su manecilla. Con movimiento reducido queda quieta. */
export function Cargador({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="cargador" role="status" aria-live="polite">
      <svg className="cargador__reloj" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="20" className="cargador__aro" />
        <line x1="24" y1="24" x2="24" y2="11" className="cargador__aguja" />
        <circle cx="24" cy="24" r="2.5" className="cargador__centro" />
      </svg>
      <span className="cargador__texto">{texto}</span>
    </div>
  );
}

export function Problema({ titulo, texto, accion }: { titulo: string; texto: string; accion?: { texto: string; hacer: () => void } }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <section className="problema" role="alert">
      <h1 ref={ref} tabIndex={-1} className="titulo">{titulo}</h1>
      <p className="bajada">{texto}</p>
      {accion && <button type="button" className="boton" onClick={accion.hacer}>{accion.texto}</button>}
    </section>
  );
}
