/**
 * T-031 · Fondo con profundidad: 3 capas que se mueven a distinto ritmo.
 * Lejos (luces de color) · medio (reja de puntos) · cerca (anillos). Siguen al cursor con suavidad
 * y, en reposo, flotan solas. Cada sección pinta las luces con su color.
 * Con "reducir movimiento": quietas.
 */
import { useEffect, useRef } from 'react';
import { useSinMovimiento } from '../graficas/movimiento';
import type { IdSeccion } from './secciones';

export function Fondo({ seccion }: { seccion: IdSeccion }) {
  const raiz = useRef<HTMLDivElement>(null);
  const quieto = useSinMovimiento();

  useEffect(() => {
    const el = raiz.current;
    if (!el || quieto) return;
    let mx = 0, my = 0, x = 0, y = 0, raf = 0;
    const mover = (e: PointerEvent) => {
      mx = (e.clientX / innerWidth) * 2 - 1;
      my = (e.clientY / innerHeight) * 2 - 1;
    };
    const paso = () => {
      x += (mx - x) * 0.06;
      y += (my - y) * 0.06;
      el.style.setProperty('--mx', x.toFixed(4));
      el.style.setProperty('--my', y.toFixed(4));
      raf = requestAnimationFrame(paso);
    };
    addEventListener('pointermove', mover, { passive: true });
    raf = requestAnimationFrame(paso);
    return () => { removeEventListener('pointermove', mover); cancelAnimationFrame(raf); };
  }, [quieto]);

  return (
    <div ref={raiz} className="fondo" data-seccion={seccion} aria-hidden="true">
      <div className="fondo__capa fondo__capa--lejos"><div className="fondo__luces" /></div>
      <div className="fondo__capa fondo__capa--medio"><div className="fondo__reja" /></div>
      <div className="fondo__capa fondo__capa--cerca"><div className="fondo__anillos" /></div>
    </div>
  );
}
