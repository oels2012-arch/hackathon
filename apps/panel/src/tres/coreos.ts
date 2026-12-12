/**
 * T-055 · Las COREOGRAFÍAS 3D (repertorio). Cada una arma su escena y responde a paso(t) y salida(k).
 * Todo en px CSS del lienzo: x a la derecha, y hacia abajo en el DOM → y negativa en el mundo; z hacia la cámara.
 *
 *   icono · orbita · digitos · flip · particulas · monedas · columnas · barras · cinta · vidrio · destellos
 *
 * Las que tocan un dato del DOM (dígitos, flip, partículas de la cifra, columnas, barras, cinta sobre la línea)
 * terminan EXACTO donde está el texto o la gráfica real y le entregan el lugar: el resultado final siempre es
 * DOM nítido. Las de acompañamiento (ícono, órbita, monedas, vidrio) se quedan quietas en su lugar hasta la salida.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color,
  CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  NormalBlending, PlaneGeometry, Points, Quaternion, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry,
  TorusGeometry, Vector2, Vector3, type Material, type Texture,
} from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { TRAZOS_3D } from './iconos';
import { coreoEfectivo } from './elegir';
import type { Rgb } from './tipos';
import {
  claro, entraCurva, lim, mezcla, mezclaN, mirar, opacidad, oscuro, plastico, rebota, sale, sale5, suave,
  tramo, deFrente, type Contexto, type Coreografia,
} from './motor';

// ---------- utilidades ----------
const V = (x: number, y: number, z = 0) => new Vector3(x, -y, z);
const azar = (s: number) => { let x = Math.sin(s * 127.1 + 311.7) * 43758.5453; x -= Math.floor(x); return x; };
const signo = (s: number) => (azar(s) < 0.5 ? -1 : 1);
const col = (c: Rgb) => new Color(c[0], c[1], c[2]);
/** Rebote de pelota (cae y rebota dos veces, cada vez menos). */
const caer = (x: number) => {
  x = lim(x);
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) { x -= 1.5 / d1; return 1 - (1 - (n1 * x * x + 0.75)) * 0.55; }
  if (x < 2.5 / d1) { x -= 2.25 / d1; return 1 - (1 - (n1 * x * x + 0.9375)) * 0.55; }
  x -= 2.625 / d1;
  return 1 - (1 - (n1 * x * x + 0.984375)) * 0.55;
};

/** Junta varias coreografías en una (la principal manda la entrega). */
function juntas(principal: Coreografia, ...otras: Coreografia[]): Coreografia {
  return {
    dur: Math.max(principal.dur, ...otras.map((o) => o.dur)),
    entrega: principal.entrega,
    paso: (t) => { principal.paso(t); for (const o of otras) o.paso(t); },
    salida: (k) => { principal.salida(k); for (const o of otras) o.salida(k); },
  };
}

// ---------- texto en textura (cobertura en el canal verde: el color lo pone el material) ----------
interface Glifo { tex: Texture; w: number; h: number; cx: number; cy: number }

function medirTexto(fuente: string) {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = fuente;
  return ctx;
}

/** Acomoda el texto final tal como lo pinta el DOM: centrado en (cx, cy), letra por letra. */
function maquetar(ctx: Contexto, texto: string, fuente: string, cx: number, cy: number, espaciado: number): Glifo[] {
  const m = medirTexto(fuente);
  const total = m.measureText(texto);
  const asc = total.fontBoundingBoxAscent ?? total.actualBoundingBoxAscent;
  const desc = total.fontBoundingBoxDescent ?? total.actualBoundingBoxDescent;
  const chars = [...texto];
  const ancho = total.width + espaciado * (chars.length - 1);
  const x0 = cx - ancho / 2;
  const base = cy + (asc - desc) / 2;
  const pad = Math.ceil((asc + desc) * 0.12);
  const s = Math.min(4, ctx.dpr * 1.5);
  const out: Glifo[] = [];
  chars.forEach((ch, i) => {
    if (ch === ' ') return;
    const antes = m.measureText(chars.slice(0, i).join('')).width + espaciado * i;
    const w = m.measureText(ch).width;
    out.push({ ...texturaLetra(ch, fuente, w, asc, desc, pad, s), cx: x0 + antes + w / 2, cy: base + (desc - asc) / 2 });
  });
  return out;
}

function texturaLetra(ch: string, fuente: string, w: number, asc: number, desc: number, pad: number, s: number) {
  const c = document.createElement('canvas');
  const W = w + pad * 2, H = asc + desc + pad * 2;
  c.width = Math.ceil(W * s);
  c.height = Math.ceil(H * s);
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.scale(s, s);
  g.font = fuente;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(ch, W / 2, pad + asc);
  const tex = new CanvasTexture(c);
  tex.anisotropy = 4;
  return { tex: tex as Texture, w: W, h: H };
}

/** Letra "extruida": capas de la misma silueta, de atrás (oscura) hacia el frente (del color del texto). */
function letra3D(g: Glifo, frente: Rgb, lado: Rgb, fondo: number, capas = 14) {
  const mat = new MeshBasicMaterial({ alphaMap: g.tex, transparent: true, alphaTest: 0.08, side: DoubleSide, depthWrite: true });
  const geo = new PlaneGeometry(g.w, g.h);
  const im = new InstancedMesh(geo, mat, capas);
  const m = new Matrix4();
  for (let i = 0; i < capas; i++) {
    const k = i / (capas - 1); // 0 = atrás, 1 = frente
    m.makeTranslation(0, 0, -fondo * (1 - k));
    im.setMatrixAt(i, m);
    im.setColorAt(i, col(i === capas - 1 ? frente : mezcla(oscuro(lado, 0.35), lado, k)));
  }
  im.frustumCulled = false;
  return { im, mat };
}

// ---------- íconos en tubo ----------
const geoCil = new CylinderGeometry(1, 1, 1, 12, 1, true);
const geoEsf = new SphereGeometry(1, 16, 12);
geoCil.userData.compartida = true;
geoEsf.userData.compartida = true;
const lineasCache = new Map<string, Vector2[][]>();

function lineasDe(d: string): Vector2[][] {
  const ya = lineasCache.get(d);
  if (ya) return ya;
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${d}"/></svg>`);
  const out: Vector2[][] = [];
  for (const p of data.paths) {
    for (const sp of p.subPaths) {
      const pts = sp.getPoints(10);
      if ((sp as unknown as { autoClose?: boolean }).autoClose && pts.length > 1) pts.push(pts[0]!.clone());
      if (pts.length > 1) out.push(pts);
    }
  }
  lineasCache.set(d, out);
  return out;
}

