// v8: el carril curvo, ahora con Three.js (se carga solo cuando la sección se acerca: import dinámico desde carril.ts).
// Misma geometría y shader del carril de v5–v7 (planos 16:9 subdivididos, z = -0.15·x², deriva vertical, sombra suave,
// orillas redondeadas con antialias), pero cada pantalla ya no es un dibujo 2D subido como textura: es una escena
// Three.js viva (videos-escenas.ts) que se pinta cada cuadro en su render-target con MSAA.
//   · la del CENTRO: render-target del tamaño exacto que ocupa en pantalla (letra 1:1, nítida).
//   · las de los lados: render-target más chico con mipmaps (limpias al encogerse con la curva).
// Solo se pintan las que se ven. Todas corren su bucle siempre (cada una con su desfase). Un solo bucle (gsap.ticker),
// pausado si el carril no se ve o si el diálogo ampliado está abierto.
import * as THREE from "three";
import gsap from "gsap";
import { crearVideos, DURACION, QUIETO, type Pantalla } from "./videos-escenas";
import { crearRenderer, type Video } from "./videos-motor";

const COLS = 26;
const FILAS = 20;
const HW = 1.5;
const HH = 0.84375;
const PASO = 3.35;
const CAM = 4.3;
const FOV = (35 * Math.PI) / 180;
const DESFASE = 0.37;

