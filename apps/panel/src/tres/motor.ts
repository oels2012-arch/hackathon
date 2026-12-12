/**
 * T-055 · MOTOR 3D del panel (Three.js). Se carga con import() solo cuando hace falta (estado.ts).
 *
 * - UN solo renderer y UN lienzo para todo el panel. El lienzo se muda al hueco de la pantalla que se está armando
 *   (detrás del texto: el texto real siempre es DOM nítido por encima).
 * - Cada "toma" es una escena con su cámara. La cámara se encuadra en píxeles: con la cámara de frente, el plano
 *   z = 0 mide exactamente lo mismo que el lienzo en px CSS, así lo 3D puede aterrizar EXACTO sobre la gráfica o
 *   la cifra del DOM y entregarle el lugar.
 * - Solo se dibuja mientras algo se mueve; al asentarse, el último cuadro se queda (costo cero) hasta la salida.
 * - Mide los cuadros por segundo de la primera coreografía: con mediana < 40 avisa que el equipo es lento.
 * - Sin gestión de color de three: los colores son el sRGB de los tokens tal cual (igual que el CSS).
 */
import {
  CanvasTexture, ColorManagement, LinearSRGBColorSpace, Mesh, MeshMatcapMaterial, PerspectiveCamera, Scene,
  WebGLRenderer, type Material, type Object3D, type Texture,
} from 'three';
import type { Avisos, Pedido, Rgb, Toma } from './tipos';
import { BITACORA } from './estado';
import { crearCoreo } from './coreos';

ColorManagement.enabled = false;

