/**
 * El orbe: una esfera de partículas con ojos (referencia de Eddy). Las partículas se mueven con la voz.
 * Colores desde los tokens (--orbe-1…3); nada suelto. Con reduced motion: se dibuja quieto.
 * T-031 · Vivo: respira (crece y se encoge despacio), los ojos siguen al cursor y, cuando el cursor
 * se le acerca, brilla más y abre los ojos.
 * T-039 · Mientras el dueño habla (o la voz contesta) las partículas siguen el VOLUMEN REAL, bajito: un temblor
 * suave y proporcional al nivel (sube rápido, baja despacio). Con reduced motion no se mueve nada: solo sube un
 * poco el brillo con el nivel.
 */
import { useEffect, useRef } from 'react';
import type { EstadoAsistente } from '../asistente/useAsistente';
import { useSinMovimiento } from '../graficas/movimiento';

interface Props { estado: EstadoAsistente; volumen: () => number; chico?: boolean }

const N = 900;

function esfera(n: number) {
  const pts: { x: number; y: number; z: number; s: number }[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = ga * i;
    pts.push({ x: Math.cos(t) * r, y, z: Math.sin(t) * r, s: Math.random() });
  }
  return pts;
}

function colores(el: Element): [string, string, string] {
  const cs = getComputedStyle(el);
  return [cs.getPropertyValue('--orbe-1').trim(), cs.getPropertyValue('--orbe-2').trim(), cs.getPropertyValue('--orbe-3').trim()];
}