const VS = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform float uCentro;
uniform float uVel;
uniform float uEscala;
uniform float uSombra;
uniform mat4 uProy;
varying vec2 vUv;
varying vec2 vP;
void main() {
  vec2 ap = position.xy * (1.0 + uSombra * 0.26);
  float x = uCentro + ap.x;
  float t = clamp(ap.y / ${HH.toFixed(5)}, -1.0, 1.0);
  x -= uVel * 0.22 * (1.0 - t * t);
  float z = -0.15 * x * x;
  float y = ap.y + sin(x * 0.65) * 0.14 - uSombra * 0.07;
  gl_Position = uProy * vec4(x * uEscala, y * uEscala, z * uEscala - ${CAM.toFixed(2)}, 1.0);
  vUv = uv;
  vP = ap / ${(2 * HH).toFixed(5)};
}`;

const FS = `
precision highp float;
uniform sampler2D uTex;
uniform float uSombra;
uniform float uAA;
uniform vec3 uTinta;
varying vec2 vUv;
varying vec2 vP;
float caja(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  float d = caja(vP, vec2(${(HW / HH / 2).toFixed(5)}, 0.5), 0.035);
  if (uSombra > 0.5) {
    float s = 0.15 * (1.0 - smoothstep(-0.05, 0.1, d));
    gl_FragColor = vec4(uTinta * s, s);
    return;
  }
  float a = 1.0 - smoothstep(-uAA, uAA, d);
  if (a <= 0.0) discard;
  vec4 c = texture2D(uTex, vUv);
  gl_FragColor = vec4(c.rgb * a, a);
}`;

function perspectiva(fov: number, asp: number, cerca: number, lejos: number) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (cerca - lejos);
  return new THREE.Matrix4().fromArray([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (lejos + cerca) * nf, -1, 0, 0, 2 * lejos * cerca * nf, 0]);
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
const tok = (n: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n));
const dprCarril = () => Math.max(tok("--dpr-carril") || 0, tok("--dpr-max") || 0) || 2;
const dpr = () => Math.min(dprCarril(), devicePixelRatio || 1, 2);

function nuevoRT(w: number, h: number, mip: boolean) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    samples: 4,
    depthBuffer: false,
    generateMipmaps: mip,
    minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  rt.texture.anisotropy = mip ? 8 : 1;
  return rt;
}

export interface CarrilGL {
  clicEnPantalla(clientX: number): number;
  /** momento del bucle de la pantalla k (para que el diálogo arranque donde iba) */
  fase(k: number): number;
  pausar(si: boolean): void;
  videos: Video[];
}

export async function armarCarrilGL(o: {
  caja: HTMLElement;
  datos: Pantalla[];
  objetivo: () => number;
  alCentro: (k: number) => void;
}): Promise<CarrilGL | null> {
  const { caja, datos } = o;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const videos = await crearVideos(datos);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = true;
  const lienzo = renderer.domElement;
  caja.append(lienzo);

  // escena del carril: 8 lugares (sombra + pantalla), uniforms propios por lugar
  const geo = new THREE.PlaneGeometry(2 * HW, 2 * HH, COLS, FILAS);
  const tintaHex = (getComputedStyle(document.documentElement).getPropertyValue("--tinta").trim() || "#092727").replace("#", "");
  const nT = parseInt(tintaHex, 16);
  const tinta = new THREE.Vector3(((nT >> 16) & 255) / 255, ((nT >> 8) & 255) / 255, (nT & 255) / 255);
  const proy = { value: perspectiva(FOV, 1, 0.1, 100) };
  const uEscala = { value: 1 };
  const uVel = { value: 0 };
  const uAA = { value: 0.004 };
  const carril = new THREE.Scene();
  const cam = new THREE.Camera();
  const LUGARES = 8;
  const mat = (sombra: boolean) =>
    new THREE.RawShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: {
        uProy: proy, uEscala, uVel, uAA,
        uTinta: { value: tinta },
        uSombra: { value: sombra ? 1 : 0 },
        uCentro: { value: 0 },
        uTex: { value: null },
      },
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      depthTest: !sombra,
      depthWrite: !sombra,
    });
  const lugares = Array.from({ length: LUGARES }, () => {
    const sombra = new THREE.Mesh(geo, mat(true));
    const pantalla = new THREE.Mesh(geo, mat(false));
    sombra.frustumCulled = pantalla.frustumCulled = false;
    sombra.renderOrder = 0;
    pantalla.renderOrder = 1;
    carril.add(sombra, pantalla);
    return { sombra, pantalla };
  });

  // render-targets: uno grande (la del centro) y uno chico con mipmaps por pantalla
  let grande = nuevoRT(16, 9, false);
  let chicos = videos.map(() => nuevoRT(16, 9, true));
  let escala = 1;

  const medir = () => {
    const ancho = caja.clientWidth;
    const alto = caja.clientHeight;
    if (!ancho || !alto) return;
    const d = dpr();
    renderer.setPixelRatio(d);
    renderer.setSize(ancho, alto, false);
    const asp = ancho / alto;
    proy.value = perspectiva(FOV, asp, 0.1, 100);
    const medioAlto = Math.tan(FOV / 2) * CAM;
    const medioAncho = medioAlto * asp;
    const fraccion = ancho < 700 ? 0.86 : 0.62;
    escala = Math.min((fraccion * medioAncho) / HW, (0.8 * medioAlto) / HH);
    uEscala.value = escala;
    const e = proy.value.elements;
    // ancho en píxeles reales de la pantalla del centro → tamaño de su render-target
    const vw = Math.min(2048, Math.max(320, Math.round(((e[0]! * HW * escala) / CAM) * ancho * d)));
    const altoPx = ((e[5]! * HH * escala) / CAM) * alto * d;
    uAA.value = altoPx > 0 ? 0.9 / altoPx : 0.004;
    const vh = Math.round((vw * 9) / 16);
    if (grande.width !== vw) {
      grande.setSize(vw, vh);
      const cw = Math.round(vw * 0.6);
      chicos.forEach((c) => c.setSize(cw, Math.round((cw * 9) / 16)));
    }
  };
  medir();
  new ResizeObserver(medir).observe(caja);

  let mostrado = o.objetivo();
  let vel = 0;
  let reloj = 0;
  let pausado = false;
  let visible = false;
  const fase = (k: number) => (reloj / DURACION + k * DESFASE) % 1;

  const pintar = () => {
    const e = proy.value.elements;
    const base = Math.floor(mostrado);
    const centroS = Math.round(mostrado);
    const centro = mod(centroS, videos.length);
    const pintados = new Set<THREE.WebGLRenderTarget>();
    lugares.forEach((l, i) => {
      const s = base - 3 + i;
      const c = (s - mostrado) * PASO;
      // ¿se ve? (centro proyectado ± medio ancho, en coordenadas de pantalla)
      const z = -0.15 * c * c * escala - CAM;
      const sx = (e[0]! * c * escala) / -z;
      const medio = (e[0]! * HW * escala) / -z;
      const ve = Math.abs(sx) - medio < 1.05 && z < -0.2;
      l.sombra.visible = l.pantalla.visible = ve;
      if (!ve) return;
      const k = mod(s, videos.length);
      const rt = s === centroS ? grande : chicos[k]!;
      if (!pintados.has(rt)) {
        pintados.add(rt);
        videos[k]!.poner(fase(k));
        renderer.setRenderTarget(rt);
        renderer.render(videos[k]!.escena, videos[k]!.camara);
      }
      l.sombra.material.uniforms.uCentro!.value = c;
      l.pantalla.material.uniforms.uCentro!.value = c;
      l.pantalla.material.uniforms.uTex!.value = rt.texture;
    });
    renderer.setRenderTarget(null);
    uVel.value = Math.max(-1, Math.min(1, vel));
    renderer.render(carril, cam);
    o.alCentro(centro);
  };

  const paso = (_: number, dtMs: number) => {
    if (pausado) return;
    const dt = Math.min(64, dtMs || 16);
    const antes = mostrado;
    const objetivo = o.objetivo();
    mostrado += (objetivo - mostrado) * (1 - Math.pow(0.84, dt / 16));
    const v = ((mostrado - antes) / dt) * 16;
    vel += (v * 2.2 - vel) * 0.14;
    if (Math.abs(objetivo - mostrado) < 0.0005 && Math.abs(vel) < 0.0005) {
      mostrado = objetivo;
      vel = 0;
    }
    reloj += dt / 1000;
    pintar();
  };
  const encender = () => {
    gsap.ticker.remove(paso);
    if (visible && !pausado) gsap.ticker.add(paso);
  };
  new IntersectionObserver(([en]) => {
    visible = !!en?.isIntersecting;
    encender();
  }).observe(caja);
  pintar();

  return {
    videos,
    fase,
    pausar(si: boolean) {
      pausado = si;
      encender();
    },
    clicEnPantalla(clientX: number) {
      const r = caja.getBoundingClientRect();
      const ndc = ((clientX - r.left) / r.width) * 2 - 1;
      const e = proy.value.elements;
      let mejor = Math.round(mostrado);
      let dist = Infinity;
      for (let s = Math.floor(mostrado) - 3; s <= Math.floor(mostrado) + 4; s++) {
        const c = (s - mostrado) * PASO;
        const sx = (e[0]! * c * escala) / (0.15 * c * c * escala + CAM);
        const d = Math.abs(sx - ndc);
        if (d < dist) {
          dist = d;
          mejor = s;
        }
      }
      return mejor;
    },
  };
}

/** Diálogo ampliado: un renderer propio sobre su lienzo, que pinta la escena directo (sin render-target). */
export function crearProyector(videos: Video[]) {
  const r = crearRenderer();
  const lienzo = r.domElement;
  return {
    lienzo,
    medir(anchoCss: number) {
      r.setPixelRatio(dpr());
      r.setSize(anchoCss, (anchoCss * 9) / 16, false);
    },
    pintar(k: number, t: number) {
      const v = videos[k]!;
      v.poner(t);
      r.render(v.escena, v.camara);
    },
  };
}

/** Cuadros quietos (reduced motion): cada pantalla en su momento QUIETO, copiada a un lienzo 2D. */
export async function cuadrosQuietos(datos: Pantalla[], w: number, h: number, t = QUIETO): Promise<HTMLCanvasElement[] | null> {
  let r: THREE.WebGLRenderer;
  try {
    r = crearRenderer();
  } catch {
    return null;
  }
  const videos = await crearVideos(datos);
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  const fotos = videos.map((v) => {
    v.poner(t);
    r.render(v.escena, v.camara);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(r.domElement, 0, 0, w, h);
    return c;
  });
  r.dispose();
  r.forceContextLoss();
  return fotos;
}