// ---------- tiempo ----------
export const lim = (x: number) => (x > 0 ? (x < 1 ? x : 1) : 0);
/** 0 antes de a, 1 después de b (a puede ser Infinity: "todavía no"). */
export const tramo = (t: number, a: number, b: number) => (t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a));
export const sale = (x: number) => 1 - Math.pow(1 - lim(x), 3);
export const sale5 = (x: number) => 1 - Math.pow(1 - lim(x), 5);
export const suave = (x: number) => { x = lim(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const entraCurva = (x: number) => Math.pow(lim(x), 3);
/** Pasa de largo y regresa (rebote corto, "back out"). */
export const rebota = (x: number, c1 = 1.70158) => {
  x = lim(x);
  if (x <= 0) return 0;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
/** Resorte que se asienta (oscila y amortigua). */
export const resorte = (x: number, rebote = 0.35) => {
  x = lim(x);
  if (x >= 1) return 1;
  return 1 - Math.exp(-6.5 * x) * Math.cos(x * Math.PI * (2.2 + rebote * 3)) * (1 - x * 0.2);
};
export const mezclaN = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------- color ----------
export const mezcla = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const BLANCO: Rgb = [1, 1, 1];
const NEGRO: Rgb = [0, 0, 0];
export const claro = (c: Rgb, k: number) => mezcla(c, BLANCO, k);
export const oscuro = (c: Rgb, k: number) => mezcla(c, NEGRO, k);
const css = (c: Rgb, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

/** Matcap pintado a mano por color (luz arriba-izquierda, brillo blanco, orilla que se aclara): sin luces en la escena. */
const matcaps = new Map<string, Texture>();
export function matcapDe(base: Rgb, brillo = 0.75): Texture {
  const llave = `${base.map((n) => n.toFixed(3)).join(',')}|${brillo}`;
  const ya = matcaps.get(llave);
  if (ya) return ya;
  const N = 128;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  const L = [-0.45, 0.62, 0.64];
  // Los colores claros (barras tenues) se sombrean poco: si no, se ven grises.
  const lum = 0.3 * base[0] + 0.59 * base[1] + 0.11 * base[2];
  const claridad = Math.min(1, Math.max(0, (lum - 0.55) / 0.35));
  const ambBase = 0.44 + 0.36 * claridad, difK = 0.7 - 0.42 * claridad;
  const ll = Math.hypot(L[0]!, L[1]!, L[2]!);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * 2 - 1, y = 1 - (j + 0.5) / N * 2;
      const r2 = x * x + y * y;
      const z = Math.sqrt(Math.max(0, 1 - r2));
      const dif = Math.max(0, (x * L[0]! + y * L[1]! + z * L[2]!) / ll);
      // medio vector (vista = z) para el brillo
      const hx = L[0]! / ll, hy = L[1]! / ll, hz = L[2]! / ll + 1;
      const hl = Math.hypot(hx, hy, hz);
      const spec = Math.pow(Math.max(0, (x * hx + y * hy + z * hz) / hl), 60) * brillo;
      const rim = Math.pow(1 - z, 3) * 0.25;
      const amb = ambBase + 0.16 * y;
      const k = (n: number) => Math.min(1, n * (amb + difK * dif) + spec + rim * 0.6);
      const o = (j * N + i) * 4;
      img.data[o] = k(base[0]) * 255;
      img.data[o + 1] = k(base[1]) * 255;
      img.data[o + 2] = k(base[2]) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  matcaps.set(llave, t);
  return t;
}

/** Material de "plástico brillante" de un color (propio de la toma: su opacidad se anima). */
export function plastico(base: Rgb, brillo = 0.75) {
  return new MeshMatcapMaterial({ matcap: matcapDe(base, brillo), transparent: true, opacity: 1 });
}

/** Opacidad de todo lo que cuelga de un objeto. */
export function opacidad(obj: Object3D, o: number) {
  obj.visible = o > 0.003;
  obj.traverse((h) => {
    const m = (h as Mesh).material as Material | Material[] | undefined;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      const base = (x.userData.opacidad as number | undefined) ?? 1;
      x.opacity = base * o;
      const u = (x as unknown as { uniforms?: Record<string, { value: unknown }> }).uniforms;
      if (u?.uOpacidad) u.uOpacidad.value = base * o;
    }
  });
}

export { css as cssColor };

// ---------- cámara en píxeles ----------
export interface Cuadro { W: number; H: number; D: number; cam: PerspectiveCamera }

/** Mira el punto (x, y) del lienzo (px CSS, y hacia abajo) desde un ángulo. yaw/pitch en radianes; zoom 1 = distancia base. */
export function mirar(c: Cuadro, x: number, y: number, yaw = 0, pitch = 0, zoom = 1, giro = 0) {
  const d = c.D * zoom;
  c.cam.position.set(x + d * Math.sin(yaw) * Math.cos(pitch), -y + d * Math.sin(pitch), d * Math.cos(yaw) * Math.cos(pitch));
  c.cam.up.set(Math.sin(giro), Math.cos(giro), 0);
  c.cam.lookAt(x, -y, 0);
  c.cam.updateMatrixWorld();
}
export const deFrente = (c: Cuadro) => mirar(c, c.W / 2, c.H / 2);

// ---------- coreografía ----------
export interface Contexto extends Cuadro {
  escena: Scene;
  pedido: Pedido;
  /** px de pantalla por px CSS (para el tamaño de partículas). */
  dpr: number;
  movil: boolean;
  /** Segundo (desde que empezó) en que se entregó el lugar al DOM; Infinity si aún no. */
  tE: number;
}

export interface Coreografia {
  /** Hasta cuándo se mueve la entrada (s). Después el cuadro se queda quieto. */
  dur: number;
  /** Desde cuándo puede entregar el lugar al DOM (s). Sin esto, no entrega (es acompañamiento). */
  entrega?: number;
  paso(t: number): void;
  /** k: 0 → 1 de la salida. */
  salida(k: number): void;
}

// ---------- renderer compartido ----------
let renderer: WebGLRenderer | null = null;
let lienzo: HTMLCanvasElement | null = null;
let raf = 0;
let perdido = false;
let medido = false;
const tomas = new Set<TomaViva>();

class TomaViva implements Toma {
  ctx: Contexto;
  coreo: Coreografia;
  t0 = performance.now();
  tSalida = 0;
  msSalida = 300;
  muerta = false;
  entregado = false;
  deltas: number[] = [];
  ultimo = 0;
  avisos: Avisos;
  registro: { coreo: string; fps: number; cuadros: number; ms: number; p95: number; tirones: number };
  constructor(ctx: Contexto, coreo: Coreografia, avisos: Avisos) {
    this.ctx = ctx; this.coreo = coreo; this.avisos = avisos;
    this.registro = { coreo: ctx.pedido.coreo + (ctx.pedido.remate ? '+destellos' : ''), fps: 0, cuadros: 0, ms: 0, p95: 0, tirones: 0 };
    BITACORA.push(this.registro);
    if (BITACORA.length > 60) BITACORA.shift();
  }

  /** Cuadros por segundo de la entrada (mediana). */
  anotar() {
    const d = this.deltas.slice(1).sort((a, b) => a - b);
    if (d.length < 6 || this.registro.cuadros) return;
    this.registro.fps = Math.round(1000 / d[Math.floor(d.length / 2)]!);
    this.registro.cuadros = d.length;
    this.registro.ms = Math.round(performance.now() - this.t0);
    this.registro.p95 = Math.round(d[Math.floor(d.length * 0.95)]!);
    this.registro.tirones = d.filter((x) => x > 25).length;
  }

  salir(ms = 300) {
    if (this.tSalida || this.muerta) return;
    this.anotar();
    this.ultimo = 0;
    this.tSalida = performance.now();
    this.msSalida = Math.max(60, ms);
    despertar();
  }

  /** Avanza un cuadro. Devuelve true si necesita más cuadros. */
  paso(ahora: number): boolean {
    if (this.ultimo && !this.tSalida) this.deltas.push(ahora - this.ultimo);
    this.ultimo = ahora;
    if (this.tSalida) {
      const k = lim((ahora - this.tSalida) / this.msSalida);
      this.coreo.salida(sale(k));
      if (k >= 1) this.muerta = true;
      return !this.muerta;
    }
    const t = (ahora - this.t0) / 1000;
    const c = this.coreo;
    if (c.entrega !== undefined && !this.entregado && t >= c.entrega) {
      // La capa destapa el DOM cuando la cifra ya terminó de contar; si tarda, a los 1.5 s se fuerza.
      if (this.avisos.entregar() || t > c.entrega + 1.5) { this.entregado = true; this.ctx.tE = t; }
    }
    c.paso(t);
    this.medir();
    const espera = c.entrega !== undefined && (!this.entregado || t < this.ctx.tE + 0.45);
    const sigue = t < c.dur || espera;
    if (!sigue) this.anotar();
    return sigue;
  }

  /** La primera coreografía decide si el equipo aguanta: tras ~0.6 s (o 26 cuadros), mediana < 40 cuadros/s → CSS. */
  private medir() {
    if (medido) return;
    const n = this.deltas.length;
    if (n < 26 && !(n >= 8 && performance.now() - this.t0 > 600)) return;
    medido = true;
    const d = this.deltas.slice(2).sort((a, b) => a - b);
    const med = d[Math.floor(d.length / 2)]!;
    if (1000 / med < 40) { this.avisos.lento(); for (const t of tomas) t.muerta = true; }
  }

  cerrar() {
    this.avisos.soltar();
    this.anotar();
    liberar(this.ctx.escena);
  }
}

function liberar(raiz: Object3D) {
  raiz.traverse((h) => {
    const m = h as Mesh;
    if (m.geometry && !m.geometry.userData.compartida) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const x of mats) {
      for (const v of Object.values(x)) if (v && (v as Texture).isTexture && !(v as Texture).userData.compartida && !matcapsTiene(v as Texture)) (v as Texture).dispose();
      x.dispose();
    }
  });
}
const matcapsTiene = (t: Texture) => { for (const v of matcaps.values()) if (v === t) return true; return false; };

function asegurar(host: HTMLElement) {
  if (!renderer) {
    lienzo = document.createElement('canvas');
    lienzo.className = 'tres-canvas';
    // preserveDrawingBuffer: el último cuadro se queda en pantalla sin volver a dibujar (Safari lo borra si no).
    renderer = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); perdido = true; for (const t of tomas) t.muerta = true; });
    lienzo.addEventListener('webglcontextrestored', () => { perdido = false; });
  }
  if (lienzo!.parentElement !== host) {
    for (const t of tomas) { t.muerta = true; }
    host.appendChild(lienzo!);
  }
  const W = Math.max(1, Math.round(host.clientWidth));
  // La respuesta crece mientras se arma: el lienzo cubre al menos casi toda la pantalla desde el inicio.
  const H = Math.max(1, Math.round(Math.min(Math.max(host.clientHeight, innerHeight * 0.9), innerHeight * 1.4)));
  const movil = Math.min(innerWidth, innerHeight) < 700;
  const dpr = Math.min(devicePixelRatio || 1, movil ? 2 : 1.75);
  if (renderer!.getPixelRatio() !== dpr) renderer!.setPixelRatio(dpr);
  const c = renderer!.domElement;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
    // al cambiar de tamaño, lo quieto de antes ya no cuadra: se va
    for (const t of tomas) t.muerta = true;
    renderer!.setSize(W, H, true);
  }
  return { W, H, dpr, movil };
}

