/**
 * Configuración → Conexiones (T-034). Desplegable con NUESTRO diseño: el dueño conecta SU WhatsApp Business
 * y SU Instagram. La liga de permiso la arma api-clientes con Composio; al volver (?conexion=<app>) se confirma.
 * Estados por fila: sin conectar · conectando (loader) · conectado ✓ · error (intentar de nuevo).
 * Móvil primero, Tab con foco visible, Esc cierra y regresa el foco, reduced motion = solo fundidos.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import './conexiones.css';
import { APPS, ErrorConexion, fuenteConexiones, type App, type Conexion, type EstadoConexion, type FuenteConexiones } from './fuente';

const NOMBRE: Record<App, string> = { whatsapp: 'WhatsApp Business', instagram: 'Instagram' };
/** Insight corto, no párrafo. */
const PARA_QUE: Record<App, string> = { whatsapp: 'Contesta y agenda por ti', instagram: 'Responde tus mensajes directos' };
const ESTADO_TEXTO: Record<EstadoConexion, string> = {
  sin_conectar: 'Sin conectar', conectando: 'Conectando…', conectado: 'Conectado', error: 'No se pudo',
};
const SALIDA_MS = 380; // = --dur-media
const SONDEO_MS = 1500;
const SONDEOS_MAX = 40;

type EstadoVista = EstadoConexion | 'pidiendo';

function IconoApp({ app }: { app: App }) {
  return app === 'whatsapp' ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 19.5l1.2-3.6A8 8 0 1 1 8.4 18.6z" />
      <path d="M9.2 8.6c.2-.5.6-.6.9-.6h.5l.9 2-.6.8a5.6 5.6 0 0 0 2.4 2.4l.8-.6 2 .9v.5c0 .3-.1.7-.6.9-1 .5-3 .2-4.7-1.5S8.7 9.6 9.2 8.6z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" />
    </svg>
  );
}

function IconoEnchufe() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3v5M15 3v5M6.5 8h11v3a5.5 5.5 0 0 1-11 0zM12 16.5V21" />
    </svg>
  );
}

function Palomita() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="conexiones__palomita">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Fila({ c, vista, alConectar, mensaje, indice }: {
  c: Conexion; vista: EstadoVista; alConectar: () => void; mensaje: string | null; indice: number;
}) {
  const ocupado = vista === 'pidiendo' || vista === 'conectando';
  const estadoTexto = vista === 'pidiendo' ? 'Abriendo permiso…' : ESTADO_TEXTO[vista];
  return (
    <li className="conexiones__fila" data-app={c.app} data-estado={vista} style={{ '--i': indice } as CSSProperties}>
      <span className="conexiones__icono"><IconoApp app={c.app} /></span>
      <span className="conexiones__texto">
        <span className="conexiones__nombre">{NOMBRE[c.app]}</span>
        <span className="conexiones__para">{mensaje ?? PARA_QUE[c.app]}</span>
      </span>
      <span className="conexiones__estado" role="status" aria-live="polite">
        {ocupado && <span className="conexiones__cargador" aria-hidden="true"><i /><i /><i /></span>}
        {vista === 'conectado' && <Palomita />}
        <span>{estadoTexto}</span>
      </span>
      {vista !== 'conectado' && !ocupado && (
        <button
          type="button"
          className="conexiones__accion"
          onClick={alConectar}
          disabled={!c.disponible}
          aria-label={`${vista === 'error' ? 'Intentar de nuevo con' : 'Conectar'} ${NOMBRE[c.app]}`}
        >
          {!c.disponible ? 'Muy pronto' : vista === 'error' ? 'Intentar de nuevo' : 'Conectar'}
        </button>
      )}
    </li>
  );
}

