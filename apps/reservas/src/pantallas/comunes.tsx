/** Piezas compartidas: marco de la página, loader, aviso de error y problema de página completa. */
import { useEffect, useRef, type ReactNode } from 'react';
import { modoEjemplo } from '../datos/api';

export function Marco({ negocio, rotulo = 'Aparta tu cita', children }: { negocio?: { nombre: string; giro: string }; rotulo?: string; children: ReactNode }) {
  return (
    <div className="pagina">
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="cabeza">
        {negocio ? (
          <>
            <p className="cabeza__giro">{negocio.giro}</p>
            <p className="cabeza__nombre">{negocio.nombre}</p>
          </>
        ) : (
          <p className="cabeza__nombre">{rotulo}</p>
        )}
      </header>
      <main id="contenido" className="contenido">{children}</main>
      <footer className="pie">
        <span>Citas con <b className="marca">¡YAKéDO!</b></span>
        {modoEjemplo && <span className="pie__ejemplo">Datos de ejemplo (solo en desarrollo)</span>}
      </footer>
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

/** Aviso de error dentro del flujo. Se anuncia solo (role=alert) y puede traer una acción. */
export function Aviso({ texto, accion }: { texto: string; accion?: { texto: string; hacer: () => void } }) {
  return (
    <div className="aviso" role="alert">
      <p>{texto}</p>
      {accion && <button type="button" className="boton boton--chico" onClick={accion.hacer}>{accion.texto}</button>}
    </div>
  );
}

/** Pantalla completa de "algo no está": negocio inexistente, liga rota, sin red al entrar. */
export function Problema({ titulo, texto, accion }: { titulo: string; texto: string; accion?: { texto: string; hacer: () => void } }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <section className="problema" role="alert">
      <h1 ref={ref} tabIndex={-1} className="titulo">{titulo}</h1>
      <p className="bajada">{texto}</p>
      {accion && <button type="button" className="boton boton--principal" onClick={accion.hacer}>{accion.texto}</button>}
    </section>
  );
}
