/**
 * T-031 · Chispas: al iniciar una tarea, el orbe suelta una chispa que vuela en arco hasta el elemento destino.
 * Dos tareas = dos chispas a la vez. Con "reducir movimiento" no vuelan (el destino solo late).
 */
import { useEffect, useRef } from 'react';
import { useSinMovimiento } from '../graficas/movimiento';
import { alSoltarChispa } from './tareas';

export function Chispas() {
  const capa = useRef<HTMLDivElement>(null);
  const quieto = useSinMovimiento();

  useEffect(() => alSoltarChispa(({ destino, seccion }) => {
    const raiz = capa.current;
    if (!raiz || quieto) return;
    const rect = typeof destino === 'string' ? document.getElementById(destino)?.getBoundingClientRect() : destino;
    const orbe = document.querySelector('.orbe__cuerpo')?.getBoundingClientRect();
    if (!rect || !orbe) return;
    const x0 = orbe.left + orbe.width / 2, y0 = orbe.top + orbe.height / 2;
    const x1 = rect.left + rect.width / 2, y1 = rect.top + rect.height / 2;
    // Punto alto del arco: a la mitad y por encima de los dos.
    const xm = (x0 + x1) / 2, ym = Math.min(y0, y1) - Math.max(60, Math.abs(x1 - x0) * 0.25);
    const ch = document.createElement('span');
    ch.className = 'chispa';
    if (seccion) ch.dataset.seccion = seccion;
    raiz.appendChild(ch);
    const a = ch.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.4)`, opacity: 0 },
        { transform: `translate(${xm}px, ${ym}px) scale(1.2)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.8)`, opacity: 1, offset: 0.9 },
        { transform: `translate(${x1}px, ${y1}px) scale(2.6)`, opacity: 0 },
      ],
      { duration: 760, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
    );
    a.onfinish = () => ch.remove();
    a.oncancel = () => ch.remove();
  }), [quieto]);

  return <div ref={capa} className="chispas" aria-hidden="true" />;
}
