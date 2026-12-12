// Lluvia de partículas v5 (Eddy: "que la pantalla nunca se quede vacía").
// Un campo minimalista de puntitos con los colores del logo que BAJAN cuando la persona baja (ligado al scroll,
// cada uno a su velocidad = profundidad). Lienzo fijo detrás de todo, pocas partículas, nitidez tope, bucle único (gsap.ticker),
// y solo redibuja cuando el scroll se mueve (en reposo, un vaivén muy lento a pocos cuadros por segundo).
// Con reduced motion no existe (solo se monta con html.mov).
import gsap from "gsap";

interface Gota { x: number; y: number; k: number; r: number; c: string; f: number; aro: boolean; a: number }

export function montarLluvia(lienzo: HTMLCanvasElement) {
  const ctx = lienzo.getContext("2d");
  if (!ctx) return;
  const cs = getComputedStyle(document.documentElement);
  const paleta = ["--verde", "--azul", "--uva", "--rosa", "--miel"].map((v) => cs.getPropertyValue(v).trim());
  const dprMax = parseFloat(cs.getPropertyValue("--dpr-max")) || 1.5;
  let W = 0, H = 0, dpr = 1;
  let gotas: Gota[] = [];
  let ultimoY = -1;
  let cuadro = 0;
  const crear = () => {
    const n = innerWidth < 700 ? 16 : 30;
    gotas = Array.from({ length: n }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      k: 0.12 + Math.random() * 0.45, // velocidad relativa al scroll (profundidad)
      r: 2 + Math.random() * 3.2,
      c: paleta[i % paleta.length]!,
      f: Math.random() * Math.PI * 2,
      aro: Math.random() < 0.28,
      a: 0.28 + Math.random() * 0.32,
    }));
  };
  const medir = () => {
    dpr = Math.min(dprMax, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    lienzo.width = Math.round(W * dpr);
    lienzo.height = Math.round(H * dpr);
    ultimoY = -1;
  };
  crear();
  medir();
  addEventListener("resize", medir, { passive: true });
  const dibujar = () => {
    const sy = scrollY;
    cuadro++;
    const seMovio = Math.abs(sy - ultimoY) > 0.3;
    if (!seMovio && cuadro % 4) return; // en reposo: ~15 cuadros/s para el vaivén
    ultimoY = sy;
    const t = performance.now() / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const alto = H + 40;
    for (const g of gotas) {
      // bajan al bajar: la posición en pantalla avanza con el scroll y se envuelve
      let y = (g.y * alto + sy * g.k + t * 6 * g.k) % alto;
      if (y < 0) y += alto;
      y -= 20;
      const x = g.x * W + Math.sin(t * 0.35 + g.f) * 10;
      ctx.globalAlpha = g.a;
      ctx.beginPath();
      ctx.arc(x, y, g.r, 0, Math.PI * 2);
      if (g.aro) {
        ctx.strokeStyle = g.c;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = g.c;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };
  gsap.ticker.add(dibujar);
  document.addEventListener("visibilitychange", () => (document.hidden ? gsap.ticker.remove(dibujar) : gsap.ticker.add(dibujar)));
}
