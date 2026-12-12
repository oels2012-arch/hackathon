// Chispas v5 (Eddy): partículas que rodean al ícono de cada palabra grande (Hablas. / Apartan. / ¡Ya quedó!).
// Llegan de lejos y se arman en órbita mientras la palabra entra; giran más rápido con la velocidad del scroll;
// al salir la palabra, explotan hacia afuera y se apagan. Color: el de la palabra (con pizcas de la paleta).
// Lienzo del tamaño de la sección fija; corre en el bucle único solo mientras la sección está activa.
import gsap from "gsap";

interface Chispa { a: number; rb: number; w: number; r: number; d: number; mezcla: number }

export function montarChispas(lienzo: HTMLCanvasElement, colores: string[], icos: HTMLElement[]) {
  const ctx = lienzo.getContext("2d");
  const cs = getComputedStyle(document.documentElement);
  const color = colores.map((c) => cs.getPropertyValue(`--${c}`).trim());
  const paleta = ["--verde", "--azul", "--uva", "--rosa", "--miel"].map((v) => cs.getPropertyValue(v).trim());
  const dprMax = parseFloat(cs.getPropertyValue("--dpr-max")) || 1.5;
  const n = innerWidth < 700 ? 38 : 72;
  const chispas: Chispa[] = Array.from({ length: n }, () => ({
    a: Math.random() * Math.PI * 2,
    rb: 0.7 + Math.random() * 0.95,
    w: (0.25 + Math.random() * 0.7) * (Math.random() < 0.5 ? -1 : 1),
    r: 1.6 + Math.random() * 3.4,
    d: Math.random(),
    mezcla: Math.random(),
  }));
  let W = 0, H = 0, dpr = 1;
  let centros: { x: number; y: number; R: number }[] = [];
  const medir = () => {
    dpr = Math.min(dprMax, devicePixelRatio || 1);
    W = lienzo.clientWidth;
    H = lienzo.clientHeight;
    lienzo.width = Math.round(W * dpr);
    lienzo.height = Math.round(H * dpr);
    // posición de cada ícono SIN transformaciones (offset*), medida fuera del cuadro a cuadro
    centros = icos.map((i) => ({ x: W / 2, y: i.offsetTop + i.offsetHeight / 2, R: i.offsetWidth * 0.62 }));
  };
  // estado que pone la línea de tiempo: palabra activa y fase (-1 lejos → 0 armado → 1 explotó)
  let activa = 0;
  let fase = 1;
  let vel = 0;
  let giro = 0;
  let tAnt = 0;
  const paso = () => {
    if (!ctx) return;
    const t = performance.now();
    const dt = tAnt ? Math.min(0.05, (t - tAnt) / 1000) : 0.016;
    tAnt = t;
    giro += dt * (0.5 + Math.min(4, Math.abs(vel) * 0.004));
    vel *= 0.92;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (fase >= 0.999 || !centros[activa]) return;
    const c = centros[activa]!;
    const col = color[activa]!;
    for (let i = 0; i < chispas.length; i++) {
      const p = chispas[i]!;
      // cada chispa con su propio retraso: llegan y se van escalonadas
      const f = Math.max(-1, Math.min(1, fase < 0 ? fase * (1 + p.d * 0.6) : fase * (0.7 + p.d * 0.6)));
      const lejos = f < 0 ? 1 + f * f * 3.2 : 1 + f * f * 2.4;
      const alfa = f < 0 ? 1 + f : 1 - f;
      if (alfa <= 0.01) continue;
      const a = p.a + giro * p.w;
      const rr = c.R * p.rb * lejos;
      const x = c.x + Math.cos(a) * rr;
      const y = c.y + Math.sin(a) * rr * 0.82;
      ctx.globalAlpha = alfa * (0.45 + p.d * 0.55);
      ctx.fillStyle = p.mezcla < 0.72 ? col : paleta[i % paleta.length]!;
      ctx.beginPath();
      ctx.arc(x, y, p.r * (f < 0 ? 0.6 + 0.4 * alfa : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  let corriendo = false;
  return {
    medir,
    activar(v: boolean) {
      if (v === corriendo) return;
      corriendo = v;
      if (v) {
        medir();
        tAnt = 0;
        gsap.ticker.add(paso);
      } else {
        gsap.ticker.remove(paso);
        ctx?.clearRect(0, 0, lienzo.width, lienzo.height);
      }
    },
    poner(i: number, f: number, velocidad: number) {
      activa = i;
      fase = f;
      vel = velocidad;
    },
  };
}
