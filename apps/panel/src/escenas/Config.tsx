/**
 * ESTRELLA · Configuración: opciones con ícono GRANDE de vidrio del manual de marca (T-045: el ícono manda,
 * el texto lo acompaña debajo; 14 dic: vidrio en vez de línea). Sin cajas.
 * Fondo gris morado. Las de paga llevan candado mientras el plan sea gratis.
 * `datos`: { plan?: 'gratis' | 'pro' | 'negocio'; onElegir?: (id) => void }.
 *
 * T-054 · Mi negocio (datos + horario por día), Servicios y precios y Equipo se EDITAN aquí mismo, en línea:
 * tocar un dato lo vuelve campo, el cambio se propone y la barra "¿Lo cambio?" lo guarda con el sí (al histórico, con
 * deshacer). La voz abre el mismo editor con su propuesta (datos/almacen.ts).
 */
import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { APARECE, PASO, TIEMPO } from './coreografia';
import { IconoVidrio } from '../app/IconoVidrio';
import { Escena } from './piezas';
import { TextoArmado } from './textoArmado';
import { abrirPanel, estadoAlmacen, useAlmacen, type PanelConfig } from '../datos/almacen';
import { Confirmar, ENTRA_SALE } from './config/piezasConfig';
import { EditorEquipo, EditorNegocio, EditorServicios } from './config/Editores';
import './config/config.css';

export type IdOpcion = 'negocio' | 'servicios' | 'equipo' | 'reservas' | 'alma' | 'conexiones' | 'plan';
export interface DatosConfig { plan?: 'gratis' | 'pro' | 'negocio'; onElegir?: (id: IdOpcion) => void }

export const SENALAR = 'escena-config-opciones';

const NOMBRE_PLAN = { gratis: 'Gratis', pro: 'Pro', negocio: 'Negocio' } as const;

/** T-045 · Frase de entrada: qué estás viendo y en qué plan estás. */
export function frase(datos?: unknown): string {
  const plan = (datos && typeof datos === 'object' ? (datos as DatosConfig).plan : undefined) ?? 'gratis';
  return `Estás en el plan ${NOMBRE_PLAN[plan]}. Toca lo que quieras ajustar.`;
}

const OPCIONES: { id: IdOpcion; texto: string; pro?: boolean }[] = [
  { id: 'negocio', texto: 'Mi negocio' },
  { id: 'servicios', texto: 'Servicios y precios' },
  { id: 'equipo', texto: 'Equipo' },
  { id: 'reservas', texto: 'Página de reservas' },
  { id: 'alma', texto: 'Alma del asistente', pro: true },
  { id: 'conexiones', texto: 'Conexiones', pro: true },
  { id: 'plan', texto: 'Mi plan' },
];

/** T-054 · Las que se editan aquí mismo (las demás siguen abriendo lo suyo: página de citas, paywall, conexiones). */
const EDITABLES: Record<PanelConfig, { texto: string; frase: string; editor: () => ReactNode }> = {
  negocio: { texto: 'Mi negocio', frase: 'Toca un dato o una hora para cambiarla.', editor: () => <EditorNegocio /> },
  servicios: { texto: 'Servicios y precios', frase: 'Toca un precio o una duración para cambiarlo.', editor: () => <EditorServicios /> },
  equipo: { texto: 'Equipo', frase: 'Toca una hora para cambiar su turno.', editor: () => <EditorEquipo /> },
};
const esEditable = (id: IdOpcion): id is PanelConfig => id in EDITABLES;

/** 14 dic · Ícono de vidrio del manual de marca: entra con un pop (en vez del trazo de línea que se dibujaba). */
function Icono({ id, retraso }: { id: IdOpcion; retraso: number }): ReactNode {
  return (
    <motion.span className="opcion__icono" variants={APARECE} custom={retraso} aria-hidden="true">
      <IconoVidrio nombre={id} />
    </motion.span>
  );
}

function Candado() {
  return (
    <svg className="opcion__candado" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11 V8 a4 4 0 0 1 8 0 V11" />
    </svg>
  );
}

/** Un panel que se abrió hace rato (y no espera un sí) no se queda abierto al volver a Configuración. */
const VIGENCIA_PANEL_MS = 5000;

export function EscenaConfig({ datos }: { datos?: unknown }) {
  const d = (datos && typeof datos === 'object' ? datos : {}) as DatosConfig;
  const gratis = !d.plan || d.plan === 'gratis';
  const { panel } = useAlmacen();

  useEffect(() => {
    const e = estadoAlmacen();
    if (e.panel && !e.propuesta && Date.now() - e.panelDesde > VIGENCIA_PANEL_MS) abrirPanel(null);
  }, []);

  const editable = panel ? EDITABLES[panel] : null;
  return (
    <Escena id="config.inicio" tono="config" clase="config" frase={editable ? editable.frase : frase(d)}>
      <AnimatePresence mode="wait">
        {editable ? (
          <motion.div key={panel} className="config-editor" id={SENALAR} {...ENTRA_SALE}>
            <div className="config-editor__arriba">
              <button type="button" className="config-editor__volver" onClick={() => abrirPanel(null)} aria-label="Volver a las opciones">←</button>
              <span className="config-editor__titulo">{editable.texto}</span>
            </div>
            {editable.editor()}
            <Confirmar cual={(p) => p.cambio.tipo !== 'venta'} />
          </motion.div>
        ) : (
          <motion.ul key="opciones" className="opciones" id={SENALAR} {...ENTRA_SALE}>
            {OPCIONES.map((o, i) => {
              const t = TIEMPO.grafico + i * PASO.icono * 1.5;
              const cerrado = o.pro && gratis;
              return (
                <motion.li key={o.id} variants={APARECE} custom={t}>
                  <button type="button" className="opcion" data-opcion={o.id}
                    onClick={() => (esEditable(o.id) ? abrirPanel(o.id) : d.onElegir?.(o.id))}
                    aria-label={cerrado ? `${o.texto} (de paga)` : o.texto}>
                    <Icono id={o.id} retraso={t + 0.1} />
                    <span className="opcion__texto">
                      <TextoArmado texto={o.texto} retraso={t + 0.3} acento={false} />
                      {cerrado && <Candado />}
                    </span>
                  </button>
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </Escena>
  );
}
