/**
 * T-038 · Loader de inicio (~2 s): la é-reloj del logo gira sus manecillas, las partículas llegan de todos lados
 * y arman el orbe justo donde vive en el panel, el orbe abre los ojos y el panel aparece debajo (fundido).
 * Con "reducir movimiento" se salta: solo un fundido corto. Tocar o una tecla lo salta.
 */
import { useEffect, useRef, useState } from 'react';
import { useSinMovimiento } from '../graficas/movimiento';
import { Logo } from './Logo';
import { fuentesListas } from './useCarga';

const DURACION_MS = 2100;
const LLEGAN_MS = 1250;
const OJOS_MS = 1450;
const N = 520;

function colores(el: Element): string[] {
  const cs = getComputedStyle(el);
  return ['--orbe-1', '--orbe-2', '--orbe-3'].map((v) => cs.getPropertyValue(v).trim());
}

export function Loader({ alTerminar }: { alTerminar: () => void }) {
  const quieto = useSinMovimiento();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const ojos = useRef<SVGSVGElement>(null);
  const [saliendo, setSaliendo] = useState(false);
  const fin = useRef(alTerminar);
  fin.current = alTerminar;

  useEffect(() => {
    // Reducir movimiento: no hay loader animado (CSS lo oculta); el panel aparece con un fundido.
    // T-042: además del tiempo del loader, se esperan las letras (tope 1.5 s) para que no cambien de golpe al salir.
    let vivo = true;
    const letras = fuentesListas(1500);
    if (quieto) { void letras.then(() => { if (vivo) fin.current(); }); return () => { vivo = false; }; }
    const salir = () => setSaliendo(true);
    const t = setTimeout(() => { void letras.then(() => { if (vivo) salir(); }); }, DURACION_MS);
    addEventListener('keydown', salir, { once: true });
    return () => { vivo = false; clearTimeout(t); removeEventListener('keydown', salir); };
  }, [quieto]);

  // Por si el navegador no avisa el fin del fundido (pestaña en segundo plano).
  useEffect(() => {
    if (!saliendo) return;
    const t = setTimeout(() => fin.current(), 1000);
    return () => clearTimeout(t);
  }, [saliendo]);

  useEffect(() => {
    if (quieto) return;
    const c = lienzo.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = innerWidth, h = innerHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // A dónde llegan: el orbe grande del reposo (si está en pantalla) o el centro.
    const destino = document.querySelector('.orbe--grande .orbe__bola')?.getBoundingClientRect();
    const cx = destino ? destino.left + destino.width / 2 : w / 2;
    const cy = destino ? destino.top + destino.height / 2 : h / 2;
    const ancho = destino ? destino.width : Math.min(w, h) * 0.4;
    const R = ancho * 0.5 * 1.6; // mismo radio que OrbeParticulas
    if (ojos.current) {
      const lado = ancho * 0.48; // mismos ojos que .particulas__ojos (inset 26 %)
      Object.assign(ojos.current.style, { left: `${cx - lado / 2}px`, top: `${cy - lado / 2}px`, width: `${lado}px`, height: `${lado}px` });
    }
    const cols = colores(c);
    const ga = Math.PI * (3 - Math.sqrt(5));
    const pts = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = Math.random() * Math.PI * 2;
      const lejos = Math.hypot(w, h) * (0.55 + Math.random() * 0.3);
      return { x: Math.cos(ga * i) * r, y, z: Math.sin(ga * i) * r, sx: cx + Math.cos(a) * lejos, sy: cy + Math.sin(a) * lejos, retraso: Math.random() * 0.35 };
    });
    const t0 = performance.now();
    let raf = 0;
    const paso = (t: number) => {
      const s = (t - t0) / 1000;
      const ang = s * 0.6;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        const k0 = Math.min(1, Math.max(0, (s * 1000 / LLEGAN_MS - p.retraso) / (1 - p.retraso * 0.6)));
        const k = 1 - Math.pow(1 - k0, 3);
        const x = p.x * Math.cos(ang) - p.z * Math.sin(ang);
        const z0 = p.x * Math.sin(ang) + p.z * Math.cos(ang);
        const y = p.y * 0.939 - z0 * 0.343; // inclinación de 0.35 rad, como el orbe
        const z = p.y * 0.343 + z0 * 0.939;
        const kk = R / (1.9 - z * 0.6);
        const tx = cx + x * kk, ty = cy + y * kk;
        const prof = (z + 1) / 2;
        ctx.globalAlpha = (0.18 + prof * 0.82) * Math.min(1, k0 * 3);
        ctx.fillStyle = cols[p.y < -0.25 ? 0 : p.y < 0.35 ? 1 : 2]!;
        ctx.beginPath();
        ctx.arc(p.sx + (tx - p.sx) * k, p.sy + (ty - p.sy) * k, 0.9 + prof * 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (ojos.current) ojos.current.style.setProperty('--abre', String(Math.min(1, Math.max(0, (t - t0 - OJOS_MS) / 260))));
      if (t - t0 < DURACION_MS + 600) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [quieto]);

  return (
    <div
      className={`loader${saliendo ? ' loader--sale' : ''}`}
      role="status"
      aria-label="Cargando tu panel"
      onPointerDown={() => setSaliendo(true)}
      onAnimationEnd={(e) => { if (saliendo && e.target === e.currentTarget) fin.current(); }}
    >
      <Logo gira className="loader__logo" />
      <canvas ref={lienzo} className="loader__lienzo" aria-hidden="true" />
      <svg ref={ojos} className="loader__ojos" viewBox="0 0 100 100" aria-hidden="true">
        <ellipse cx="36" cy="54" rx="6.5" ry="8.5" transform="rotate(-12 36 54)" />
        <ellipse cx="62" cy="46" rx="9" ry="10.5" transform="rotate(-8 62 46)" />
      </svg>
    </div>
  );
}