/** Ícono 3D: cada trazo es un tubo con uniones redondas. `tam` = px del cuadro de 24. Centrado en el origen. */
function icono3D(nombre: keyof typeof TRAZOS_3D, tam: number, mat: Material, grosor = 1.05) {
  const lineas = lineasDe(TRAZOS_3D[nombre]);
  const s = tam / 24;
  const r = grosor * s;
  const segs: [Vector3, Vector3][] = [];
  const pts: Vector3[] = [];
  for (const l of lineas) {
    const ps = l.map((p) => new Vector3((p.x - 12) * s, (12 - p.y) * s, 0));
    for (let i = 0; i < ps.length; i++) {
      pts.push(ps[i]!);
      if (i > 0 && ps[i]!.distanceTo(ps[i - 1]!) > 1e-3) segs.push([ps[i - 1]!, ps[i]!]);
    }
  }
  const g = new Group();
  const tubos = new InstancedMesh(geoCil, mat, Math.max(1, segs.length));
  const uniones = new InstancedMesh(geoEsf, mat, Math.max(1, pts.length));
  const m = new Matrix4(), q = new Quaternion(), arriba = new Vector3(0, 1, 0), dir = new Vector3(), medio = new Vector3();
  segs.forEach(([a, b], i) => {
    dir.subVectors(b, a);
    const largo = dir.length();
    q.setFromUnitVectors(arriba, dir.normalize());
    medio.addVectors(a, b).multiplyScalar(0.5);
    m.compose(medio, q, new Vector3(r, largo, r));
    tubos.setMatrixAt(i, m);
  });
  pts.forEach((p, i) => { m.compose(p, new Quaternion(), new Vector3(r, r, r)); uniones.setMatrixAt(i, m); });
  tubos.frustumCulled = uniones.frustumCulled = false;
  g.add(tubos, uniones);
  return g;
}

/** Halo suave detrás de algo (sin borde): gradiente radial. */
let texHalo: Texture | null = null;
function halo(tam: number, color: Rgb, o = 0.5) {
  if (!texHalo) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, '#fff');
    r.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    texHalo = new CanvasTexture(c);
    texHalo.userData.compartida = true;
  }
  const mat = new MeshBasicMaterial({ map: texHalo, color: col(color), transparent: true, opacity: o, depthWrite: false });
  mat.userData.opacidad = o;
  const m = new Mesh(new PlaneGeometry(tam, tam), mat);
  m.position.z = -tam * 0.3;
  return m;
}

// ---------- ✦ destellos ----------
function estrella4(r = 1, ri = 0.26) {
  const s = new Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 === 0 ? r : ri;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  return new ShapeGeometry(s);
}

function destellos(ctx: Contexto, o: { x: number; y: number; t0: number; n: number; fuerza?: number; lluvia?: boolean; tam?: number }): Coreografia {
  const { tono } = ctx.pedido.colores;
  const geo = estrella4();
  const mat = new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false });
  const im = new InstancedMesh(geo, mat, o.n);
  im.frustumCulled = false;
  const f = (o.fuerza ?? 1) * (ctx.movil ? 0.75 : 1);
  const tonos: Rgb[] = [tono, claro(tono, 0.45), [1, 1, 1], claro(tono, 0.2)];
  const ps = Array.from({ length: o.n }, (_, i) => {
    const a = (azar(i + 3) * 0.9 + 0.05) * Math.PI; // hacia arriba, abanico
    const v = (260 + azar(i + 9) * 420) * f;
    return {
      x0: o.lluvia ? azar(i + 1) * ctx.W : o.x, y0: o.lluvia ? -20 - azar(i + 2) * ctx.H * 0.3 : o.y,
      vx: o.lluvia ? (azar(i + 4) - 0.5) * 60 : Math.cos(a) * v, vy: o.lluvia ? -(60 + azar(i + 5) * 120) : Math.sin(a) * v,
      vz: (azar(i + 7) - 0.5) * 300, giro: (azar(i + 11) - 0.5) * 14, tam: (5 + azar(i + 13) * 11) * (ctx.movil ? 0.85 : 1) * (o.tam ?? 1),
      vida: o.lluvia ? 1.4 + azar(i + 17) * 0.8 : 0.75 + azar(i + 17) * 0.55, ret: azar(i + 19) * (o.lluvia ? 1.0 : 0.12),
    };
  });
  ps.forEach((p, i) => im.setColorAt(i, col(tonos[i % tonos.length]!)));
  const grav = o.lluvia ? 160 : 950;
  const m = new Matrix4(), q = new Quaternion(), e = new Vector3(0, 0, 1), pos = new Vector3(), esc = new Vector3();
  ctx.escena.add(im);
  let apagado = 1;
  const fin = o.t0 + Math.max(...ps.map((p) => p.ret + p.vida)) + 0.05;
  return {
    dur: fin,
    paso(t) {
      ps.forEach((p, i) => {
        const u = t - o.t0 - p.ret;
        const k = u / p.vida;
        const vivo = u > 0 && k < 1;
        const s = vivo ? p.tam * Math.pow(Math.sin(Math.PI * Math.min(1, k * 1.15)), 0.7) * apagado : 0;
        pos.set(p.x0 + p.vx * Math.max(0, u), -(p.y0) + p.vy * Math.max(0, u) - 0.5 * grav * Math.max(0, u) ** 2, p.vz * Math.max(0, u));
        q.setFromAxisAngle(e, p.giro * Math.max(0, u));
        esc.set(s, s, s);
        m.compose(pos, q, esc);
        im.setMatrixAt(i, m);
      });
      im.instanceMatrix.needsUpdate = true;
    },
    salida(k) { apagado = 1 - k; opacidad(im, 1 - k); },
  };
}

// ---------- zona del emblema ----------
function zonaEmblema(ctx: Contexto) {
  const e = ctx.pedido.anclas.emblema;
  if (ctx.pedido.emblema && e) return { x: e.x + e.w / 2, y: e.y + e.h / 2, s: Math.min(e.w, e.h) * 1.12, paso: false };
  // De paso (escena): grande, al centro alto, y se va hacia la cámara.
  const s = Math.min(ctx.W * 0.5, ctx.H * 0.42, 300);
  return { x: ctx.W / 2, y: Math.min(ctx.H * 0.45, ctx.H / 2), s, paso: true };
}

