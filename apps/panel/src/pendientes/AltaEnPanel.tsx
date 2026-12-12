/**
 * T-046 · El alta dentro del panel.
 *   - Primera vez (R1): al terminar el loader se abre el modo onboarding y pregunta ¿hablando o escribiendo?
 *   - Después (R7–R9): una partecita discreta "Te faltan N cosas"; al tocarla, toda la pantalla cambia al modo
 *     onboarding y pregunta SOLO lo pendiente. Sin pendientes, desaparece.
 * Estado por demo en este navegador (localStorage con try/catch). `?alta=no` no lo ofrece (capturas y video, R18).
 */
import { lazy, Suspense, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Vocabulario } from '@deskathon/shared';
import { DEMO } from '../app/demo';
import { palabras } from '../palabras';
import { almacenDelNavegador, cuantos, textoPendientes, TiendaPendientes } from './estado';
import { preguntasAlta } from './preguntas';
import './pendientes.css';

const ModoAlta = lazy(() => import('./ModoAlta'));

const CLAVE = `yakedo.alta-panel.v1.${DEMO ?? 'panel'}`;
const sinOferta = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('alta') === 'no';

interface Props {
  vocabulario?: Partial<Vocabulario> | null;
  /** false mientras el loader está en pantalla: la oferta espera a que termine. */
  listo: boolean;
}

export function AltaEnPanel({ vocabulario, listo }: Props) {
  const tienda = useMemo(() => new TiendaPendientes(CLAVE, almacenDelNavegador()), []);
  const estado = useSyncExternalStore(tienda.oir, tienda.leer);
  const v = palabras(vocabulario);
  const preguntas = useMemo(() => preguntasAlta(v), [v.cliente, v.clientes, v.persona, v.personas, v.servicio, v.servicios]); // eslint-disable-line react-hooks/exhaustive-deps
  const [abierto, setAbierto] = useState<null | 'primera' | 'pendientes'>(null);
  const n = cuantos(estado, preguntas);

  // Primera vez: se ofrece solo una vez, cuando el loader ya se fue.
  useEffect(() => {
    if (!listo || estado.visto || abierto || sinOferta()) return;
    const t = setTimeout(() => setAbierto('primera'), 400);
    return () => clearTimeout(t);
  }, [listo, estado.visto, abierto]);

  const hecho = preguntas.length - n.total;

  return (
    <>
      {estado.visto && n.total > 0 && !abierto && (
        <button
          type="button"
          className="pendientes"
          onClick={() => setAbierto('pendientes')}
          aria-label={`${textoPendientes(n.total)} para terminar tu negocio: ${n.preguntas} preguntas y ${n.archivos} archivos. Terminar ahora.`}
        >
          <span className="pendientes__texto">{textoPendientes(n.total)}</span>
          <span className="pendientes__linea" aria-hidden="true"><span style={{ transform: `scaleX(${hecho / preguntas.length})` }} /></span>
          <svg className="pendientes__flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </button>
      )}
      {abierto && (
        <Suspense fallback={null}>
          <ModoAlta
            tienda={tienda}
            preguntas={preguntas}
            vocabulario={v}
            primeraVez={abierto === 'primera'}
            onCerrar={() => { tienda.cambiar((e) => (e.visto ? e : { ...e, visto: true })); setAbierto(null); }}
          />
        </Suspense>
      )}
    </>
  );
}
