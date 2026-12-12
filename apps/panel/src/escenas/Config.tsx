/**
 * ESTRELLA · Configuración: opciones con ícono GRANDE de línea que se dibuja al entrar (T-045: el ícono manda,
 * el texto lo acompaña debajo). Sin cajas.
 * Fondo gris morado. Las de paga llevan candado mientras el plan sea gratis.
 * `datos`: { plan?: 'gratis' | 'pro' | 'negocio'; onElegir?: (id) => void }.
 *
 * T-054 · Mi negocio (datos + horario por día), Servicios y precios y Equipo se EDITAN aquí mismo, en línea:
 * tocar un dato lo vuelve campo, el cambio se propone y la barra "¿Lo cambio?" lo guarda con el sí (al histórico, con
 * deshacer). La voz abre el mismo editor con su propuesta (datos/almacen.ts).
 */
import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { APARECE, PASO, TIEMPO, TRAZO } from './coreografia';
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

/** Trazos de cada ícono (viewBox 48×48). Cada string es una línea que se dibuja. */
const ICONOS: Record<IdOpcion, string[]> = {
  // Local: techo, fachada, puerta y toldo.
  negocio: ['M6 20 L24 8 L42 20', 'M10 18 V40 H38 V18', 'M20 40 V28 H28 V40', 'M10 22 Q14 26 18 22 Q22 26 26 22 Q30 26 34 22 Q38 26 38 22'],
  // Servicios y precios: etiqueta de precio con su ojillo.
  servicios: ['M8 8 H24 L42 26 L26 42 L8 24 Z', 'M17 17 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0', 'M24 30 L30 24'],
  // Equipo: dos personas.
  equipo: ['M17 20 m-6 0 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0', 'M5 40 C5 31 29 31 29 40', 'M33 18 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0', 'M30 30 C38 29 44 33 44 40'],
  // Página de reservas: eslabones de una liga.
  reservas: ['M20 28 L28 20', 'M22 14 L26 10 A8 8 0 0 1 38 22 L34 26', 'M26 34 L22 38 A8 8 0 0 1 10 26 L14 22'],
  // Alma del asistente: orbe con sus ojos y su brillo.
  alma: ['M24 24 m-16 0 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0', 'M19 21 V25 M29 21 V25', 'M18 31 Q24 35 30 31', 'M38 8 V14 M35 11 H41'],
  // Conexiones: enchufe con su cable.
  conexiones: ['M16 6 V14 M32 6 V14', 'M10 14 H38 V22 A14 14 0 0 1 10 22 Z', 'M24 36 V42 Q24 46 30 46'],
  // Mi plan: estrella.
  plan: ['M24 6 L29 18 L42 19 L32 28 L35 41 L24 34 L13 41 L16 28 L6 19 L19 18 Z'],
};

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

function Icono({ id, retraso }: { id: IdOpcion; retraso: number }): ReactNode {
  return (
    <svg className="opcion__icono" viewBox="0 0 48 48" aria-hidden="true">
      {ICONOS[id].map((d, i) => <motion.path key={i} d={d} variants={TRAZO} custom={retraso + i * 0.08} />)}
    </svg>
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