// ---------- 1 · ícono ----------
function coreoIcono(ctx: Contexto, orbita = false): Coreografia {
  const { tono, suave: sv, noche } = ctx.pedido.colores;
  const z = zonaEmblema(ctx);
  const raiz = new Group();
  raiz.position.copy(V(z.x, z.y));
  const cuerpo = new Group();
  raiz.add(cuerpo);
  const tamIcono = z.s * (orbita ? 0.56 : 0.86);
  const icono = icono3D(ctx.pedido.icono, tamIcono, plastico(tono, noche ? 0.55 : 0.8));
  cuerpo.add(icono);
  const luz = halo(z.s * (orbita ? 1.5 : 1.35), sv, noche ? 0.35 : 0.6);
  raiz.add(luz);
  const anillos: Group[] = [];
  if (orbita) {
    const matA = plastico(claro(tono, 0.25), 0.9);
    const matB = plastico(oscuro(sv, 0.05), 0.6);
    const matBola = plastico(noche ? [1, 1, 1] : oscuro(tono, 0.15), 0.9);
    [[1.2, 0.3, matA], [1.05, -0.85, matB]].forEach(([rx, ry, mat], i) => {
      const g = new Group();
      const r = z.s * (0.5 + i * 0.08);
      const t = new Mesh(new TorusGeometry(r, Math.max(1.2, z.s * 0.018), 10, 96), mat as Material);
      g.add(t);
      for (let b = 0; b < 2; b++) {
        const bola = new Mesh(geoEsf, matBola);
        bola.scale.setScalar(z.s * 0.045);
        const a = b * Math.PI + i;
        bola.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        g.add(bola);
      }
      g.userData.final = [rx as number, ry as number];
      anillos.push(g);
      raiz.add(g);
    });
  }
  ctx.escena.add(raiz);
  const T0 = orbita ? 0.15 : 0.05;
  const fin = { rotY: 0.5, rotX: -0.2, esc: 1 };
  let ultimo = { rotY: 0, y: 0, esc: 1 };
  return {
    dur: z.paso ? 1.35 : 1.9,
    paso(t) {
      if (z.paso) {
        // De paso: llega desde el fondo girando, se presenta y sigue hacia la cámara mientras se desvanece.
        const k1 = tramo(t, 0, 0.6), k2 = tramo(t, 0.8, 1.3);
        raiz.position.z = mezclaN(-z.s * 7, 0, sale5(k1)) + entraCurva(k2) * ctx.D * 0.55;
        cuerpo.rotation.set(mezclaN(0.8, -0.1, sale(k1)) - k2 * 0.3, (1 - sale5(k1)) * -Math.PI * 2.2 + 0.3 + k2 * 0.9, 0);
        opacidad(raiz, sale(tramo(t, 0, 0.25)) * (1 - entraCurva(k2)));
      } else {
        // Aterriza en su hueco: cae girando desde arriba y cerca de la cámara, rebota y se asienta inclinado.
        const k = tramo(t, T0, T0 + 1.0);
        const y = (1 - caer(k)) * z.s * 2.2;
        raiz.position.set(z.x, -z.y + y, (1 - sale(k)) * z.s * 3.5);
        const bamboleo = t > T0 + 1 ? Math.sin((t - T0 - 1) * 10) * 0.1 * Math.exp(-(t - T0 - 1) * 4) : 0;
        cuerpo.rotation.set(mezclaN(1.0, fin.rotX, sale(k)), mezclaN(-Math.PI * 2.6, fin.rotY, sale5(k)) + bamboleo, 0);
        const e = mezclaN(0.25, 1, rebota(tramo(t, T0, T0 + 0.7)));
        cuerpo.scale.setScalar(e);
        ultimo = { rotY: cuerpo.rotation.y, y, esc: e };
        opacidad(raiz, sale(tramo(t, T0, T0 + 0.2)));
      }
      luz.scale.setScalar(0.4 + 0.6 * sale(tramo(t, T0 + 0.5, T0 + 1.2)));
      anillos.forEach((g, i) => {
        const k = tramo(t, 0.05 + i * 0.1, 1.15 + i * 0.1);
        const [rx, ry] = g.userData.final as [number, number];
        g.scale.setScalar(mezclaN(2.8, 1, sale5(k)));
        g.rotation.set(rx * sale(k), ry * sale(k), (1 - Math.exp(-t * 2)) * (i ? -5 : 6) + i);
      });
    },
    salida(k) {
      if (z.paso) { opacidad(raiz, 1 - k); return; }
      cuerpo.rotation.y = ultimo.rotY + k * Math.PI * 1.4;
      cuerpo.scale.setScalar(ultimo.esc * (1 - k * 0.8));
      raiz.position.y = -z.y + ultimo.y + k * z.s * 0.8;
      anillos.forEach((g, i) => g.scale.setScalar(1 + k * (1.2 + i * 0.4)));
      opacidad(raiz, 1 - k);
    },
  };
}

// ---------- 3 · dígitos que caen y encajan ----------
function coreoDigitos(ctx: Contexto): Coreografia {
  const d = ctx.pedido.anclas.dato!;
  const { tono } = ctx.pedido.colores;
  const glifos = maquetar(ctx, d.texto, d.fuente, d.cx, d.cy, d.espaciado);
  const caida = Math.min(ctx.H * 0.6, d.tam * 4.5);
  const piezas = glifos.map((g, i) => {
    const { im } = letra3D(g, d.color, oscuro(tono, 0.1), d.tam * 0.2);
    const grupo = new Group();
    grupo.add(im);
    grupo.position.copy(V(g.cx, g.cy));
    ctx.escena.add(grupo);
    return { grupo, g, t0: 0.12 + i * 0.075, rx: (azar(i + 1) - 0.5) * 2.6, ry: (azar(i + 2) - 0.5) * 2.2, rz: (azar(i + 3) - 0.5) * 0.9, dx: (azar(i + 4) - 0.5) * d.tam * 1.6 };
  });
  const ultimo = piezas.at(-1)?.t0 ?? 0;
  const entrega = ultimo + 0.78;
  return {
    dur: entrega,
    entrega,
    paso(t) {
      for (const p of piezas) {
        const k = tramo(t, p.t0, p.t0 + 0.72);
        const y = (1 - caer(k)) * caida;
        p.grupo.position.set(p.g.cx + p.dx * (1 - sale(k)), -p.g.cy + y, (1 - sale(k)) * d.tam * 3);
        p.grupo.rotation.set(p.rx * (1 - sale5(k)), p.ry * (1 - sale5(k)), p.rz * (1 - sale5(k)));
        // al tocar el piso se aplasta tantito
        const golpe = Math.sin(Math.PI * tramo(k, 0.36, 0.6)) * 0.14;
        p.grupo.scale.set(1 + golpe * 0.5, 1 - golpe, 1);
        opacidad(p.grupo, sale(tramo(t, p.t0, p.t0 + 0.12)) * (1 - tramo(t, ctx.tE + 0.05, ctx.tE + 0.3)));
      }
    },
    salida(k) { for (const p of piezas) { p.grupo.position.y += k * 8; opacidad(p.grupo, (1 - k) * (ctx.tE < Infinity ? 0 : 1)); } },
  };
}

