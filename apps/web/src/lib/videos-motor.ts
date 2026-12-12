// Motor de los "mini videos" del carril (v8, Eddy: "anímalos con Three.js, como código que hace los motion graphics").
// Cada pantalla es una escena Three.js de 1600×900 unidades (cámara ortográfica) hecha de piezas vivas:
//   · Caja: rectángulo/círculo/contorno redondeado dibujado con distancia (SDF): orillas nítidas a cualquier tamaño,
//     se estira sin deformar las esquinas (barras que crecen, tarjetas que se aplastan al aterrizar).
//   · Etiqueta: texto con la letra de la marca, dibujado UNA vez a alta resolución (mapa de cobertura con mipmaps) y
//     pintado de un solo tono por shader (regla de Eddy: un color por texto). Se puede "escribir sola" (corte por letra).
//   · Rodillo: dígitos que giran como contador (el total de la semana).
// Sin gestión de color de Three: todo valor de color es el sRGB del token tal cual (igual que el CSS).
import * as THREE from "three";

export const ANCHO = 1600;
export const ALTO = 900;
/** densidad de los mapas de texto (px por unidad): 1600 u → 2560 px, de sobra para la pantalla 2x del diálogo */
const DENS = 1.6;
const LETRA = "'Geist Variable', 'Geist', sans-serif";
/** letra de títulos de la marca (--letra-titulo): la pregunta grande y los números protagonistas */
export const TITULO = "'Bricolage Grotesque Variable', 'Geist Variable', sans-serif";

