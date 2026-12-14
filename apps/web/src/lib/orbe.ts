// El orbe: esfera de partículas con ojos (personaje de la marca). Adaptado del orbe del panel, sin voz.
// - Respira suave, gira un poco con el scroll.
// - Las partículas se apartan del puntero (fuerza con caída por distancia) y regresan con resorte. En táctil, con el dedo.
// - Los ojos se dibujan en el mismo lienzo y tienen expresión: parpadeo, sorpresa (crecen), pensando (se encogen y miran arriba),
//   feliz (arco ^ ^) y mirar a los lados (+ las de v6, abajo). En reposo cambian solos, suave.
// Colores desde los tokens --orbe-1…3 y --orbe-ojos (nada suelto).
// v5 (rendimiento): corre en el bucle único (gsap.ticker), solo si se ve Y si su escena lo permite; nitidez tope --dpr-max;
// en móvil usa ~55% de las partículas.
import gsap from "gsap";

interface Punto { x: number; y: number; z: number; s: number }
const NIVELES = 3; // niveles de profundidad (transparencia) para dibujar por grupos
// Manual de marca (14 dic): colores de burbuja. Rosa al centro → lila → azul → cian → menta en la orilla, con una
// mancha ámbar abajo. Bolitas planas y translúcidas. Se dibuja por TONOS (pocos rellenos por cuadro, no uno por bolita).
const TONOS = 10;
const PARADAS = [0.08, 0.36, 0.6, 0.82, 1];
const hex = (s: string): [number, number, number] => {
  s = s.trim().replace("#", "");
  if (s.length === 3) s = [...s].map((c) => c + c).join("");
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
function rampa(cs: [number, number, number][], t: number): string {
  let i = 0;
  while (i < cs.length - 2 && t > PARADAS[i + 1]!) i++;
  const u = Math.min(1, Math.max(0, (t - PARADAS[i]!) / (PARADAS[i + 1]! - PARADAS[i]!)));
  const a = cs[i]!, b = cs[i + 1]!;
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}
const campana = (x: number, s: number) => Math.exp(-(x * x) / (2 * s * s));
const giro = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const suave = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// v6 (Eddy: "más expresiones"): guiño, sorpresa redonda, sueño, curioso (ladea), mira arriba/abajo, sonrisa entrecerrada,
// enamorado (ojos de corazón) y doble parpadeo. Cambian solos con naturalidad y reaccionan al cursor:
// cerca → feliz / guiño / corazón / sonrisa; un movimiento brusco del mouse → sorpresa.
export type Expresion =
  | "normal" | "sorpresa" | "pensando" | "feliz" | "lados"
  | "guino" | "sueno" | "curioso" | "arriba" | "abajo" | "sonrisa" | "amor";
/** Por ojo: I = izquierdo, D = derecho. redondo: 0 elipse → 1 círculo. corazon: 0 → 1 ojos de corazón. inclina: radianes. */
interface Ojos {
  abreI: number; abreD: number; tamI: number; tamD: number; felizI: number; felizD: number;
  redondo: number; corazon: number; inclina: number; lx: number; ly: number;
}
type Meta = Partial<Ojos> & { abre?: number; tam?: number; feliz?: number; mira?: boolean };
const BASE: Ojos = { abreI: 1, abreD: 1, tamI: 1, tamD: 1, felizI: 0, felizD: 0, redondo: 0, corazon: 0, inclina: 0, lx: 0, ly: 0 };
const DEF: Record<Expresion, Meta> = {
  normal: {},
  sorpresa: { abre: 1.2, tam: 1.34, redondo: 1, ly: -0.15 },
  pensando: { abre: 0.5, tam: 0.8, lx: -0.6, ly: -0.75, mira: true },
  feliz: { tam: 1.06, feliz: 1 },
  lados: { ly: 0.1, mira: true },
  guino: { felizD: 1, tamI: 1.05 },
  sueno: { abre: 0.28, ly: 0.35, mira: true },
  curioso: { inclina: 0.3, tamI: 0.82, tamD: 1.22, lx: 0.4, mira: true },
  arriba: { lx: 0.25, ly: -0.95, mira: true },
  abajo: { lx: -0.15, ly: 0.9, abre: 0.8, mira: true },
  sonrisa: { feliz: 1, tam: 0.86 },
  amor: { corazon: 1, tam: 1.1 },
};
const EXPRESIONES = Object.fromEntries(
  Object.entries(DEF).map(([k, m]) => [
    k,
    {
      ...BASE,
      abreI: m.abreI ?? m.abre ?? 1,
      abreD: m.abreD ?? m.abre ?? 1,
      tamI: m.tamI ?? m.tam ?? 1,
      tamD: m.tamD ?? m.tam ?? 1,
      felizI: m.felizI ?? m.feliz ?? 0,
      felizD: m.felizD ?? m.feliz ?? 0,
      redondo: m.redondo ?? 0,
      corazon: m.corazon ?? 0,
      inclina: m.inclina ?? 0,
      lx: m.lx ?? 0,
      ly: m.ly ?? 0,
      mira: !!m.mira,
    },
  ]),
) as Record<Expresion, Ojos & { mira: boolean }>;
/** en reposo, qué tan seguido sale cada una (se repite = más probable) */
const EN_REPOSO: (Expresion | "doble")[] = [
  "feliz", "lados", "sorpresa", "pensando", "guino", "sueno", "curioso", "arriba", "abajo", "sonrisa", "doble", "doble", "curioso", "feliz",
];
const AL_CURSOR: Expresion[] = ["feliz", "amor", "guino", "sonrisa", "feliz"];

function esfera(n: number): Punto[] {
  const pts: Punto[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = ga * i;
    pts.push({ x: Math.cos(t) * r, y, z: Math.sin(t) * r, s: Math.random() });
  }
  return pts;
}

/* Puntero compartido por todos los orbes (coordenadas de la ventana) */
const puntero = { x: 0, y: 0, activo: false, rapido: 0 };
let escuchando = false;
function escucharPuntero() {
  if (escuchando) return;
  escuchando = true;
  const pon = (x: number, y: number) => {
    // qué tan brusco se movió (px por evento): un jalón fuerte sorprende al orbe
    puntero.rapido = Math.max(puntero.rapido * 0.9, Math.hypot(x - puntero.x, y - puntero.y));
    puntero.x = x;
    puntero.y = y;
    puntero.activo = true;
  };
  addEventListener("pointermove", (e) => pon(e.clientX, e.clientY), { passive: true });
  addEventListener("pointerdown", (e) => pon(e.clientX, e.clientY), { passive: true });
  addEventListener("touchmove", (e) => e.touches[0] && pon(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  const fuera = () => (puntero.activo = false);
  addEventListener("touchend", fuera, { passive: true });
  document.addEventListener("mouseleave", fuera);
  addEventListener("blur", fuera);
}

const azar = (a: number, b: number) => a + Math.random() * (b - a);

export class Orbe {
  private ctx: CanvasRenderingContext2D;
  private pts: Punto[];
  private ox: Float32Array;
  private oy: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private dprMax = 1.5;
  private grupos: number[][] = Array.from({ length: (TONOS + 1) * NIVELES }, () => []);
  private ang = 0;
  private energia = 0;
  private impulsoMeta = 0;
  private miraX = 0;
  private miraY = 0;
  private t0 = 0;
  private colores: string[];
  private colorOjos: string;
  private corriendo = false;
  // ojos
  private ojo: Ojos = { ...BASE };
  private parpadeo2 = 0;
  private actual: Expresion = "normal";
  private fija = false;
  private proximo = 0;
  private hastaNormal = 0;
  private parpadeoT = -1;
  private proximoParpadeo = 0;
  private cercaAntes = false;

  constructor(
    private lienzo: HTMLCanvasElement,
    n = 900,
  ) {
    this.ctx = lienzo.getContext("2d")!;
    this.pts = esfera(n);
    this.ox = new Float32Array(n);
    this.oy = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    const cs = getComputedStyle(lienzo);
    const tono = (n: string, r: string) => hex(cs.getPropertyValue(`--iris-${n}`).trim() || r);
    const iris = [tono("centro", "#ff7ad8"), tono("lila", "#a67dff"), tono("azul", "#4d86ff"), tono("cian", "#1ad6ff"), tono("menta", "#14ee98")];
    this.colores = Array.from({ length: TONOS }, (_, i) => rampa(iris, i / (TONOS - 1)));
    this.colores.push(cs.getPropertyValue("--iris-ambar").trim() || "#ffc02e"); // el último tono es la mancha ámbar
    this.colorOjos = cs.getPropertyValue("--orbe-ojos").trim() || "#092727";
    this.dprMax = parseFloat(cs.getPropertyValue("--dpr-max")) || 1.5;
  }

  /** Fija una expresión (el video la usa por escena). `fija=false` la muestra y luego regresa al ciclo solo. */
  expresion(e: Expresion, fija = true) {
    if (e !== this.actual) this.parpadear();
    this.actual = e;
    this.fija = fija;
    if (!fija) this.hastaNormal = performance.now() + azar(1300, 2300);
  }
  /** Regresa al ciclo de expresiones en reposo */
  libre() {
    this.fija = false;
    this.proximo = performance.now() + azar(1200, 2400);
  }
  parpadear() {
    this.parpadeoT = performance.now();
  }
  /** energía extra por scroll (0…1); se apaga sola */
  impulso(v: number) {
    this.impulsoMeta = Math.min(1, Math.max(this.impulsoMeta, v));
  }

  private paso = () => this.dibujar(performance.now());
  iniciar() {
    if (this.corriendo) return;
    this.corriendo = true;
    this.t0 = performance.now();
    gsap.ticker.add(this.paso);
  }
  detener() {
    this.corriendo = false;
    gsap.ticker.remove(this.paso);
  }
  /** Un cuadro quieto (reduced motion) */
  quieto() {
    this.t0 = performance.now();
    this.dibujar(this.t0, true);
  }

  private cicloOjos(t: number, cerca: boolean) {
    if (!this.fija) {
      // el puntero encima: se pone contento (feliz, guiño, corazón…), como si lo acariciaran
      if (cerca && !this.cercaAntes) this.expresion(AL_CURSOR[Math.floor(Math.random() * AL_CURSOR.length)]!, false);
      else if (!cerca && puntero.rapido > 90 && this.actual === "normal") {
        puntero.rapido = 0;
        this.expresion("sorpresa", false);
      }
      if (this.actual !== "normal" && t > this.hastaNormal && !cerca) {
        this.actual = "normal";
        this.proximo = t + azar(1600, 3800);
      } else if (this.actual === "normal" && t > this.proximo && !cerca) {
        const e = EN_REPOSO[Math.floor(Math.random() * EN_REPOSO.length)]!;
        if (e === "doble") {
          this.parpadear();
          this.parpadeo2 = t + 280;
          this.proximo = t + azar(1600, 3200);
        } else this.expresion(e, false);
      }
    }
    puntero.rapido *= 0.9;
    this.cercaAntes = cerca;
    if (this.parpadeo2 && t > this.parpadeo2) {
      this.parpadeo2 = 0;
      this.parpadear();
    }
    if (t > this.proximoParpadeo) {
      this.parpadear();
      this.proximoParpadeo = t + azar(2200, 5200);
    }
  }

  private dibujar(t: number, quieto = false) {
    const c = this.lienzo;
    const ctx = this.ctx;
    const dpr = Math.min(this.dprMax, devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // el lienzo mide 1.5× el orbe: el orbe ocupa el centro
    const S = Math.min(w, h) / 1.5;
    const cx = w / 2;
    const cy = h / 2;
    const R = (S / 2) * 0.9;
    const dt = Math.min(0.05, (t - this.t0) / 1000);
    const s = Math.min(3, Math.max(0.2, dt * 60));
    this.t0 = t;
    const tt = t / 1000;

    // puntero en coordenadas del lienzo (el orbe puede estar escalado por GSAP)
    let lx = -1e5;
    let ly = -1e5;
    let cerca = false;
    if (puntero.activo && !quieto) {
      const r = c.getBoundingClientRect();
      const kx = w / (r.width || 1);
      const ky = h / (r.height || 1);
      lx = (puntero.x - r.left) * kx;
      ly = (puntero.y - r.top) * ky;
      const cxv = r.left + r.width / 2;
      const cyv = r.top + r.height / 2;
      const mx = (puntero.x - cxv) / (innerWidth / 2);
      const my = (puntero.y - cyv) / (innerHeight / 2);
      this.miraX += (Math.max(-1, Math.min(1, mx)) - this.miraX) * 0.08 * s;
      this.miraY += (Math.max(-1, Math.min(1, my)) - this.miraY) * 0.08 * s;
      cerca = Math.hypot(lx - cx, ly - cy) < R * 1.05;
    } else {
      this.miraX += (0 - this.miraX) * 0.03 * s;
      this.miraY += (0 - this.miraY) * 0.03 * s;
    }
    if (!quieto) this.cicloOjos(t, cerca);

    this.impulsoMeta *= Math.pow(0.94, s);
    const respira = 0.1 + Math.sin(tt * 1.3) * 0.04;
    this.energia += (respira + this.impulsoMeta * 0.6 - this.energia) * 0.08 * s;
    this.ang += dt * (0.3 + this.energia * 0.9) + this.miraX * dt * 0.25;

    const ca = Math.cos(this.ang);
    const sa = Math.sin(this.ang);
    const inc = 0.35 + this.miraY * 0.25;
    const ci = Math.cos(inc);
    const si = Math.sin(inc);
    const RF = R * 0.62; // radio de la fuerza del puntero
    const RF2 = RF * RF;
    const fuerza = R * 0.05;
    const resorte = 0.05 * s;
    const freno = Math.pow(0.84, s);

    for (let i = 0; i < this.pts.length; i++) {
      const p = this.pts[i]!;
      const x = p.x * ca - p.z * sa;
      let z = p.x * sa + p.z * ca;
      const y = p.y * ci - z * si;
      z = p.y * si + z * ci;
      // ondas que nunca se quedan quietas: la orilla se mueve más que el centro
      const d = Math.min(1, Math.hypot(x, y));
      const an = Math.atan2(y, x);
      const onda = (0.07 * Math.sin(3 * an + tt * 2.1) + 0.045 * Math.sin(5 * an - tt * 1.7) + 0.035 * Math.sin(p.y * 7 + tt * 2.6)) * (0.3 + 0.7 * d);
      const ola = 1 + onda + this.energia * 0.22 * Math.sin(tt * 6 + p.s * 12 + p.y * 4);
      const k = (R * 1.45 * ola) / (1.9 - z * 0.6);
      let px = cx + x * k + this.ox[i]!;
      let py = cy + y * k + this.oy[i]!;
      // repulsión con caída por distancia + regreso con resorte
      const dx = px - lx;
      const dy = py - ly;
      const d2 = dx * dx + dy * dy;
      if (d2 < RF2) {
        const d = Math.sqrt(d2) + 0.001;
        const f = (1 - d / RF) ** 2 * fuerza * s;
        this.vx[i]! += (dx / d) * f;
        this.vy[i]! += (dy / d) * f;
      }
      this.vx[i] = (this.vx[i]! - this.ox[i]! * resorte) * freno;
      this.vy[i] = (this.vy[i]! - this.oy[i]! * resorte) * freno;
      this.ox[i]! += this.vx[i]! * s;
      this.oy[i]! += this.vy[i]! * s;
      px = cx + x * k + this.ox[i]!;
      py = cy + y * k + this.oy[i]!;
      const prof = (z + 1) / 2;
      const r = (R / 105) * (1.1 + prof * 1.7 + this.energia * 1.1) * (0.62 + p.s * 0.85);
      // color por distancia al centro (con un vaivén suave) y mancha ámbar abajo, que entra salpicada
      const dd = Math.min(1, Math.max(0, d + 0.1 * Math.sin(an * 3 + tt * 1.9) + 0.06 * Math.sin(an * 7 - tt * 1.3)));
      const ambar = 0.85 * campana(giro(an, 1.75 + 0.3 * Math.sin(tt * 0.5)), 0.42) * suave(d, 0.62, 0.95);
      const tono = ambar > 0.12 + p.s * 0.6 ? TONOS : Math.round(dd * (TONOS - 1));
      // se agrupan por tono y profundidad: pocos rellenos por cuadro en vez de uno por partícula
      const g = tono * NIVELES + Math.min(NIVELES - 1, Math.floor(prof * NIVELES));
      const b = this.grupos[g]!;
      b.push(px, py, r);
    }
    const cols = this.colores;
    for (let g = 0; g < this.grupos.length; g++) {
      const b = this.grupos[g]!;
      if (!b.length) continue;
      ctx.globalAlpha = 0.48 + (((g % NIVELES) + 0.5) / NIVELES) * 0.3; // planas y translúcidas
      ctx.fillStyle = cols[Math.floor(g / NIVELES)]!;
      ctx.beginPath();
      for (let j = 0; j < b.length; j += 3) {
        ctx.moveTo(b[j]! + b[j + 2]!, b[j + 1]!);
        ctx.arc(b[j]!, b[j + 1]!, b[j + 2]!, 0, Math.PI * 2);
      }
      ctx.fill();
      b.length = 0;
    }
    ctx.globalAlpha = 1;
    this.dibujarOjos(ctx, cx, cy, S, tt, s);
  }

  private dibujarOjos(ctx: CanvasRenderingContext2D, cx: number, cy: number, S: number, tt: number, s: number) {
    const meta = EXPRESIONES[this.actual];
    const o = this.ojo;
    const a = 1 - Math.pow(1 - 0.14, s); // suavizado de la expresión
    for (const k of ["abreI", "abreD", "tamI", "tamD", "felizI", "felizD", "redondo", "corazon", "inclina"] as const) o[k] += (meta[k] - o[k]) * a;
    let mlx = meta.lx;
    if (this.actual === "lados") mlx = Math.sin(tt * 2.1) > 0 ? 0.85 : -0.85;
    const lxMeta = meta.mira ? mlx : this.miraX;
    const lyMeta = meta.mira ? meta.ly : this.miraY + meta.ly;
    o.lx += (lxMeta - o.lx) * a * 0.9;
    o.ly += (lyMeta - o.ly) * a * 0.9;

    // parpadeo: 180 ms
    let parp = 1;
    if (this.parpadeoT > 0) {
      const e = (performance.now() - this.parpadeoT) / 180;
      if (e < 1) parp = 1 - Math.sin(Math.PI * e) * 0.94;
      else this.parpadeoT = -1;
    }
    // sueño: los párpados cabecean despacito
    if (this.actual === "sueno") parp *= 0.75 + 0.25 * Math.sin(tt * 1.6);
    const bx = o.lx * 0.055 * S + Math.sin(tt * 0.7) * 0.004 * S;
    const by = o.ly * 0.045 * S + Math.cos(tt * 0.5) * 0.003 * S;
    const crece = 1 + this.energia * 0.1;
    const ojos: [number, number, number, number, number][] = [
      [-0.0672, 0.019, 0.0312, 0.0408, -0.21],
      [0.0576, -0.0192, 0.0432, 0.0504, -0.14],
    ];
    const ci = Math.cos(o.inclina);
    const si = Math.sin(o.inclina);
    ctx.fillStyle = this.colorOjos;
    ctx.strokeStyle = this.colorOjos;
    ctx.lineCap = "round";
    ojos.forEach(([ex0, ey0, rx0, ry0, rot0], j) => {
      const abre = j ? o.abreD : o.abreI;
      const tam = j ? o.tamD : o.tamI;
      const feliz = j ? o.felizD : o.felizI;
      // curioso: los dos ojos se ladean juntos alrededor del centro de la cara
      const ex = ex0 * ci - ey0 * si;
      const ey = ex0 * si + ey0 * ci;
      const rot = rot0 * (1 - o.redondo) + o.inclina;
      const x = cx + ex * S * crece + bx;
      const y = cy + ey * S * crece + by;
      const rr = (rx0 + (ry0 - rx0) * o.redondo) * S * tam * crece; // redondo: rx crece hasta ry
      const ry = ry0 * S * tam * crece;
      const visible = Math.max(0, 1 - feliz * 1.15) * (1 - o.corazon);
      if (visible > 0.01) {
        // ojo abierto (se aplasta al ponerse feliz o con sueño)
        const alto = Math.max(0.6, ry * abre * parp * (1 - 0.8 * feliz));
        ctx.globalAlpha = visible;
        ctx.beginPath();
        ctx.ellipse(x, y, rr, alto, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      // feliz / guiño / sonrisa: arco ^
      if (feliz > 0.02) {
        ctx.globalAlpha = Math.min(1, feliz * 1.2) * (1 - o.corazon);
        ctx.lineWidth = rr * 0.7;
        ctx.beginPath();
        ctx.ellipse(x, y + ry * 0.35, rr * 0.95, ry * 0.7 * Math.max(0.25, parp), rot, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      // enamorado: corazones que laten
      if (o.corazon > 0.02) {
        const h = ry * (0.85 + 0.08 * Math.sin(tt * 9)) * (0.5 + 0.5 * o.corazon) * Math.max(0.3, parp);
        ctx.globalAlpha = o.corazon;
        ctx.beginPath();
        ctx.moveTo(x, y + h * 0.95);
        ctx.bezierCurveTo(x - h * 1.7, y - h * 0.1, x - h * 0.7, y - h * 1.35, x, y - h * 0.45);
        ctx.bezierCurveTo(x + h * 0.7, y - h * 1.35, x + h * 1.7, y - h * 0.1, x, y + h * 0.95);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }
}

export interface OrbeVivo extends Orbe {
  /** la escena decide si el orbe se dibuja (p. ej. en el video solo cuando está a la vista) */
  permitir(v: boolean): void;
}

/** Conecta un orbe del DOM: [data-orbe] > canvas. Se pausa fuera de pantalla. */
export function montarOrbe(raiz: HTMLElement, conMov: boolean, n = 900): OrbeVivo | null {
  const lienzo = raiz.querySelector<HTMLCanvasElement>("canvas");
  if (!lienzo || !lienzo.getContext) return null;
  const cuantas = innerWidth < 700 ? Math.round(n * 0.55) : n;
  const orbe = new Orbe(lienzo, cuantas) as OrbeVivo;
  raiz.classList.add("orbe--vivo");
  if (!conMov) {
    orbe.permitir = () => {};
    orbe.quieto();
    addEventListener("resize", () => orbe.quieto());
    return orbe;
  }
  escucharPuntero();
  let visible = false;
  let permitido = true;
  const decide = () => (visible && permitido ? orbe.iniciar() : orbe.detener());
  orbe.permitir = (v: boolean) => {
    if (v === permitido) return;
    permitido = v;
    decide();
  };
  new IntersectionObserver(([e]) => {
    visible = e!.isIntersecting;
    decide();
  }).observe(raiz);
  return orbe;
}