// ---------- 4 · flip: fichas que voltean barajando dígitos ----------
function coreoFlip(ctx: Contexto): Coreografia {
  const d = ctx.pedido.anclas.dato!;
  const { tono } = ctx.pedido.colores;
  const glifos = maquetar(ctx, d.texto, d.fuente, d.cx, d.cy, d.espaciado);
  const m = medirTexto(d.fuente);
  const met = m.measureText(d.texto);
  const asc = met.fontBoundingBoxAscent ?? met.actualBoundingBoxAscent;
  const desc = met.fontBoundingBoxDescent ?? met.actualBoundingBoxDescent;
  const s = Math.min(4, ctx.dpr * 1.5);
  const cache = new Map<string, Texture[]>();
  const piezas = glifos.map((g, i) => {
    const { im, mat } = letra3D(g, d.color, oscuro(tono, 0.05), d.tam * 0.16, 10);
    const llave = g.w.toFixed(1);
    let bar = cache.get(llave);
    if (!bar) {
      const w = g.w - Math.ceil((asc + desc) * 0.12) * 2;
      bar = [...'0123456789'].map((c) => texturaLetra(c, d.fuente, w, asc, desc, Math.ceil((asc + desc) * 0.12), s).tex);
      cache.set(llave, bar);
    }
    const grupo = new Group();
    grupo.add(im);
    grupo.position.copy(V(g.cx, g.cy));
    ctx.escena.add(grupo);
    return { grupo, mat, g, bar, t0: 0.15 + i * 0.065, digito: /\d/.test(d.texto.replace(/\s/g, '')[i] ?? '') };
  });
  const ultimo = piezas.at(-1)?.t0 ?? 0;
  const entrega = ultimo + 0.95;
  return {
    dur: entrega,
    entrega,
    paso(t) {
      piezas.forEach((p, i) => {
        const k = tramo(t, p.t0, p.t0 + 0.9);
        p.grupo.visible = t >= p.t0;
        p.grupo.rotation.x = -(1 - rebota(k, 1.1)) * Math.PI * 3;
        p.grupo.position.z = Math.sin(Math.PI * lim(k * 1.2)) * d.tam * 1.1;
        p.grupo.scale.setScalar(mezclaN(0.55, 1, sale(k)));
        const tex = p.digito && k < 0.72 ? p.bar[Math.floor(t * 24 + i * 3) % 10]! : p.g.tex;
        if (p.mat.alphaMap !== tex) p.mat.alphaMap = tex;
        opacidad(p.grupo, 1 - tramo(t, ctx.tE + 0.05, ctx.tE + 0.3));
      });
    },
    salida(k) { for (const p of piezas) opacidad(p.grupo, (1 - k) * (ctx.tE < Infinity ? 0 : 1)); },
  };
}

// ---------- 5 · partículas que forman el número o el ícono ----------
function muestrear(dibujar: (g: CanvasRenderingContext2D) => void, x0: number, y0: number, w: number, h: number, meta: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d', { willReadFrequently: true })!;
  dibujar(g);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  let llenos = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i]! > 128) llenos++;
  const paso = Math.max(1.5, Math.sqrt(llenos / meta));
  const out: [number, number][] = [];
  for (let y = paso / 2; y < c.height; y += paso) {
    for (let x = paso / 2; x < c.width; x += paso) {
      if (px[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3]! > 128) out.push([x0 + x, y0 + y]);
    }
  }
  return { puntos: out, paso };
}