export function OrbeParticulas({ estado, volumen, chico }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const ojos = useRef<SVGSVGElement>(null);
  const quieto = useSinMovimiento();
  const estadoRef = useRef(estado);
  estadoRef.current = estado;

  useEffect(() => {
    const c = lienzo.current!;
    const ctx = c.getContext('2d')!;
    const pts = esfera(chico ? 220 : N);
    let raf = 0;
    let ang = 0;
    let energia = 0;
    let nivel = 0; // volumen suavizado (0..1)
    let t0 = performance.now();
    let [c1, c2, c3] = colores(c);
    const tema = new MutationObserver(() => { [c1, c2, c3] = colores(c); });
    // A dónde mira: el cursor (en coordenadas de la pantalla). null = no se ha movido.
    let cursor: { x: number; y: number } | null = null;
    let mirX = 0, mirY = 0, abre = 0, apertura = 0;
    const mover = (ev: PointerEvent) => { cursor = { x: ev.clientX, y: ev.clientY }; };
    addEventListener('pointermove', mover, { passive: true });
    const boton = c.closest('button');
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

    const dibujar = (t: number) => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const w = c.clientWidth;
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(w * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, w);
      const e = estadoRef.current;
      const conVoz = e === 'hablando' || e === 'escuchando';
      // Nivel real del micrófono/voz, suavizado: sube rápido (ataque) y baja despacio (para que no tiemble feo).
      const crudo = conVoz ? Math.min(1, volumen() * 1.8) : 0;
      nivel += (crudo - nivel) * (crudo > nivel ? 0.35 : 0.08);
      const vol = nivel;
      const meta = conVoz ? 0.12 + vol * 0.5 : e === 'pensando' ? 0.45 : 0.08;
      energia += (meta - energia) * 0.12;
      // Apertura: el cursor encima la abre un poco; la voz (nivel del micrófono) la abre según qué tan fuerte se oye.
      const cerca = !!boton?.matches(':hover');
      const metaAbre = Math.max(cerca ? 0.35 : 0, vol * 0.6);
      apertura += (metaAbre - apertura) * 0.14;
      const dt = (t - t0) / 1000;
      t0 = t;
      ang += dt * (e === 'pensando' ? 1.6 : 0.35 + energia * 0.8);
      const respira = 1 + 0.025 * Math.sin((t / 1000) * ((Math.PI * 2) / 4.2)); // --dur-respira
      const R = w * 0.5 * respira * 1.6; // la esfera llena su lugar (silueta ≈ 0.42 del lienzo)
      const cx = w / 2;
      const cy = w / 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const inc = 0.35;
      const ci = Math.cos(inc);
      const si = Math.sin(inc);
      const tt = t / 1000;
      // El cursor dentro del lienzo empuja a las partículas cercanas (reaccionan a él).
      let ux = -1e4, uy = -1e4;
      if (cursor && cerca) { const rr = c.getBoundingClientRect(); ux = cursor.x - rr.left; uy = cursor.y - rr.top; }
      const alcance = w * 0.22;
      for (const p of pts) {
        // rotación en Y y una inclinación fija en X
        const x = p.x * ca - p.z * sa;
        let z = p.x * sa + p.z * ca;
        const y = p.y * ci - z * si;
        z = p.y * si + z * ci;
        // Ola bajita: con voz, amplitud proporcional al nivel (máx. ≈ 6 % del radio).
        const ola = 1 + (energia * 0.06 + vol * 0.05) * Math.sin(tt * (4 + vol * 4) + p.s * 12 + p.y * 4);
        // Al abrirse, cada partícula se separa del centro a su propio ritmo (no todas igual): se ve "esponjarse".
        const abreK = 1 + apertura * (0.02 + p.s * 0.06);
        const k = (R * ola * abreK) / (1.9 - z * 0.6);
        let px = cx + x * k;
        let py = cy + y * k;
        const dx = px - ux, dy = py - uy;
        const d2 = dx * dx + dy * dy;
        if (d2 < alcance * alcance) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / alcance) * w * 0.06;
          px += (dx / d) * f;
          py += (dy / d) * f;
        }
        const prof = (z + 1) / 2; // 0 atrás, 1 adelante
        ctx.globalAlpha = 0.18 + prof * 0.82;
        ctx.fillStyle = p.y < -0.25 ? c1 : p.y < 0.35 ? c2 : c3;
        const r = (chico ? 0.5 : 0.9) + prof * (chico ? 0.9 : 1.7) + energia * 0.6 + vol * 0.5 + abre * 0.5;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Los ojos siguen al cursor (o pasean solos si no hay cursor); con el cursor cerca, se abren más.
      if (ojos.current) {
        let mx = Math.sin(tt * 0.7) * 3;
        let my = Math.cos(tt * 0.5) * 2;
        if (e === 'pensando') { mx = 6; my = -7; }
        else if (cursor) {
          const r = c.getBoundingClientRect();
          const dx = cursor.x - (r.left + r.width / 2);
          const dy = cursor.y - (r.top + r.height / 2);
          const d = Math.hypot(dx, dy) || 1;
          const alcance = Math.min(1, d / (r.width * 1.5));
          const tope = w * 0.07;
          mx = (dx / d) * tope * alcance;
          my = (dy / d) * tope * alcance;
        }
        mirX += (mx - mirX) * 0.12;
        mirY += (my - mirY) * 0.12;
        abre += ((cerca ? 1 : 0) - abre) * 0.1;
        ojos.current.style.transform = `translate(${mirX.toFixed(2)}px,${mirY.toFixed(2)}px) scale(${(1 + energia * 0.12 + abre * 0.08).toFixed(3)}, ${(1 + energia * 0.12 + abre * 0.28).toFixed(3)})`;
      }
      if (!quieto) raf = requestAnimationFrame(dibujar);
    };
    raf = requestAnimationFrame(dibujar);
    return () => { cancelAnimationFrame(raf); tema.disconnect(); removeEventListener('pointermove', mover); };
  }, [chico, quieto, volumen]);

  // Reduced motion: el orbe se queda quieto; con voz solo cambia un poco el brillo según el nivel.
  useEffect(() => {
    const c = lienzo.current;
    if (!c || !quieto) return;
    if (estado !== 'escuchando' && estado !== 'hablando') { c.style.filter = ''; return; }
    let raf = 0;
    let nivel = 0;
    const brillar = () => {
      const crudo = Math.min(1, volumen() * 1.8);
      nivel += (crudo - nivel) * (crudo > nivel ? 0.3 : 0.06);
      c.style.filter = `brightness(${(1 + nivel * 0.3).toFixed(3)})`;
      raf = requestAnimationFrame(brillar);
    };
    raf = requestAnimationFrame(brillar);
    return () => { cancelAnimationFrame(raf); c.style.filter = ''; };
  }, [quieto, estado, volumen]);

  return (
    <span className={`particulas${chico ? ' particulas--chico' : ''}`} data-estado={estado} aria-hidden="true">
      <canvas ref={lienzo} className="particulas__lienzo" />
      <svg ref={ojos} className="particulas__ojos" viewBox="0 0 100 100">
        <g className="particulas__parpado">
          <ellipse cx="36" cy="54" rx="6.5" ry="8.5" transform="rotate(-12 36 54)" />
          <ellipse cx="62" cy="46" rx="9" ry="10.5" transform="rotate(-8 62 46)" />
        </g>
      </svg>
    </span>
  );
}
