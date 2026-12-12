/**
 * T-038 · Fondo: solo partículas MUY diminutas en 3 capas (lejos, medio, cerca). Siguen al cursor con
 * parallax (la capa cercana se mueve más) y flotan despacio solas. El color sale de la sección (--sec).
 * Ligero: pocas partículas en el celular, se pausa si la pestaña no se ve. Reducir movimiento: quietas.
 */
import { useEffect, useRef } from 'react';
import { useSinMovimiento } from '../graficas/movimiento';
import type { IdSeccion } from './secciones';

interface Punto { x: number; y: number; capa: number; r: number; fase: number }

/** Profundidad de cada capa: cuánto se mueve con el cursor (px) y qué tan visible es. */
const CAPAS = [
  { parallax: 8, alfa: 0.28, tam: 0.6 },
  { parallax: 22, alfa: 0.45, tam: 0.9 },
  { parallax: 44, alfa: 0.7, tam: 1.25 },
] as const;

export function Fondo({ seccion }: { seccion: IdSeccion }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const quieto = useSinMovimiento();

  useEffect(() => {
    const c = lienzo.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const movil = matchMedia('(max-width: 767px)').matches;
    const n = movil ? 70 : 170;
    const pts: Punto[] = Array.from({ length: n }, (_, i) => ({
      x: Math.random(), y: Math.random(), capa: i % 3, r: 0.5 + Math.random() * 0.6, fase: Math.random() * Math.PI * 2,
    }));
    let color = getComputedStyle(c).getPropertyValue('--sec').trim() || getComputedStyle(c).color;
    let mx = 0, my = 0, x = 0, y = 0, raf = 0;
    let w = 0, h = 0;
    const medir = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      w = innerWidth; h = innerHeight;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    medir();
    const mover = (e: PointerEvent) => { mx = (e.clientX / w) * 2 - 1; my = (e.clientY / h) * 2 - 1; };
    const leerColor = () => {
      const nuevo = getComputedStyle(c).getPropertyValue('--sec').trim() || color;
      if (nuevo !== color) { color = nuevo; if (quieto) requestAnimationFrame(dibujar); }
    };
    const obs = new MutationObserver(leerColor);
    obs.observe(c, { attributes: true, attributeFilter: ['data-seccion'] });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

    const dibujar = (t: number) => {
      x += (mx - x) * 0.05;
      y += (my - y) * 0.05;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      const s = t / 1000;
      for (const p of pts) {
        const k = CAPAS[p.capa]!;
        const px = ((p.x * w + Math.sin(s * 0.13 + p.fase) * 14 - x * k.parallax) % w + w) % w;
        const py = ((p.y * h + Math.cos(s * 0.11 + p.fase) * 10 - s * (2 + p.capa * 2) - y * k.parallax) % h + h) % h;
        ctx.globalAlpha = k.alfa * (0.75 + 0.25 * Math.sin(s * 0.8 + p.fase));
        ctx.beginPath();
        ctx.arc(px, py, p.r * k.tam, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!quieto && !document.hidden) raf = requestAnimationFrame(dibujar);
    };
    const visible = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(dibujar); };
    addEventListener('resize', medir);
    if (!quieto) addEventListener('pointermove', mover, { passive: true });
    document.addEventListener('visibilitychange', visible);
    raf = requestAnimationFrame(dibujar);
    // La sección cambia el color con un pequeño retraso para que la transición de --sec ya haya ocurrido.
    const t = setInterval(leerColor, 400);
    return () => {
      cancelAnimationFrame(raf); clearInterval(t); obs.disconnect();
      removeEventListener('resize', medir); removeEventListener('pointermove', mover);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [quieto]);

  return (
    <div className="fondo" data-seccion={seccion} aria-hidden="true">
      <canvas ref={lienzo} className="fondo__polvo" data-seccion={seccion} />
    </div>
  );
}