function coreoParticulas(ctx: Contexto): Coreografia {
  const { tono, suave: sv, noche } = ctx.pedido.colores;
  const d = ctx.pedido.anclas.dato;
  const meta = ctx.movil ? 900 : 1500;
  let objetivo: { puntos: [number, number][]; paso: number };
  let paso = false;
  let entrega: number | undefined;
  if (d) {
    const m = medirTexto(d.fuente).measureText(d.texto);
    const w = m.width + d.espaciado * d.texto.length + 20, h = d.tam * 1.6;
    objetivo = muestrear((g) => {
      g.font = d.fuente; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${d.espaciado}px`;
      g.fillText(d.texto, w / 2, h / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    }, d.cx - w / 2, d.cy - h / 2, w, h, meta);
    entrega = 1.65;
  } else {
    const z = zonaEmblema(ctx);
    paso = z.paso;
    const s = z.s * (z.paso ? 1 : 0.95);
    objetivo = muestrear((g) => {
      g.scale(s / 24, s / 24);
      g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
      g.stroke(new Path2D(TRAZOS_3D[ctx.pedido.icono]));
    }, z.x - s / 2, z.y - s / 2, s, s, meta * (z.paso ? 1 : 0.5));
  }
  const n = objetivo.puntos.length;
  const xs = objetivo.puntos.map((p) => p[0]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const cx = (minX + maxX) / 2, cy = objetivo.puntos.reduce((a, p) => a + p[1], 0) / Math.max(1, n);
  const pos = new Float32Array(n * 3), desde = new Float32Array(n * 3), ret = new Float32Array(n), semilla = new Float32Array(n);
  const R = Math.max(ctx.W, ctx.H) * 0.55;
  objetivo.puntos.forEach(([x, y], i) => {
    pos.set([x, -y, 0], i * 3);
    const a = azar(i * 1.3) * Math.PI * 2, b = (azar(i * 2.1) - 0.5) * Math.PI;
    const r = R * (0.45 + azar(i * 3.7) * 0.7);
    desde.set([cx + Math.cos(a) * Math.cos(b) * r, -cy + Math.sin(b) * r * 0.8, Math.sin(a) * Math.cos(b) * r * 0.9], i * 3);
    ret[i] = 0.1 + ((x - minX) / Math.max(1, maxX - minX)) * 0.45 + azar(i * 5.3) * 0.18;
    semilla[i] = azar(i * 7.9);
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aDesde', new BufferAttribute(desde, 3));
  geo.setAttribute('aRet', new BufferAttribute(ret, 1));
  geo.setAttribute('aSemilla', new BufferAttribute(semilla, 1));
  const u = {
    uT: { value: 0 }, uOpacidad: { value: 1 }, uSalida: { value: 0 }, uD: { value: ctx.D },
    uTam: { value: objetivo.paso * 1.5 * ctx.dpr }, uCentro: { value: new Vector3(cx, -cy, 0) },
    uC1: { value: new Vector3(...tono) }, uC2: { value: new Vector3(...(noche ? claro(tono, 0.5) : oscuro(sv, 0.15))) },
  };
  const mat = new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: noche ? AdditiveBlending : NormalBlending,
    vertexShader: `
      attribute vec3 aDesde; attribute float aRet; attribute float aSemilla;
      uniform float uT, uSalida, uTam, uD; uniform vec3 uCentro;
      varying float vMez; varying float vE;
      void main() {
        float e = clamp((uT - aRet) / 0.95, 0.0, 1.0);
        e = 1.0 - pow(1.0 - e, 3.0);
        float rem = 1.0 - e;
        vec3 p = mix(aDesde, position, e);
        p.x += sin(aSemilla * 40.0 + uT * 4.0) * 60.0 * rem;
        p.y += cos(aSemilla * 30.0 + uT * 3.0) * 60.0 * rem;
        p += (position - uCentro) * uSalida * 1.4 + vec3(0.0, uSalida * 120.0 * (aSemilla - 0.3), uSalida * 500.0 * aSemilla);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uTam * (1.0 + rem * 1.4) * (uD / -mv.z);
        vMez = aSemilla; vE = e;
      }`,
    fragmentShader: `
      uniform vec3 uC1, uC2; uniform float uOpacidad;
      varying float vMez; varying float vE;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = dot(q, q);
        if (r > 1.0) discard;
        float a = smoothstep(1.0, 0.45, r);
        vec3 c = mix(uC1, uC2, vMez * vMez);
        c = mix(c, vec3(1.0), (1.0 - vE) * 0.4);
        gl_FragColor = vec4(c, a * uOpacidad * (0.35 + 0.65 * vE));
      }`,
  });
  const puntos = new Points(geo, mat);
  puntos.frustumCulled = false;
  ctx.escena.add(puntos);
  const dur = entrega ?? (paso ? 2.1 : 1.9);
  return {
    dur,
    entrega,
    paso(t) {
      u.uT.value = t;
      if (entrega !== undefined) {
        // se disuelven hacia afuera mientras el número real aparece
        const k = tramo(t, ctx.tE, ctx.tE + 0.4);
        u.uSalida.value = sale(k) * 0.25;
        u.uOpacidad.value = 1 - k;
      } else if (paso) {
        const k = tramo(t, 1.45, 2.1);
        u.uSalida.value = sale(k);
        u.uOpacidad.value = 1 - k;
      }
    },
    salida(k) { u.uSalida.value = Math.max(u.uSalida.value as number, sale(k)); u.uOpacidad.value = (u.uOpacidad.value as number) * (1 - k); },
  };
}

// ---------- 6 · monedas que caen y se apilan ----------
function coreoMonedas(ctx: Contexto): Coreografia {
  const { tono, noche } = ctx.pedido.colores;
  const a = ctx.pedido.anclas;
  const d = a.dato;
  const cx = d?.cx ?? ctx.W / 2, cy = d?.cy ?? ctx.H / 2;
  const tam = d?.tam ?? 64;
  const anchoTexto = d ? medirTexto(d.fuente).measureText(d.texto).width : tam * 2;
  const r = Math.max(14, Math.min(38, tam * 0.36));
  const h = r * 0.3;
  const oro = mezcla(tono, [0.98, 0.78, 0.25], noche ? 0.25 : 0.35);
  const matCara = plastico(claro(oro, 0.12), 0.95), matCanto = plastico(oscuro(oro, 0.18), 0.6);
  const geo = new CylinderGeometry(r, r, h, 40, 1);
  // pilas: con comparación, la anterior y la actual; sin ella, tres que crecen
  let alturas: number[];
  if (a.par && (a.par.actual > 0 || a.par.anterior > 0)) {
    const max = Math.max(a.par.actual, a.par.anterior, 1);
    alturas = [Math.round(3 + 9 * (a.par.anterior / max)), Math.round(3 + 9 * (a.par.actual / max))];
  } else alturas = [5, 8, 11];
  const sobra = (ctx.W - anchoTexto) / 2 - r * 1.4;
  const aLosLados = sobra > r * 2.6;
  const base = cy + tam * (aLosLados ? 0.5 : 1.15);
  const xs = aLosLados
    ? (alturas.length === 2 ? [cx - anchoTexto / 2 - r * 1.9, cx + anchoTexto / 2 + r * 1.9] : [cx - anchoTexto / 2 - r * 1.9, cx + anchoTexto / 2 + r * 1.9, cx + anchoTexto / 2 + r * 4.3])
    : alturas.map((_, i) => cx + (i - (alturas.length - 1) / 2) * r * 2.5);
  const pilas = alturas.map((n, s) => {
    const g = new Group();
    g.position.copy(V(Math.min(ctx.W - r * 1.2, Math.max(r * 1.2, xs[s]!)), base));
    g.rotation.x = 0.38;
    ctx.escena.add(g);
    const monedas = Array.from({ length: n }, (_, j) => {
      const m = new Mesh(geo, [matCanto, matCara, matCara]);
      g.add(m);
      return { m, t0: 0.12 + s * 0.14 + j * 0.055, y: (j + 0.5) * h * 1.06, giro: signo(j + s * 7) * (2 + azar(j + s) * 2) * Math.PI, dx: (azar(j * 3 + s) - 0.5) * r * 0.25 };
    });
    return { g, monedas };
  });
  const fin = Math.max(...pilas.flatMap((p) => p.monedas.map((m) => m.t0))) + 0.6;
  return {
    dur: fin,
    paso(t) {
      for (const p of pilas) {
        for (const m of p.monedas) {
          const k = tramo(t, m.t0, m.t0 + 0.5);
          m.m.visible = t >= m.t0;
          m.m.position.set(m.dx * (1 - sale(k)) + m.dx * 0.15, m.y + (1 - caer(k)) * ctx.H * 0.55, 0);
          m.m.rotation.set(m.giro * (1 - sale(k)), 0, (1 - sale(k)) * 0.6);
        }
      }
    },
    salida(k) {
      pilas.forEach((p, s) => p.monedas.forEach((m, j) => {
        m.m.position.y += k * (40 + j * 9);
        m.m.position.x += k * (j - p.monedas.length / 2) * 4 * (s ? 1 : -1);
        m.m.rotation.x += k * 0.4 * (j % 2 ? 1 : -1);
      }));
      for (const p of pilas) opacidad(p.g, 1 - k);
    },
  };
}

// ---------- 7 y 8 · columnas / barras 3D con paneo de cámara ----------
function coreoBloques(ctx: Contexto, vertical: boolean): Coreografia {
  const a = ctx.pedido.anclas;
  const set = (vertical ? a.verticales : a.horizontales)!;
  const geo = new BoxGeometry(1, 1, 1);
  geo.translate(vertical ? 0 : 0.5, vertical ? 0.5 : 0, -0.5);
  const x0 = Math.min(...set.cajas.map((c) => c.x)), x1 = Math.max(...set.cajas.map((c) => c.x + c.w));
  const y0 = Math.min(...set.cajas.map((c) => c.y)), y1 = Math.max(...set.cajas.map((c) => c.y + c.h));
  const ccx = (x0 + x1) / 2, ccy = (y0 + y1) / 2;
  const bloques = set.cajas.map((c, i) => {
    const m = new Mesh(geo, plastico(set.colores[i] ?? ctx.pedido.colores.tono, i === set.prota ? 0.95 : 0.55));
    m.position.copy(vertical ? V(c.x + c.w / 2, c.y + c.h) : V(c.x, c.y + c.h / 2));
    ctx.escena.add(m);
    return { m, c, t0: 0.1 + i * (vertical ? 0.06 : 0.07) };
  });
  const grueso = (c: { w: number; h: number }) => (vertical ? c.w : c.h) * 0.9;
  const ultimo = bloques.at(-1)?.t0 ?? 0;
  const entrega = Math.max(1.6, ultimo + 0.85);
  const giro = vertical ? 1 : -1;
  return {
    dur: entrega,
    entrega,
    paso(t) {
      const k = suave(tramo(t, 0, entrega - 0.05));
      mirar(ctx, mezclaN(ccx, ctx.W / 2, k), mezclaN(ccy, ctx.H / 2, k), mezclaN(0.62 * giro, 0, k), mezclaN(vertical ? 0.36 : 0.42, 0, k), mezclaN(0.66, 1, k), mezclaN(-0.06 * giro, 0, k));
      const plano = suave(tramo(t, entrega - 0.4, entrega - 0.02));
      for (const b of bloques) {
        const e = rebota(tramo(t, b.t0, b.t0 + 0.7), 1.5);
        const z = mezclaN(grueso(b.c), 1.5, plano);
        if (vertical) b.m.scale.set(b.c.w, Math.max(0.01, b.c.h * e), z);
        else b.m.scale.set(Math.max(0.01, b.c.w * e), b.c.h, z);
        b.m.visible = t >= b.t0;
      }
      if (ctx.tE < Infinity) for (const b of bloques) opacidad(b.m, 1 - tramo(t, ctx.tE + 0.08, ctx.tE + 0.3));
    },
    salida(k) {
      if (ctx.tE < Infinity) return;
      for (const b of bloques) { if (vertical) b.m.scale.y *= 1 - k; else b.m.scale.x *= 1 - k; opacidad(b.m, 1 - k); }
    },
  };
}

// ---------- 9 · cinta 3D que se dibuja ----------
function coreoCinta(ctx: Contexto): Coreografia {
  const { tono, suave: sv, noche } = ctx.pedido.colores;
  const a = ctx.pedido.anclas;
  const sobreLinea = Boolean(a.linea && a.linea.puntos.length > 3);
  const N = 240;
  let p3: Vector3[], p2: Vector3[];
  let ancho3: number, ancho2: number;
  if (sobreLinea) {
    const pts = a.linea!.puntos;
    const plano = new CatmullRomCurve3(pts.map(([x, y]) => V(x, y)), false, 'centripetal').getSpacedPoints(N - 1);
    p2 = plano;
    p3 = plano.map((p, i) => { const s = i / (N - 1); return new Vector3(p.x, p.y + Math.sin(s * Math.PI) * 40, Math.sin(s * Math.PI * 3 + 0.6) * 170); });
    ancho3 = 20;
    ancho2 = a.linea!.grosor;
  } else {
    const t = a.titulo;
    const cx = t ? t.x + t.w / 2 : ctx.W / 2, cy = t ? t.y + t.h / 2 : ctx.H * 0.3;
    const R = Math.min(ctx.W * 0.42, 440);
    const ctl = [
      [-0.12 * ctx.W, ctx.H * 0.85, -250], [ctx.W * 0.18, ctx.H * 0.6, 160], [cx - R * 0.75, cy + R * 0.3, 320], [cx - R * 0.1, cy - R * 0.38, 60],
      [cx + R * 0.65, cy + R * 0.05, -240], [ctx.W * 0.86, ctx.H * 0.28, 120], [ctx.W * 1.12, ctx.H * 0.06, -80],
    ];
    p3 = new CatmullRomCurve3(ctl.map(([x, y, z]) => V(x!, y!, z!)), false, 'centripetal').getSpacedPoints(N - 1);
    p2 = p3;
    ancho3 = ancho2 = ctx.movil ? 11 : 15;
  }
  const pos = new Float32Array(N * 2 * 3), plan = new Float32Array(N * 2 * 3), nor = new Float32Array(N * 2 * 3), sS = new Float32Array(N * 2), lado = new Float32Array(N * 2);
  const z = new Vector3(0, 0, 1), tan = new Vector3(), lad = new Vector3(), n = new Vector3(), tan2 = new Vector3(), lad2 = new Vector3();
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1);
    tan.subVectors(p3[Math.min(N - 1, i + 1)]!, p3[Math.max(0, i - 1)]!).normalize();
    lad.crossVectors(tan, z).normalize();
    lad.applyAxisAngle(tan, Math.sin(s * Math.PI * 2) * 1.2);
    n.crossVectors(tan, lad).normalize();
    tan2.subVectors(p2[Math.min(N - 1, i + 1)]!, p2[Math.max(0, i - 1)]!).normalize();
    lad2.crossVectors(tan2, z).normalize();
    for (const k of [0, 1]) {
      const sg = k ? 1 : -1, j = i * 2 + k;
      pos.set([p3[i]!.x + lad.x * sg * ancho3 / 2, p3[i]!.y + lad.y * sg * ancho3 / 2, p3[i]!.z + lad.z * sg * ancho3 / 2], j * 3);
      plan.set([p2[i]!.x + lad2.x * sg * ancho2 / 2, p2[i]!.y + lad2.y * sg * ancho2 / 2, 0], j * 3);
      nor.set([n.x, n.y, n.z], j * 3);
      sS[j] = s;
      lado[j] = sg;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < N - 1; i++) { const a0 = i * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aPlano', new BufferAttribute(plan, 3));
  geo.setAttribute('aNormal', new BufferAttribute(nor, 3));
  geo.setAttribute('aS', new BufferAttribute(sS, 1));
  geo.setAttribute('aLado', new BufferAttribute(lado, 1));
  geo.setIndex(idx);
  const u = {
    uCabeza: { value: 0 }, uCola: { value: 0 }, uPlano: { value: 0 }, uOpacidad: { value: 1 },
    uC1: { value: new Vector3(...(noche ? claro(tono, 0.15) : tono)) }, uC2: { value: new Vector3(...(noche ? claro(sv, 0.3) : mezcla(tono, sv, 0.55))) },
  };
  const mat = new ShaderMaterial({
    uniforms: u, transparent: true, side: DoubleSide, depthWrite: false,
    vertexShader: `
      attribute vec3 aPlano; attribute vec3 aNormal; attribute float aS; attribute float aLado;
      uniform float uPlano; varying float vS; varying float vLado; varying float vLuz;
      void main() {
        vec3 p = mix(position, aPlano, uPlano);
        vec3 n = normalize(mix(aNormal, vec3(0.0, 0.0, 1.0), uPlano));
        vLuz = abs(dot(n, normalize(vec3(-0.4, 0.6, 0.7))));
        vS = aS; vLado = aLado;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uCabeza, uCola, uOpacidad, uPlano; uniform vec3 uC1, uC2;
      varying float vS; varying float vLado; varying float vLuz;
      void main() {
        if (vS > uCabeza || vS < uCola) discard;
        vec3 c = mix(uC1, uC2, vS);
        c *= mix(0.62 + 0.5 * vLuz, 1.0, uPlano);
        c += vec3(1.0) * smoothstep(uCabeza - 0.05, uCabeza, vS) * 0.35 * (1.0 - uPlano);
        float orilla = mix(smoothstep(1.0, 0.7, abs(vLado)), 1.0, uPlano);
        gl_FragColor = vec4(c, uOpacidad * orilla);
      }`,
  });
  const cinta = new Mesh(geo, mat);
  cinta.frustumCulled = false;
  ctx.escena.add(cinta);
  // un ✦ viaja en la punta
  const punta = new Mesh(estrella4(1, 0.24), new MeshBasicMaterial({ color: col(noche ? [1, 1, 1] : oscuro(tono, 0.05)), transparent: true, side: DoubleSide, depthWrite: false }));
  punta.frustumCulled = false;
  ctx.escena.add(punta);
  const bx = p2.map((p) => p.x), by = p2.map((p) => -p.y);
  const ccx = (Math.min(...bx) + Math.max(...bx)) / 2, ccy = (Math.min(...by) + Math.max(...by)) / 2;
  const entrega = sobreLinea ? 1.65 : undefined;
  return {
    dur: entrega ?? 1.25,
    entrega,
    paso(t) {
      const cab = sale(tramo(t, 0.08, sobreLinea ? 1.15 : 0.8));
      u.uCabeza.value = cab;
      if (sobreLinea) {
        const k = suave(tramo(t, 0, 1.6));
        mirar(ctx, mezclaN(ccx, ctx.W / 2, k), mezclaN(ccy, ctx.H / 2, k), mezclaN(0.5, 0, k), mezclaN(-0.3, 0, k), mezclaN(0.72, 1, k));
        u.uPlano.value = suave(tramo(t, 1.1, 1.58));
        u.uOpacidad.value = 1 - tramo(t, ctx.tE + 0.05, ctx.tE + 0.35);
      } else {
        u.uCola.value = suave(tramo(t, 0.32, 1.2));
        mirar(ctx, ctx.W / 2, ctx.H / 2, mezclaN(0.18, -0.05, suave(tramo(t, 0, 1.7))), 0, 1);
      }
      const i = Math.min(N - 1, Math.round(cab * (N - 1)));
      const p = (u.uPlano.value as number) > 0 ? p3[i]!.clone().lerp(p2[i]!, u.uPlano.value as number) : p3[i]!;
      punta.position.copy(p);
      punta.rotation.z = t * 6;
      const vis = cab > 0.01 && cab < 0.995 ? 1 : 0;
      punta.scale.setScalar((ctx.movil ? 9 : 13) * vis);
    },
    salida(k) { u.uOpacidad.value = (u.uOpacidad.value as number) * (1 - k); u.uCola.value = Math.max(u.uCola.value as number, sale(k)); punta.visible = false; },
  };
}

// ---------- 10 · vidrio: láminas inclinadas que llegan desde el fondo ----------
function coreoVidrio(ctx: Contexto): Coreografia {
  const { tono, suave: sv, noche } = ctx.pedido.colores;
  const lugares: [number, number][] = ctx.movil
    ? [[0.12, 0.16], [0.9, 0.3], [0.08, 0.66], [0.88, 0.86]]
    : [[0.1, 0.2], [0.9, 0.14], [0.06, 0.68], [0.93, 0.6], [0.3, 0.94], [0.74, 0.9]];
  const base = Math.min(ctx.W, ctx.H);
  const laminas = lugares.map(([fx, fy], i) => {
    const w = base * (ctx.movil ? 0.42 : 0.3) * (0.75 + azar(i + 1) * 0.6), h = w * (0.55 + azar(i + 2) * 0.35);
    const u = {
      uTam: { value: new Vector2(w, h) }, uOpacidad: { value: 1 }, uBrillo: { value: -1 },
      uC1: { value: new Vector3(...(noche ? claro(tono, 0.35) : [1, 1, 1])) }, uC2: { value: new Vector3(...(noche ? tono : mezcla(sv, tono, 0.35))) },
      uFuerza: { value: noche ? 0.22 : 0.42 },
    };
    const mat = new ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec2 uTam; uniform float uOpacidad, uBrillo, uFuerza; uniform vec3 uC1, uC2; varying vec2 vUv;
        float sd(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
        void main() {
          vec2 p = (vUv - 0.5) * uTam;
          float r = min(uTam.x, uTam.y) * 0.16;
          float d = sd(p, uTam * 0.5, r);
          float aa = fwidth(d) * 1.2;
          float a = 1.0 - smoothstep(-aa, aa, d);
          float g = clamp(vUv.x * 0.5 + (1.0 - vUv.y) * 0.5, 0.0, 1.0);
          vec3 c = mix(uC1, uC2, g);
          float interior = smoothstep(0.0, -r * 1.2, d);
          float alfa = uFuerza * mix(0.95, 0.38, g) * mix(1.35, 1.0, interior);
          float banda = exp(-pow((vUv.x + (1.0 - vUv.y)) - uBrillo * 2.6 + 0.3, 2.0) * 30.0);
          c = mix(c, vec3(1.0), banda * 0.8);
          gl_FragColor = vec4(c, a * uOpacidad * (alfa + banda * 0.35));
        }`,
    });
    const m = new Mesh(new PlaneGeometry(w, h), mat);
    m.frustumCulled = false;
    const fin = { x: fx * ctx.W, y: fy * ctx.H, z: -(140 + azar(i + 3) * 320), rx: -0.25 - azar(i + 4) * 0.35, ry: (fx < 0.5 ? 1 : -1) * (0.35 + azar(i + 5) * 0.4), rz: (azar(i + 6) - 0.5) * 0.4 };
    ctx.escena.add(m);
    return { m, u, fin, t0: 0.05 + i * 0.08, giro: signo(i + 9) * Math.PI * (0.6 + azar(i + 7) * 0.6) };
  });
  const ultimo = laminas.at(-1)!.t0;
  let k0 = 0;
  return {
    dur: ultimo + 1.25,
    paso(t) {
      for (const l of laminas) {
        const k = tramo(t, l.t0, l.t0 + 1.0);
        const e = sale5(k);
        const desdeX = mezclaN(ctx.W / 2, l.fin.x, 0.4);
        l.m.position.set(mezclaN(desdeX, l.fin.x, e), -mezclaN(ctx.H / 2, l.fin.y, e), mezclaN(ctx.D * 0.8, l.fin.z, e));
        l.m.rotation.set(l.fin.rx + l.giro * 0.4 * (1 - e), l.fin.ry + l.giro * (1 - e), l.fin.rz + (1 - e) * 0.8);
        l.u.uOpacidad.value = sale(tramo(t, l.t0, l.t0 + 0.35));
        l.u.uBrillo.value = mezclaN(-0.3, 1.3, tramo(t, l.t0 + 0.35, l.t0 + 1.2));
      }
    },
    salida(k) {
      k0 = k;
      for (const l of laminas) {
        l.m.position.z = l.fin.z - k0 * 1400;
        l.m.rotation.y = l.fin.ry - l.giro * 0.5 * k0;
        l.u.uOpacidad.value = 1 - k0;
      }
    },
  };
}

