/**
 * T-031 · Histórico: botoncito abajo. Al tocarlo, la é-reloj gira (~600 ms) y luego sale la lista de cambios:
 * qué cambió, antes → después, a qué hora y si fue con la voz o con un clic. El último se puede deshacer.
 * Cada cambio nuevo hace latir el botón (el cambio "cae" ahí).
 */
import { useEffect, useRef, useState } from 'react';
import { Icono } from '../app/Icono';
import { hora } from '../palabras';
import { quitarCambio, useCambios, type Cambio } from './registro';
import { RelojE } from './RelojE';

const CARGA_MS = 600; // = --dur-loader

export function Historico() {
  const lista = useCambios();
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const hoja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    setCargando(true);
    const t = setTimeout(() => setCargando(false), CARGA_MS);
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setAbierto(false); boton.current?.focus(); } };
    addEventListener('keydown', tecla);
    requestAnimationFrame(() => hoja.current?.focus());
    return () => { clearTimeout(t); removeEventListener('keydown', tecla); };
  }, [abierto]);

  const deshacer = async (c: Cambio) => {
    await c.deshacer?.();
    quitarCambio(c.id);
  };

  return (
    <div className="historico">
      <button
        ref={boton}
        type="button"
        className="historico__boton"
        aria-expanded={abierto}
        aria-controls="historico-hoja"
        onClick={() => setAbierto((a) => !a)}
      >
        {lista.length > 0 && <span key={lista.length} className="historico__pulso" aria-hidden="true" />}
        <Icono nombre="reloj" />
        <span className="historico__texto">Histórico</span>
        {lista.length > 0 && <span className="historico__cuenta" aria-label={`, ${lista.length} cambios`}>{lista.length}</span>}
      </button>
      {abierto && (
        <div ref={hoja} id="historico-hoja" className="historico__hoja" role="region" aria-label="Histórico de cambios" tabIndex={-1}>
          <div className="historico__arriba">
            <p className="historico__titulo">Lo que cambió hoy</p>
            <button type="button" className="historico__cerrar" aria-label="Cerrar el histórico" onClick={() => { setAbierto(false); boton.current?.focus(); }}>
              <Icono nombre="cerrar" />
            </button>
          </div>
          {cargando ? (
            <div className="historico__carga"><RelojE texto="Cargando el histórico" /></div>
          ) : lista.length === 0 ? (
            <p className="historico__vacio">Todavía no hay cambios. Lo que hagas con la voz o con un clic aparece aquí.</p>
          ) : (
            <ol className="historico__lista">
              {lista.map((c, i) => (
                <li key={c.id} className="historico__cambio" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                  <p className="historico__que">{c.que}</p>
                  {(c.antes || c.despues) && (
                    <p className="historico__antes-despues">
                      {c.antes && <span className="historico__antes">{c.antes}</span>}
                      {c.antes && c.despues && <span aria-label=" cambió a "> → </span>}
                      {c.despues && <span className="historico__despues">{c.despues}</span>}
                    </p>
                  )}
                  <p className="historico__meta">
                    <time dateTime={c.hora.toISOString()}>{hora(c.hora)}</time> · {c.via === 'voz' ? 'con la voz' : c.via === 'pagina' ? 'desde tu página' : 'con un clic'}
                  </p>
                  {i === 0 && c.deshacer && (
                    <button type="button" className="historico__deshacer" onClick={() => deshacer(c)}>
                      <Icono nombre="deshacer" /> Deshacer
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