export function Conexiones({ fuente: fuenteDada, abiertoAlInicio = false }: { fuente?: FuenteConexiones; abiertoAlInicio?: boolean }) {
  const fuente = useMemo(() => fuenteDada ?? fuenteConexiones(), [fuenteDada]);
  const regreso = useMemo(() => {
    const a = new URLSearchParams(location.search).get('conexion');
    return (APPS as readonly string[]).includes(a ?? '') ? (a as App) : null;
  }, []);
  const [abierto, setAbierto] = useState(abiertoAlInicio || regreso !== null);
  const [saliendo, setSaliendo] = useState(false);
  const [conexiones, setConexiones] = useState<Conexion[] | null>(null);
  const [pidiendo, setPidiendo] = useState<App | null>(null);
  const [mensajes, setMensajes] = useState<Partial<Record<App, string>>>({});
  const [falloCarga, setFalloCarga] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();

  const cargar = useCallback(async () => {
    try {
      setConexiones(await fuente.estado());
      setFalloCarga(false);
    } catch {
      setFalloCarga(true);
    }
  }, [fuente]);

  useEffect(() => {
    void cargar();
    if (regreso) {
      const u = new URL(location.href);
      u.searchParams.delete('conexion');
      history.replaceState(history.state, '', u);
    }
  }, [cargar, regreso]);

  // Mientras alguna esté "conectando" (fue a Meta y regresa), se vuelve a preguntar.
  const hayConectando = conexiones?.some((c) => c.estado === 'conectando') ?? false;
  useEffect(() => {
    if (!hayConectando) return;
    let n = 0;
    const t = setInterval(() => { if (++n > SONDEOS_MAX) clearInterval(t); else void cargar(); }, SONDEO_MS);
    return () => clearInterval(t);
  }, [hayConectando, cargar]);

  const cerrar = useCallback(() => {
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSaliendo(true);
    setTimeout(() => { setAbierto(false); setSaliendo(false); }, reducido ? 0 : SALIDA_MS);
    boton.current?.focus();
  }, []);

  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [abierto, cerrar]);

  async function conectar(app: App) {
    setPidiendo(app);
    setMensajes((m) => ({ ...m, [app]: undefined }));
    try {
      const { liga } = await fuente.iniciar(app);
      if (liga) { location.assign(liga); return; } // se va a Meta; regresa con ?conexion=<app>
      await cargar();
    } catch (e) {
      setMensajes((m) => ({ ...m, [app]: e instanceof ErrorConexion ? e.message : 'No pudimos abrir el permiso.' }));
      setConexiones((cs) => cs?.map((c) => (c.app === app ? { ...c, estado: 'error' } : c)) ?? cs);
    }
    setPidiendo(null);
  }

  const conectadas = conexiones?.filter((c) => c.estado === 'conectado').length ?? 0;

  return (
    <section className="conexiones" aria-label="Conexiones">
      <button
        ref={boton}
        type="button"
        className="conexiones__boton"
        aria-expanded={abierto && !saliendo}
        aria-controls={id}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
      >
        <span className="conexiones__enchufe"><IconoEnchufe /></span>
        <span className="conexiones__titulo">Conexiones</span>
        <span className="conexiones__resumen" aria-label={`${conectadas} de ${APPS.length} conectadas`}>
          {APPS.map((a) => (
            <span key={a} className="conexiones__punto" data-app={a} data-on={conexiones?.find((c) => c.app === a)?.estado === 'conectado'}>
              <IconoApp app={a} />
            </span>
          ))}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="conexiones__flecha"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {abierto && (
        <div id={id} className="conexiones__caja" data-saliendo={saliendo}>
          {conexiones === null && !falloCarga && (
            <div className="conexiones__cargando" role="status">
              <span className="conexiones__cargador" aria-hidden="true"><i /><i /><i /></span>
              <span>Revisando tus conexiones…</span>
            </div>
          )}
          {falloCarga && (
            <div className="conexiones__cargando" role="alert">
              <span>No pudimos revisar tus conexiones.</span>
              <button type="button" className="conexiones__accion" onClick={() => void cargar()}>Reintentar</button>
            </div>
          )}
          {conexiones && (
            <ul className="conexiones__lista">
              {conexiones.map((c, i) => (
                <Fila
                  key={c.app}
                  c={c}
                  indice={i}
                  vista={pidiendo === c.app ? 'pidiendo' : c.estado}
                  mensaje={mensajes[c.app] ?? null}
                  alConectar={() => void conectar(c.app)}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