// ---------- 11 · destellos como protagonista ----------
function coreoDestellos(ctx: Contexto): Coreografia {
  const a = ctx.pedido.anclas;
  const f = a.foco ?? (a.titulo ? { x: a.titulo.x + a.titulo.w / 2, y: a.titulo.y + a.titulo.h } : { x: ctx.W / 2, y: ctx.H * 0.4 });
  return juntas(
    destellos(ctx, { x: f.x, y: f.y, t0: 0.25, n: ctx.movil ? 26 : 38, fuerza: 1.15, tam: 1.7 }),
    destellos(ctx, { x: f.x, y: f.y, t0: 0.8, n: ctx.movil ? 16 : 24, fuerza: 0.85, tam: 1.4 }),
    destellos(ctx, { x: 0, y: 0, t0: 0.05, n: ctx.movil ? 18 : 30, lluvia: true, tam: 1.5 }),
  );
}

// ---------- elección con respaldo (si falta el ancla que pide) ----------
export function crearCoreo(ctx: Contexto): Coreografia {
  const a = ctx.pedido.anclas;
  const c = coreoEfectivo(ctx.pedido.coreo, { dato: Boolean(a.dato), verticales: Boolean(a.verticales?.cajas.length), horizontales: Boolean(a.horizontales?.cajas.length) });
  ctx.pedido = { ...ctx.pedido, coreo: c };
  deFrente(ctx);
  let principal: Coreografia;
  switch (c) {
    case 'icono': principal = coreoIcono(ctx); break;
    case 'orbita': principal = coreoIcono(ctx, true); break;
    case 'digitos': principal = coreoDigitos(ctx); break;
    case 'flip': principal = coreoFlip(ctx); break;
    case 'particulas': principal = coreoParticulas(ctx); break;
    case 'monedas': principal = coreoMonedas(ctx); break;
    case 'columnas': principal = coreoBloques(ctx, true); break;
    case 'barras': principal = coreoBloques(ctx, false); break;
    case 'cinta': principal = coreoCinta(ctx); break;
    case 'vidrio': principal = coreoVidrio(ctx); break;
    case 'destellos': principal = coreoDestellos(ctx); break;
  }
  if (ctx.pedido.remate && a.foco && c !== 'destellos') {
    const t0 = (principal.entrega ?? principal.dur) - 0.15;
    return juntas(principal, destellos(ctx, { x: a.foco.x, y: a.foco.y, t0, n: ctx.movil ? 16 : 24, fuerza: 0.75 }));
  }
  return principal;
}

