/**
 * T-031 · Carril de tareas (abajo): una línea por tarea en curso con su ícono y su anillo de progreso.
 * Termina con ✓; si falla, la línea se pone roja con lo que pasó y se puede cerrar. Las demás siguen.
 */
import type { CSSProperties } from 'react';
import { Icono } from '../app/Icono';
import { quitarTarea, useTareas, type Tarea } from './tareas';

function Anillo({ t }: { t: Tarea }) {
  const p = t.progreso;
  return (
    <span className={`carril__anillo${p === null && t.estado === 'trabajando' ? ' carril__anillo--gira' : ''}`} style={{ '--p': p ?? 0.28 } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <circle className="carril__anillo__base" cx="18" cy="18" r="15.5" pathLength={1} />
        <circle className="carril__anillo__avance" cx="18" cy="18" r="15.5" pathLength={1} />
      </svg>
      {t.estado === 'lista' && <Icono nombre="palomita" className="carril__anillo__marca" />}
      {t.estado === 'error' && <Icono nombre="cerrar" className="carril__anillo__marca" />}
    </span>
  );
}

export function CarrilTareas() {
  const lista = useTareas();
  return (
    <div className="carril" aria-live="polite" aria-label="Tareas en curso" role="region">
      {lista.length > 0 && (
        <ul className="carril__lista">
          {lista.map((t) => (
            <li key={t.id} className="carril__tarea" data-estado={t.estado} data-seccion={t.seccion}>
              <span className="carril__icono"><Icono nombre={t.seccion ?? 'hoy'} /></span>
              <span className="carril__texto">
                {t.texto}
                {t.estado === 'error' && <span className="carril__error"> · {t.error}</span>}
                <span className="visually-hidden">
                  {t.estado === 'lista' ? ', listo' : t.estado === 'error' ? ', falló' : t.progreso !== null ? `, ${Math.round(t.progreso * 100)} por ciento` : ', trabajando'}
                </span>
              </span>
              <Anillo t={t} />
              {t.estado === 'error' && (
                <button type="button" className="carril__cerrar" aria-label={`Cerrar: ${t.texto}`} onClick={() => quitarTarea(t.id)}>
                  <Icono nombre="cerrar" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