export type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => {
  const h = hex.trim().replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
/** mezcla a → b (k = cuánto de b) */
export const mezcla = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// ---------- tiempo ----------
export const lim = (x: number) => Math.min(1, Math.max(0, x));
export const tramo = (t: number, a: number, b: number) => lim((t - a) / (b - a));
export const sale = (x: number) => 1 - Math.pow(1 - x, 3);
export const suave = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const rebota = (x: number) => {
  if (x <= 0) return 0;
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// ---------- materiales ----------
const VS = `
uniform vec2 uTam;
uniform float uPad;
varying vec2 vP;
varying vec2 vUv;
void main() {
  vUv = uv;
  vP = (uv - 0.5) * (uTam + 2.0 * uPad);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FS_CAJA = `
uniform vec2 uTam;
uniform float uRadio;
uniform float uBorde;
uniform float uSuave;
uniform vec3 uColor;
uniform float uOpacidad;
uniform float uCapa;
varying vec2 vP;
float sd(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  float r = min(uRadio, min(uTam.x, uTam.y) * 0.5);
  float d = sd(vP, uTam * 0.5, r);
  float aa = max(fwidth(d) * 0.75, uSuave);
  float a = 1.0 - smoothstep(-aa, aa, d);
  if (uBorde > 0.0) a *= smoothstep(-aa, aa, d + uBorde);
  a *= uOpacidad * uCapa;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor, a);
}`;

const FS_TEXTO = `
uniform sampler2D uMapa;
uniform vec3 uColor;
uniform float uOpacidad;
uniform float uCapa;
uniform float uCorte;
uniform vec4 uUV;
uniform float uFade;
varying vec2 vUv;
void main() {
  if (vUv.x > uCorte) discard;
  float c = texture2D(uMapa, uUV.xy + vUv * uUV.zw).g;
  float a = c * uOpacidad * uCapa;
  if (uFade > 0.0) a *= smoothstep(0.0, uFade, vUv.y) * smoothstep(0.0, uFade, 1.0 - vUv.y);
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor, a);
}`;

const FS_LISO = `
uniform vec3 uColor;
uniform float uOpacidad;
uniform float uCapa;
void main() { gl_FragColor = vec4(uColor, uOpacidad * uCapa); }`;

const plano = new THREE.PlaneGeometry(1, 1);
const ESQ = { depthTest: false, depthWrite: false, transparent: true };
let orden = 0;

/** pieza base: mesh con uniforms vivos */
export class Pieza {
  mesh: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
  constructor(mat: THREE.ShaderMaterial, geo: THREE.BufferGeometry = plano) {
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = orden++;
    this.u = mat.uniforms;
  }
  protected lleno = true;
  set opacidad(o: number) { this.u.uOpacidad!.value = o; this.mesh.visible = o > 0.002 && this.lleno; }
  set color(c: Rgb) { (this.u.uColor!.value as THREE.Vector3).set(c[0], c[1], c[2]); }
}

/** rectángulo / círculo / contorno redondeado. x, y = centro (unidades de diseño, y hacia abajo) */
export class Caja extends Pieza {
  private pad = 3;
  constructor(padre: THREE.Object3D, o: { w: number; h: number; r?: number; color: Rgb; borde?: number; suave?: number; x?: number; y?: number; opacidad?: number }) {
    super(
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS_CAJA,
        ...ESQ,
        uniforms: {
          uTam: { value: new THREE.Vector2(o.w, o.h) },
          uPad: { value: 0 },
          uRadio: { value: o.r ?? 0 },
          uBorde: { value: o.borde ?? 0 },
          uSuave: { value: o.suave ?? 0 },
          uColor: { value: new THREE.Vector3(...o.color) },
          uOpacidad: { value: o.opacidad ?? 1 },
          uCapa: { value: 1 },
        },
      }),
    );
    this.pad = 3 + (o.suave ?? 0) * 2;
    this.u.uPad!.value = this.pad;
    this.tam(o.w, o.h);
    this.mesh.position.set(o.x ?? 0, -(o.y ?? 0), 0);
    padre.add(this.mesh);
  }
  tam(w: number, h: number) {
    this.lleno = w > 0.5 && h > 0.5;
    this.mesh.visible = this.lleno && (this.u.uOpacidad!.value as number) > 0.002;
    (this.u.uTam!.value as THREE.Vector2).set(Math.max(0, w), Math.max(0, h));
    this.mesh.scale.set(Math.max(0, w) + 2 * this.pad, Math.max(0, h) + 2 * this.pad, 1);
    return this;
  }
  en(x: number, y: number) { this.mesh.position.set(x, -y, 0); return this; }
  /** segmento con puntas redondas de (x1,y1) a (x2,y2) */
  segmento(x1: number, y1: number, x2: number, y2: number, g: number) {
    const dx = x2 - x1, dy = y2 - y1;
    const l = Math.hypot(dx, dy);
    this.tam(l + g, g);
    this.u.uRadio!.value = g / 2;
    this.mesh.position.set((x1 + x2) / 2, -(y1 + y2) / 2, 0);
    this.mesh.rotation.z = -Math.atan2(dy, dx);
    return this;
  }
}

/** figura libre (campana): geometría de Three con color liso (el MSAA del render-target le da orillas suaves) */
export class Figura extends Pieza {
  constructor(padre: THREE.Object3D, geo: THREE.BufferGeometry, color: Rgb) {
    super(
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS_LISO,
        ...ESQ,
        side: THREE.DoubleSide,
        uniforms: { uTam: { value: new THREE.Vector2(1, 1) }, uPad: { value: 0 }, uColor: { value: new THREE.Vector3(...color) }, uOpacidad: { value: 1 }, uCapa: { value: 1 } },
      }),
      geo,
    );
    padre.add(this.mesh);
  }
}

function lienzoTexto(lineas: string[], tam: number, peso: number, anchoCelda?: number, letra = LETRA) {
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const fuente = `${peso} ${tam * DENS}px ${letra}`;
  ctx.font = fuente;
  const w = anchoCelda ? anchoCelda * DENS : Math.max(...lineas.map((l) => ctx.measureText(l).width));
  const alto = tam * 1.3 * DENS;
  c.width = Math.ceil(w + 8);
  c.height = Math.ceil(alto * lineas.length);
  // cobertura: blanco sobre negro (el canal verde es cuánto tapa la letra; el color lo pone el shader)
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.font = fuente;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.textAlign = anchoCelda ? "center" : "left";
  lineas.forEach((l, i) => ctx.fillText(l, anchoCelda ? c.width / 2 : 4, alto * (i + 0.5) + tam * 0.04 * DENS));
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  return { tex, w: c.width / DENS, h: c.height / DENS };
}

function materialTexto(tex: THREE.Texture, color: Rgb) {
  return new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS_TEXTO,
    ...ESQ,
    uniforms: {
      uTam: { value: new THREE.Vector2(1, 1) },
      uPad: { value: 0 },
      uMapa: { value: tex },
      uColor: { value: new THREE.Vector3(...color) },
      uOpacidad: { value: 1 },
      uCapa: { value: 1 },
      uCorte: { value: 1 },
      uUV: { value: new THREE.Vector4(0, 0, 1, 1) },
      uFade: { value: 0 },
    },
  });
}

/** texto de un solo tono. (x, y) = punto de anclaje según `alinea`, y = centro vertical de la línea */
export class Etiqueta extends Pieza {
  ancho: number;
  alto: number;
  private cortes: number[];
  private texto: string;
  constructor(padre: THREE.Object3D, texto: string, o: { x: number; y: number; tam: number; peso?: number; color: Rgb; alinea?: "izq" | "centro" | "der"; letra?: string }) {
    const peso = o.peso ?? 680;
    const { tex, w, h } = lienzoTexto([texto], o.tam, peso, undefined, o.letra);
    super(materialTexto(tex, o.color));
    this.texto = texto;
    this.ancho = w;
    this.alto = h;
    // dónde termina cada letra (para "escribirse sola" letra por letra)
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = `${peso} ${o.tam * DENS}px ${o.letra ?? LETRA}`;
    this.cortes = [...texto].map((_, i) => (4 + ctx.measureText([...texto].slice(0, i + 1).join("")).width) / (w * DENS));
    this.mesh.scale.set(w, h, 1);
    // el plano va anclado a su orilla izquierda dentro de un grupo, así el corte y la escala salen del lugar correcto
    const x = o.alinea === "centro" ? o.x - w / 2 : o.alinea === "der" ? o.x - w : o.x;
    this.mesh.position.set(x + w / 2, -o.y, 0);
    padre.add(this.mesh);
  }
  /** cuánto del texto se ve (0..1), por letras completas; devuelve la x (diseño) donde va el cursor */
  escribe(p: number) {
    const n = Math.round([...this.texto].length * lim(p));
    const c = n === 0 ? 0 : this.cortes[n - 1]!;
    this.u.uCorte!.value = n >= this.cortes.length ? 1 : c;
    return this.mesh.position.x - this.ancho / 2 + c * this.ancho;
  }
}

/** contador de rodillos: cada dígito es una tira 0–9 que gira hasta su número, recortada a su ventana
 *  (corte limpio, sin desvanecidos: un solo tono por texto) */
export class Rodillo {
  grupo = new THREE.Group();
  private cols: { pieza: Pieza; final: number; vueltas: number }[] = [];
  ancho = 0;
  constructor(padre: THREE.Object3D, texto: string, o: { x: number; y: number; tam: number; peso: number; color: Rgb; letra?: string }) {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = `${o.peso} ${o.tam * DENS}px ${o.letra ?? LETRA}`;
    const celda = Math.max(...[..."0123456789"].map((d) => ctx.measureText(d).width)) / DENS + 2;
    const tira = lienzoTexto([..."0123456789"], o.tam, o.peso, celda, o.letra);
    tira.tex.wrapT = THREE.RepeatWrapping;
    const altoCelda = tira.h / 10;
    let x = o.x;
    let i = 0;
    for (const ch of texto) {
      if (/\d/.test(ch)) {
        const mat = materialTexto(tira.tex, o.color);
        (mat.uniforms.uUV!.value as THREE.Vector4).set(0, 0, 1, 0.1);
        const p = new Pieza(mat);
        p.mesh.scale.set(tira.w, altoCelda, 1);
        p.mesh.position.set(x + tira.w / 2, -o.y, 0);
        this.grupo.add(p.mesh);
        this.cols.push({ pieza: p, final: Number(ch), vueltas: 1 });
        x += tira.w * 0.92;
        i++;
      } else {
        const e = new Etiqueta(this.grupo, ch, { x, y: o.y, tam: o.tam, peso: o.peso, color: o.color, letra: o.letra });
        x += e.ancho - 6;
      }
    }
    this.ancho = x - o.x;
    padre.add(this.grupo);
  }
  /** p: 0 → todos en 0; 1 → el número final. Escalonado de izquierda a derecha */
  gira(p: number) {
    const n = this.cols.length;
    this.cols.forEach((c, i) => {
      const a = (i / Math.max(1, n - 1)) * 0.5;
      const q = suave(tramo(p, a, a + 0.5));
      const v = q * (c.vueltas * 10 + c.final);
      (c.pieza.u.uUV!.value as THREE.Vector4).y = 1 - ((v % 10) + 1) / 10;
    });
  }
}

/** opacidad (y desplazamiento opcional) de una capa entera; las capas se multiplican con las de sus padres
 *  (se aplica todo junto al final del cuadro con aplicarCapas) */
export function capa(g: THREE.Object3D, o: number, dy?: number) {
  if (dy !== undefined) g.position.y = dy;
  g.userData.capa = o;
  g.visible = o > 0.002;
}
export function aplicarCapas(raiz: THREE.Object3D, o = 1) {
  const propia = o * ((raiz.userData.capa as number | undefined) ?? 1);
  const u = ((raiz as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms;
  if (u?.uCapa) u.uCapa.value = propia;
  for (const h of raiz.children) aplicarCapas(h, propia);
}

export interface Video {
  escena: THREE.Scene;
  camara: THREE.Camera;
  /** pone la escena en el momento t ∈ [0,1) de su bucle */
  poner(t: number): void;
}

/** distancia de la cámara al plano z = 0 (más corta = más perspectiva en las tarjetas que giran) */
const DIST = 2000;
export function nuevaEscena() {
  const escena = new THREE.Scene();
  escena.matrixWorldAutoUpdate = true;
  // v10 (motion graphics): cámara con perspectiva encuadrada para que el plano z = 0 mida exactamente 1600×900
  // (lo plano se ve igual que antes, 1:1), pero las tarjetas que giran o vuelan hacia la cámara tienen profundidad real.
  // y hacia abajo en el diseño → las piezas viven en y negativa
  const camara = new THREE.PerspectiveCamera((2 * Math.atan(ALTO / 2 / DIST) * 180) / Math.PI, ANCHO / ALTO, 10, 10000);
  camara.position.set(ANCHO / 2, -ALTO / 2, DIST);
  camara.lookAt(ANCHO / 2, -ALTO / 2, 0);
  camara.updateMatrixWorld();
  return { escena, camara };
}

/** renderer propio sobre un lienzo (diálogo ampliado / cuadros quietos) */
export function crearRenderer(lienzo?: HTMLCanvasElement) {
  const r = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: false, powerPreference: "high-performance" });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  return r;
}
