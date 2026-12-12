/**
 * Configuración → Conexiones (T-034). El dueño conecta SU WhatsApp Business y SU Instagram. La liga de permiso la
 * arma api-clientes con Composio; al volver (?conexion=<app>) se confirma.
 * T-053 (Eddy 12 dic): "textura liquid glass y con los íconos reales de las apps; sin recuadro ni card; botones
 * emergentes transparentes". Cada app es su logo oficial flotando sobre vidrio translúcido; emergen con rebote.
 * Messenger y Google Calendar se enseñan como "Muy pronto" (solo vista; api-clientes aún no las conecta).
 * Estados: sin conectar · conectando (loader) · conectado ✓ · error (intentar de nuevo).
 * Móvil primero, Tab con foco visible, Esc cierra y regresa el foco, reduced motion = solo fundidos.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import './conexiones.css';
import { APPS, ErrorConexion, fuenteConexiones, type App, type Conexion, type EstadoConexion, type FuenteConexiones } from './fuente';
import { LogoApp, type AppLogo } from './logos';

const NOMBRE: Record<App, string> = { whatsapp: 'WhatsApp Business', instagram: 'Instagram' };
/** Insight corto, no párrafo. */
const PARA_QUE: Record<App, string> = { whatsapp: 'Contesta y agenda por ti', instagram: 'Responde tus mensajes' };
const ESTADO_TEXTO: Record<EstadoConexion, string> = {
  sin_conectar: 'Toca para conectar', conectando: 'Conectando…', conectado: 'Conectado', error: 'No se pudo',
};
/** Las que vienen (solo se enseñan). */
const PRONTO: { app: AppLogo; nombre: string }[] = [
  { app: 'messenger', nombre: 'Messenger' },
  { app: 'calendario', nombre: 'Google Calendar' },
];
const SALIDA_MS = 380; // = --dur-media
const SONDEO_MS = 1500;
const SONDEOS_MAX = 40;

type EstadoVista = EstadoConexion | 'pidiendo';

function Palomita() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="conexiones__palomita">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Cargador() {
  return <span className="conexiones__cargador" aria-hidden="true"><i /><i /><i /></span>;
}

function AppBoton({ c, vista, alConectar, mensaje, indice }: {
  c: Conexion; vista: EstadoVista; alConectar: () => void; mensaje: string | null; indice: number;
}) {
  const ocupado = vista === 'pidiendo' || vista === 'conectando';
  const listo = vista === 'conectado';
  const estadoTexto = vista === 'pidiendo' ? 'Abriendo permiso…' : !c.disponible ? 'Muy pronto' : ESTADO_TEXTO[vista];
  const accion = vista === 'error' ? 'Intentar de nuevo con' : 'Conectar';
  return (
    <li className="conexiones__item" style={{ '--i': indice } as CSSProperties}>
      <button
        type="button"
        className="conexiones__app"
        data-app={c.app}
        data-estado={vista}
        onClick={() => { if (!ocupado && !listo) alConectar(); }}
        disabled={!c.disponible}
        aria-disabled={ocupado || listo || undefined}
        aria-label={listo ? `${NOMBRE[c.app]}: conectado` : `${accion} ${NOMBRE[c.app]}. ${PARA_QUE[c.app]}`}
      >
        <span className="conexiones__logo"><LogoApp app={c.app} /></span>
        <span className="conexiones__nombre">{NOMBRE[c.app]}</span>
        <span className="conexiones__estado" role="status" aria-live="polite">
          {ocupado && <Cargador />}
          {listo && <Palomita />}
          <span>{mensaje ?? estadoTexto}</span>
        </span>
      </button>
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

  // Al abrir desde Configuración: ya que llegaron las apps, se traen a la vista (no se quedan bajo la barra de escribir).
  const raiz = useRef<HTMLElement>(null);
  const traida = useRef(false);
  useEffect(() => {
    if (!abiertoAlInicio || !conexiones || traida.current) return;
    traida.current = true;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => raiz.current?.scrollIntoView({ block: 'center', behavior: quieto ? 'auto' : 'smooth' }));
  }, [abiertoAlInicio, conexiones]);

  const conectadas = conexiones?.filter((c) => c.estado === 'conectado').length ?? 0;

  return (
    <section ref={raiz} className="conexiones" aria-label="Conexiones">
      <button
        ref={boton}
        type="button"
        className="conexiones__boton"
        aria-expanded={abierto && !saliendo}
        aria-controls={id}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
      >
        <span className="conexiones__titulo">Conexiones</span>
        <span className="conexiones__resumen">{conectadas} de {APPS.length} conectadas</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="conexiones__flecha"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {abierto && (
        <div id={id} className="conexiones__caja" data-saliendo={saliendo}>
          {conexiones === null && !falloCarga && (
            <div className="conexiones__cargando" role="status">
              <Cargador />
              <span>Revisando tus conexiones…</span>
            </div>
          )}
          {falloCarga && (
            <div className="conexiones__cargando" role="alert">
              <span>No pudimos revisar tus conexiones.</span>
              <button type="button" className="conexiones__reintentar" onClick={() => void cargar()}>Reintentar</button>
            </div>
          )}
          {conexiones && (
            <ul className="conexiones__lista">
              {conexiones.map((c, i) => (
                <AppBoton
                  key={c.app}
                  c={c}
                  indice={i}
                  vista={pidiendo === c.app ? 'pidiendo' : c.estado}
                  mensaje={mensajes[c.app] ?? null}
                  alConectar={() => void conectar(c.app)}
                />
              ))}
              {PRONTO.map((p, i) => (
                <li key={p.app} className="conexiones__item" style={{ '--i': conexiones.length + i } as CSSProperties}>
                  <button type="button" className="conexiones__app" data-app={p.app} data-estado="pronto" disabled aria-label={`${p.nombre}: muy pronto`}>
                    <span className="conexiones__logo"><LogoApp app={p.app} /></span>
                    <span className="conexiones__nombre">{p.nombre}</span>
                    <span className="conexiones__estado"><span>Muy pronto</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