function despertar() { if (!raf) raf = requestAnimationFrame(cuadro); }

function cuadro(ahora: number) {
  raf = 0;
  if (!renderer || perdido) return;
  let sigue = false;
  renderer.clear();
  for (const t of [...tomas]) {
    if (!t.muerta) sigue = t.paso(ahora) || sigue;
    if (t.muerta) { tomas.delete(t); t.cerrar(); continue; }
    renderer.render(t.ctx.escena, t.ctx.cam);
  }
  if (sigue) despertar();
  else if (tomas.size === 0) renderer.clear();
}

// Pausa: rAF no corre con la pestaña oculta y el lienzo solo dibuja mientras algo se mueve. Las tomas van por
// reloj real: al volver, lo que estaba entrando ya está asentado (no se reproduce de golpe).

/** Arma y reproduce una coreografía en el hueco `host` (lienzo detrás del texto). */
export function reproducir(host: HTMLElement, pedido: Pedido, avisos: Avisos): Toma {
  const { W, H, dpr, movil } = asegurar(host);
  const D = Math.max(1100, H * 1.6);
  const cam = new PerspectiveCamera((2 * Math.atan(H / 2 / D) * 180) / Math.PI, W / H, D * 0.02, D * 8);
  const escena = new Scene();
  const ctx: Contexto = { W, H, D, cam, escena, pedido: { ...pedido, anclas: { ...pedido.anclas, W, H } }, dpr, movil, tE: Infinity };
  deFrente(ctx);
  const coreo = crearCoreo(ctx);
  (window as unknown as { __tres?: { ultimo?: unknown } }).__tres!.ultimo = { pedido: ctx.pedido, W, H, dpr };
  const toma = new TomaViva(ctx, coreo, avisos);
  tomas.add(toma);
  despertar();
  return toma;
}

/** Quita todo (al cambiar a movimiento reducido o al caer a CSS). */
export function apagar() {
  for (const t of tomas) t.muerta = true;
  despertar();
}
