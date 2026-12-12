// El orbe: esfera de partículas con ojos (personaje de la marca). Adaptado de apps/panel/src/orbe/OrbeParticulas.tsx
// sin voz: respira suave, gira un poco con el scroll y mira hacia el puntero.
// `armado` 0 = partículas regadas por toda la pantalla, 1 = esfera (lo usa el loader).
// Colores desde los tokens --orbe-1…3 (nada suelto).

interface Punto { x: number; y: number; z: number; s: number; rx: number; ry: number; d: number }

export interface OpcionesOrbe {
  n?: number;
  /** centro y radio en px del lienzo; si no se da, círculo centrado que llena el lienzo */
  zona?: () => { cx: number; cy: number; r: number };
  armado?: number;
}

function esfera(n: number): Punto[] {
  const pts: Punto[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = ga * i;
    // posición regada (en unidades de radio) y retraso propio para que lleguen escalonadas
    const ang = Math.random() * Math.PI * 2;
    const dist = 1.6 + Math.random() * 3.4;
    pts.push({ x: Math.cos(t) * r, y, z: Math.sin(t) * r, s: Math.random(), rx: Math.cos(ang) * dist, ry: Math.sin(ang) * dist, d: Math.random() * 0.35 });
  }
  return pts;
}

const suave = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export class Orbe {
  armado: number;
  private ctx: CanvasRenderingContext2D;
  private pts: Punto[];
  private raf = 0;
  private ang = 0;
  private energia = 0;
  private impulsoMeta = 0;
  private miraX = 0;
  private miraY = 0;
  private miraMetaX = 0;
  private miraMetaY = 0;
  private t0 = 0;
  private colores: [string, string, string];
  private corriendo = false;

  constructor(
    private lienzo: HTMLCanvasElement,
    private ojos: HTMLElement | SVGElement | null,
    private opc: OpcionesOrbe = {},
  ) {
    this.ctx = lienzo.getContext("2d")!;
    this.pts = esfera(opc.n ?? 900);
    this.armado = opc.armado ?? 1;
    const cs = getComputedStyle(lienzo);
    this.colores = [1, 2, 3].map((i) => cs.getPropertyValue(`--orbe-${i}`).trim() || "#01a66e") as [string, string, string];
  }

  /** x, y en -1…1 (dónde está el puntero respecto al orbe) */
  mirar(x: number, y: number) {
    this.miraMetaX = Math.max(-1, Math.min(1, x));
    this.miraMetaY = Math.max(-1, Math.min(1, y));
  }
  /** energía extra por scroll (0…1); se apaga sola */
  impulso(v: number) {
    this.impulsoMeta = Math.min(1, Math.max(this.impulsoMeta, v));
  }

  iniciar() {
    if (this.corriendo) return;
    this.corriendo = true;
    this.t0 = performance.now();
    const paso = (t: number) => {
      if (!this.corriendo) return;
      this.dibujar(t);
      this.raf = requestAnimationFrame(paso);
    };
    this.raf = requestAnimationFrame(paso);
  }
  detener() {
    this.corriendo = false;
    cancelAnimationFrame(this.raf);
  }
  /** Un cuadro quieto (reduced motion) */
  quieto() {
    this.t0 = performance.now();
    this.dibujar(this.t0);
  }

  private dibujar(t: number) {
    const c = this.lienzo;
    const ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const zona = this.opc.zona?.() ?? { cx: w / 2, cy: h / 2, r: Math.min(w, h) / 2 };
    const dt = Math.min(0.05, (t - this.t0) / 1000);
    this.t0 = t;
    const tt = t / 1000;
    this.impulsoMeta *= 0.94;
    const respira = 0.1 + Math.sin(tt * 1.3) * 0.04;
    this.energia += (respira + this.impulsoMeta * 0.6 - this.energia) * 0.08;
    this.miraX += (this.miraMetaX - this.miraX) * 0.08;
    this.miraY += (this.miraMetaY - this.miraY) * 0.08;
    this.ang += dt * (0.32 + this.energia * 0.9) + this.miraX * dt * 0.25;

    const R = zona.r;
    const { cx, cy } = zona;
    const ca = Math.cos(this.ang);
    const sa = Math.sin(this.ang);
    const inc = 0.35 + this.miraY * 0.25;
    const ci = Math.cos(inc);
    const si = Math.sin(inc);
    const [c1, c2, c3] = this.colores;
    const arm = this.armado;

    for (const p of this.pts) {
      const x = p.x * ca - p.z * sa;
      let z = p.x * sa + p.z * ca;
      const y = p.y * ci - z * si;
      z = p.y * si + z * ci;
      const ola = 1 + this.energia * 0.22 * Math.sin(tt * 6 + p.s * 12 + p.y * 4);
      const k = (R * 1.45 * ola) / (1.9 - z * 0.6);
      let px = cx + x * k;
      let py = cy + y * k;
      const prof = (z + 1) / 2;
      let alfa = 0.18 + prof * 0.82;
      if (arm < 1) {
        const a = suave((arm - p.d) / (1 - 0.35));
        px = cx + p.rx * R * (1 - a) + (px - cx) * a;
        py = cy + p.ry * R * (1 - a) + (py - cy) * a;
        alfa *= 0.35 + a * 0.65;
      }
      ctx.globalAlpha = alfa;
      ctx.fillStyle = p.y < -0.25 ? c1 : p.y < 0.35 ? c2 : c3;
      const r = (R / 160) * (0.9 + prof * 1.7 + this.energia * 1.2);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.ojos) {
      const ox = this.miraX * 9 + Math.sin(tt * 0.7) * 1.5;
      const oy = this.miraY * 7 + Math.cos(tt * 0.5) * 1;
      this.ojos.style.transform = `translate(${ox}%, ${oy}%) scale(${1 + this.energia * 0.12})`;
    }
  }
}

/** Conecta un orbe del DOM: [data-orbe] > canvas + [data-orbe-ojos]. Se pausa fuera de pantalla. */
export function montarOrbe(raiz: HTMLElement, conMov: boolean, n = 900): Orbe | null {
  const lienzo = raiz.querySelector<HTMLCanvasElement>("canvas");
  if (!lienzo || !lienzo.getContext) return null;
  const ojos = raiz.querySelector<HTMLElement>("[data-orbe-ojos]");
  const orbe = new Orbe(lienzo, ojos, { n });
  raiz.classList.add("orbe--vivo");
  if (!conMov) {
    orbe.quieto();
    addEventListener("resize", () => orbe.quieto());
    return orbe;
  }
  new IntersectionObserver(([e]) => (e!.isIntersecting ? orbe.iniciar() : orbe.detener())).observe(raiz);
  addEventListener(
    "pointermove",
    (e) => {
      const r = raiz.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      orbe.mirar((e.clientX - (r.left + r.width / 2)) / (innerWidth / 2), (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2));
    },
    { passive: true },
  );
  return orbe;
}
