// El dictado como mini partículas: salen de lo que se dice (la transcripción) y fluyen hacia el orbe,
// o del orbe hacia la transcripción cuando el orbe contesta. Intensidad y sentido los fija la línea de tiempo del video.
// Se dibuja solo mientras el video está en pantalla.

interface Chispa { u: number; vel: number; sx: number; sy: number; amp: number; fase: number; r: number; c: number }

export interface Voz {
  poner(intensidad: number, sentido: 1 | -1): void;
}

export function montarVoz(lienzo: HTMLCanvasElement, boca: HTMLElement, orbe: HTMLElement): Voz {
  const ctx = lienzo.getContext("2d")!;
  const cs = getComputedStyle(lienzo);
  const colores = ["--verde", "--azul", "--uva"].map((v) => cs.getPropertyValue(v).trim() || "#01a66e");
  const N = 160;
  const chispas: Chispa[] = Array.from({ length: N }, () => ({
    u: Math.random(),
    vel: 0.45 + Math.random() * 0.55,
    sx: Math.random(),
    sy: Math.random(),
    amp: (Math.random() - 0.5) * 2,
    fase: Math.random() * Math.PI * 2,
    r: 0.7 + Math.random() * 1.3,
    c: Math.floor(Math.random() * 3),
  }));
  let meta = 0;
  let nivel = 0;
  let sentido: 1 | -1 = 1;
  let raf = 0;
  let visible = false;
  let tAnt = 0;

  const paso = (t: number) => {
    const dt = tAnt ? Math.min(0.05, (t - tAnt) / 1000) : 0.016;
    tAnt = t;
    nivel += (meta - nivel) * (1 - Math.pow(0.85, dt * 60));
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = lienzo.clientWidth;
    const h = lienzo.clientHeight;
    if (lienzo.width !== Math.round(w * dpr) || lienzo.height !== Math.round(h * dpr)) {
      lienzo.width = Math.round(w * dpr);
      lienzo.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (nivel > 0.01) {
      const base = lienzo.getBoundingClientRect();
      const b = boca.getBoundingClientRect();
      const o = orbe.getBoundingClientRect();
      const ox = o.left + o.width / 2 - base.left;
      const oy = o.top + o.height / 2 - base.top;
      const tt = t / 1000;
      for (const p of chispas) {
        p.u += dt * p.vel * 0.55;
        if (p.u > 1) {
          p.u -= 1;
          p.sx = Math.random();
          p.sy = Math.random();
        }
        // origen: un punto de la transcripción; destino: el centro del orbe (con un poco de dispersión)
        const ax = b.left - base.left + p.sx * b.width * 0.9;
        const ay = b.top - base.top + b.height * (0.2 + p.sy * 0.6);
        const bx = ox + p.amp * o.width * 0.12;
        const by = oy + Math.sin(p.fase) * o.height * 0.12;
        const u = sentido === 1 ? p.u : 1 - p.u;
        const e = u * u * (3 - 2 * u);
        // curva: control desplazado de lado + ondita
        const mx = (ax + bx) / 2 + p.amp * 60;
        const my = (ay + by) / 2 - 40;
        const x = (1 - e) * (1 - e) * ax + 2 * (1 - e) * e * mx + e * e * bx + Math.sin(tt * 5 + p.fase) * 4 * (1 - e);
        const y = (1 - e) * (1 - e) * ay + 2 * (1 - e) * e * my + e * e * by + Math.cos(tt * 4 + p.fase) * 4 * (1 - e);
        ctx.globalAlpha = Math.sin(Math.PI * p.u) * nivel * 0.9;
        ctx.fillStyle = colores[p.c]!;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (visible) raf = requestAnimationFrame(paso);
  };
  new IntersectionObserver(([e]) => {
    visible = e!.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) {
      tAnt = 0;
      raf = requestAnimationFrame(paso);
    }
  }).observe(lienzo);

  return {
    poner(intensidad, s) {
      meta = intensidad;
      sentido = s;
    },
  };
}
