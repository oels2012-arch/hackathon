// Carril curvo arrastrable ("Kinetic Portfolio") en WebGL puro, sin librerías.
// Especificación: planos 16:9 subdivididos 26×20, half-width 1.5, half-height 0.84375, centros cada 3.35,
// índices que se envuelven; x mundial = centro + vértice; z = -0.15·x²; deriva vertical sin(x·0.65)·0.14;
// cámara a 4.3. Arrastrar un ancho de viewport = 4.2 lugares.
// v5 (rendimiento + Eddy): el WebGL se arma solo cuando la sección está cerca de la pantalla; las pantallas son mini videos
// (lib/pantallas.ts) y SOLO la del centro se anima (≈30 cuadros/s, lienzo chico); las demás muestran un cuadro quieto.
// Sin capturas PNG. Un solo bucle (gsap.ticker) y solo mientras se ve. El halo de atrás toma el color de la del centro.
// v6 (Eddy: "se ven borrosas"): nitidez → lienzo WebGL hasta 2x (--dpr-carril); las de los lados son cuadros quietos
// potencia de 2 con mipmaps + filtro anisotrópico (limpias al encogerse); la del CENTRO tiene su propio lienzo "vivo"
// del tamaño exacto que ocupa en pantalla (letra 1:1, nítida) y solo se anima cuando el carril está quieto
// (mientras se mueve no se sube nada a la GPU: así el scroll no se traba). El diálogo ampliado se dibuja a tamaño real.
// v7 (Eddy: "el video se reproduce en mal timing; quiero que siempre se estén reproduciendo"): TODAS las pantallas corren
// su bucle siempre (cada una con su desfase), también mientras el carril se mueve: la del centro ~30 cuadros/s en su lienzo
// vivo y las de los lados por turnos (una por cuadro, ~15 cuadros/s c/u). Un solo bucle, pausado si el carril no se ve.
// Calidad: lienzo hasta --dpr-carril/--dpr-max, texturas de 1024 también en celular, orillas redondeadas con antialias
// (sin "dientes"), precisión alta y una sombra suave debajo de cada pantalla.
import gsap from "gsap";
import { crearDibujos, QUIETO, DURACION, type Pantalla as Datos, type Dibujo } from "./pantallas";

interface Pantalla extends Datos { alt: string }
export interface Carril {
  /** el scroll lleva el carril de forma continua (posición en "pantallas", con decimales) */
  seguir(pos: number): void;
  total: number;
}

const COLS = 26;
const FILAS = 20;
const HW = 1.5;
const HH = 0.84375;
const PASO = 3.35;
const CAM = 4.3;
const FOV = (35 * Math.PI) / 180;

// uSombra = 1: la misma malla, un poco más grande y abajo, pinta la sombra suave de la pantalla (antes que las pantallas)
const VS = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform float uCentro;
uniform float uVel;
uniform float uEscala;
uniform float uSombra;
uniform mat4 uProy;
varying vec2 vUv;
varying vec2 vP;
void main() {
  vec2 ap = aPos * (1.0 + uSombra * 0.26);
  float x = uCentro + ap.x;
  float t = clamp(ap.y / ${HH.toFixed(5)}, -1.0, 1.0);
  x -= uVel * 0.22 * (1.0 - t * t);
  float z = -0.15 * x * x;
  float y = ap.y + sin(x * 0.65) * 0.14 - uSombra * 0.07;
  gl_Position = uProy * vec4(x * uEscala, y * uEscala, z * uEscala - ${CAM.toFixed(2)}, 1.0);
  vUv = aUv;
  vP = ap / ${(2 * HH).toFixed(5)};
}`;

const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform float uImg;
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
  float plano = ${(HW / HH).toFixed(5)};
  // distancia a la orilla redondeada (en "altos de pantalla")
  float d = caja(vP, vec2(plano * 0.5, 0.5), 0.035);
  if (uSombra > 0.5) {
    float s = 0.15 * (1.0 - smoothstep(-0.05, 0.1, d));
    gl_FragColor = vec4(uTinta * s, s);
    return;
  }
  // orilla con antialias (sin dientes), en píxeles reales
  float a = 1.0 - smoothstep(-uAA, uAA, d);
  if (a <= 0.0) discard;
  vec2 uv = vUv;
  if (uImg > plano) uv.x = (uv.x - 0.5) * (plano / uImg) + 0.5;
  else uv.y = (uv.y - 0.5) * (uImg / plano) + 0.5;
  vec4 c = texture2D(uTex, uv);
  gl_FragColor = vec4(c.rgb * a, a);
}`;

function perspectiva(fov: number, asp: number, cerca: number, lejos: number) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (cerca - lejos);
  return new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (lejos + cerca) * nf, -1, 0, 0, 2 * lejos * cerca * nf, 0]);
}

function malla() {
  const pos: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j <= FILAS; j++)
    for (let i = 0; i <= COLS; i++) {
      const u = i / COLS;
      const v = j / FILAS;
      pos.push(-HW + u * 2 * HW, -HH + v * 2 * HH);
      uv.push(u, v);
    }
  const idx: number[] = [];
  const fila = COLS + 1;
  for (let j = 0; j < FILAS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = j * fila + i;
      idx.push(a, a + 1, a + fila, a + 1, a + fila + 1, a + fila);
    }
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

const tok = (n: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n));
// nitidez: la mayor de las dos (--dpr-carril sube a 2 en pantallas medianas y grandes), nunca más que la pantalla real
const dprCarril = () => Math.max(tok("--dpr-carril") || 0, tok("--dpr-max") || 0) || 2;
/** desfase del bucle de cada pantalla (así las de al lado nunca van al mismo paso) */
const DESFASE = 0.37;

export function montarCarril(raiz: HTMLElement, usarGL: boolean): Carril | null {
  const seccion = raiz.closest("section")!;
  const datos = JSON.parse(seccion.querySelector("[data-carril-datos]")?.textContent || "[]") as Pantalla[];
  const dialogo = seccion.querySelector<HTMLDialogElement>("[data-amplia]")!;
  const lienzoGrande = dialogo.querySelector<HTMLCanvasElement>("[data-amplia-img]")!;
  const vivo = raiz.querySelector<HTMLElement>("[data-carril-vivo]")!;
  const halo = raiz.querySelector<HTMLElement>("[data-carril-halo]");
  const dibujos: Dibujo[] = crearDibujos(datos);
  // leyenda de la acción que está al centro (una por pantalla) + color del halo
  const acciones = Array.from(seccion.querySelectorAll<HTMLElement>("[data-accion]"));
  let accionActual = -1;
  const marcarAccion = (k: number) => {
    if (k === accionActual) return;
    accionActual = k;
    acciones.forEach((a, i) => (a.dataset.pos = i < k ? "antes" : i > k ? "despues" : "actual"));
    if (halo) halo.style.color = `var(--${datos[k]!.color})`;
  };

  // Diálogo ampliado: la pantalla corre su bucle mientras está abierto
  let tDialogo = 0;
  let kDialogo = 0;
  let reloj = 0; // segundos de reproducción de las pantallas (avanza solo mientras el carril se ve)
  const fase = (k: number) => (reloj / DURACION + k * DESFASE) % 1;
  const ctxGrande = lienzoGrande.getContext("2d")!;
  const animaDialogo = (_: number, dt: number) => {
    tDialogo = (tDialogo + dt / 1000 / DURACION) % 1;
    dibujos[kDialogo]!(ctxGrande, tDialogo);
  };
  const ampliar = (i: number) => {
    kDialogo = mod(i, datos.length);
    // al tamaño real en pantalla (no 1600 fijos): letra nítida también en pantallas 2x
    const anchoD = Math.min(innerWidth * 0.96, 1440);
    const d = Math.min(dprCarril(), devicePixelRatio || 1);
    lienzoGrande.width = Math.round(anchoD * d);
    lienzoGrande.height = Math.round((anchoD * d * 9) / 16);
    tDialogo = fase(kDialogo);
    lienzoGrande.setAttribute("aria-label", datos[kDialogo]!.alt);
    dibujos[kDialogo]!(ctxGrande, usarGL ? tDialogo : QUIETO);
    dialogo.showModal();
    if (usarGL) gsap.ticker.add(animaDialogo);
  };
  dialogo.addEventListener("close", () => gsap.ticker.remove(animaDialogo));
  dialogo.querySelector("[data-amplia-cerrar]")!.addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("click", (e) => {
    if (e.target === dialogo) dialogo.close(); // clic en el fondo
  });
  raiz.querySelectorAll<HTMLButtonElement>("[data-carril-abrir]").forEach((a) =>
    a.addEventListener("click", () => ampliar(Number(a.dataset.carrilAbrir))),
  );

  // Carril nativo (sin WebGL / sin movimiento): cuadros quietos, dibujados solo cuando se acercan
  const pintarNativo = () => {
    datos.forEach((_, i) => {
      const hueco = raiz.querySelector<HTMLElement>(`[data-carril-img="${i}"]`);
      if (!hueco || hueco.firstChild) return;
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      dibujos[i]!(c.getContext("2d")!, QUIETO);
      hueco.append(c);
    });
  };
  if (!usarGL || !datos.length) {
    const io = new IntersectionObserver(([e]) => {
      if (e!.isIntersecting) {
        io.disconnect();
        pintarNativo();
      }
    }, { rootMargin: "100% 0px" });
    io.observe(raiz);
    return null;
  }

  // Estado del movimiento (existe desde ya: el scroll lo puede mover antes de que el WebGL esté listo)
  let objetivo = 0;
  let posScroll = 0;
  let desfase = 0;
  let arrastrando = false;
  let armado = false;
  const fijarDesfase = () => (desfase = objetivo - posScroll);
  const caja = raiz.querySelector<HTMLElement>("[data-carril-gl]")!;
  caja.hidden = false;
  raiz.classList.add("carril--gl");
  marcarAccion(0);

  const armar = () => {
    if (armado) return;
    armado = true;
    if (!armarGL()) {
      caja.hidden = true;
      raiz.classList.remove("carril--gl");
      pintarNativo();
    }
  };
  // se arma cuando la sección está a una pantalla de distancia
  const ioArmar = new IntersectionObserver(([e]) => {
    if (e!.isIntersecting) {
      ioArmar.disconnect();
      armar();
    }
  }, { rootMargin: "120% 0px" });
  ioArmar.observe(caja);

  function armarGL(): boolean {
  const lienzo = document.createElement("canvas");
  const gl = lienzo.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return false;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const anisoMax = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) : 0;
  caja.append(lienzo);

  const sh = (tipo: number, src: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  // (si el shader no compila, el link falla abajo y se usa el carril nativo)
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    lienzo.remove();
    return false;
  }
  gl.useProgram(prog);
  const m = malla();
  const buf = (data: Float32Array, nombre: string) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, nombre);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  };
  buf(m.pos, "aPos");
  buf(m.uv, "aUv");
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uCentro = u("uCentro");
  const uVel = u("uVel");
  const uEscala = u("uEscala");
  const uProy = u("uProy");
  const uImg = u("uImg");
  const uSombra = u("uSombra");
  const uAA = u("uAA");
  // la sombra lleva el color de la tinta de la marca
  const tinta = (getComputedStyle(document.documentElement).getPropertyValue("--tinta").trim() || "#092727").replace("#", "");
  const nT = parseInt(tinta.length === 3 ? tinta.split("").map((x) => x + x).join("") : tinta, 16);
  gl.uniform3f(u("uTinta"), ((nT >> 16) & 255) / 255, ((nT >> 8) & 255) / 255, (nT & 255) / 255);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // color premultiplicado: orillas suaves sobre el fondo de la página
  gl.clearColor(0, 0, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  // Un lienzo por pantalla (potencia de 2 para mipmaps en WebGL1); v7: 1024 también en celular (más nítidas)
  // y se redibujan siempre, por turnos (ver paso()).
  // v7b: 1024 (2048 bajaba a 30 cuadros/s)
  const TW = 1024;
  const texturas = datos.map(() => {
    const c = document.createElement("canvas");
    c.width = TW;
    c.height = TW / 2;
    // lienzo en memoria normal (no en GPU): subirlo como textura no obliga a la GPU a "leer de regreso"
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    // color de espera (menta) mientras se dibuja su cuadro, una pantalla por cuadro (sin tirones)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([238, 244, 242, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, anisoMax);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, c, ctx, asp: 16 / 9 };
  });
  // El lienzo vivo de la pantalla del centro (tamaño = lo que ocupa en pantalla; lo fija medir())
  const vivoC = document.createElement("canvas");
  const vivoCtx = vivoC.getContext("2d", { willReadFrequently: true })!;
  const vivoT = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, vivoT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([238, 244, 242, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let vivoListo = false; // la textura viva ya tiene un cuadro de la pantalla `animada`

  // primer cuadro de cada una (una pantalla por tarea, sin tirones); luego el bucle las mantiene corriendo
  const llenar = (i: number) => {
    if (i >= texturas.length) return;
    const r = texturas[i]!;
    dibujos[i]!(r.ctx, fase(i));
    subir(r);
    sucio = true;
    setTimeout(() => llenar(i + 1), 30);
  };
  setTimeout(() => llenar(0), 0);

  let mostrado = objetivo;
  let vel = 0;
  let sucio = true;
  let escala = 1;
  let proy = perspectiva(FOV, 1, 0.1, 100);
  // bucles: la del centro en su lienzo vivo; las demás por turnos
  let animada = -1;
  let acumulado = 0;
  let turno = 0;
  let desdeLado = 0;
  let aa = 0.004;

  const medir = () => {
    const dpr = Math.min(dprCarril(), devicePixelRatio || 1);
    const ancho = caja.clientWidth;
    const alto = caja.clientHeight;
    if (!ancho || !alto) return;
    lienzo.width = Math.round(ancho * dpr);
    lienzo.height = Math.round(alto * dpr);
    gl.viewport(0, 0, lienzo.width, lienzo.height);
    const asp = ancho / alto;
    proy = perspectiva(FOV, asp, 0.1, 100);
    const medioAlto = Math.tan(FOV / 2) * CAM;
    const medioAncho = medioAlto * asp;
    // más grande: la pantalla central ocupa ~62% del ancho en escritorio y ~86% en móvil, sin pasarse del alto
    const fraccion = ancho < 700 ? 0.86 : 0.62;
    escala = Math.min((fraccion * medioAncho) / HW, (0.8 * medioAlto) / HH);
    // ancho en pantalla (px reales) de la pantalla del centro → tamaño del lienzo vivo (tope 1600×900)
    const vw = Math.min(2048, Math.round(((proy[0]! * HW * escala) / CAM) * lienzo.width));
    // un píxel real, en "altos de pantalla" (para el antialias de las orillas)
    const altoPx = ((proy[5]! * HH * escala) / CAM) * lienzo.height;
    aa = altoPx > 0 ? 0.9 / altoPx : 0.004;
    vivoC.width = Math.max(320, vw);
    vivoC.height = Math.round((vivoC.width * 9) / 16);
    vivoListo = false;
    sucio = true;
  };
  medir();
  new ResizeObserver(medir).observe(caja);

  const dibujar = () => {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uProy, false, proy);
    gl.uniform1f(uEscala, escala);
    gl.uniform1f(uVel, Math.max(-1, Math.min(1, vel)));
    gl.uniform1f(uAA, aa);
    const base = Math.floor(mostrado);
    // 1) sombras suaves (sin profundidad: siempre quedan debajo de las pantallas)
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.uniform1f(uSombra, 1);
    for (let s = base - 3; s <= base + 4; s++) {
      gl.uniform1f(uCentro, (s - mostrado) * PASO);
      gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.uniform1f(uSombra, 0);
    // 2) las pantallas
    for (let s = base - 3; s <= base + 4; s++) {
      const centro = (s - mostrado) * PASO;
      const k = mod(s, texturas.length);
      const reg = texturas[k]!;
      gl.bindTexture(gl.TEXTURE_2D, vivoListo && k === animada && Math.abs(s - mostrado) < 0.5 ? vivoT : reg.t);
      gl.uniform1f(uImg, reg.asp);
      gl.uniform1f(uCentro, centro);
      gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
    }
  };
  /** cuadro quieto: se sube una vez con mipmaps (las de los lados se ven limpias al encogerse) */
  const subir = (reg: (typeof texturas)[number]) => {
    gl.bindTexture(gl.TEXTURE_2D, reg.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, reg.c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  };

  // Un solo bucle para todo (gsap.ticker), y solo mientras el carril se ve
  const paso = (_: number, dtMs: number) => {
    const dt = Math.min(64, dtMs || 16);
    const antes = mostrado;
    // inercia suave pero viva: cada giro de rueda se nota enseguida
    mostrado += (objetivo - mostrado) * (1 - Math.pow(0.84, dt / 16));
    const v = ((mostrado - antes) / dt) * 16;
    vel += (v * 2.2 - vel) * 0.14;
    const centro = mod(Math.round(mostrado), datos.length);
    marcarAccion(centro);
    // v7: todas corren su bucle SIEMPRE (también mientras el carril se mueve), cada una con su desfase
    reloj += dt / 1000;
    // la del centro: ~30 cuadros/s en su lienzo vivo (tamaño real en pantalla); al cambiar, su primer cuadro sale ya
    if (centro !== animada) {
      animada = centro;
      vivoListo = false;
      acumulado = 16;
    }
    acumulado += dt;
    // v7b: la del centro se redibuja en CADA cuadro (~60/s) para que el movimiento se vea fluido
    if (acumulado >= 15) {
      acumulado = 0;
      dibujos[animada]!(vivoCtx, fase(animada));
      gl.bindTexture(gl.TEXTURE_2D, vivoT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vivoC);
      vivoListo = true;
      sucio = true;
    }
    // las de los lados: una por cuadro, por turnos (≈15 cuadros/s cada una con 5 pantallas a 60 Hz; tope en 120 Hz)
    // v7b: dos por cuadro (≈30 cuadros/s cada una con 5 pantallas a 60 Hz)
    desdeLado += dt;
    if (desdeLado >= 14 && texturas.length > 1) {
      desdeLado = 0;
      for (let k = 0; k < 2; k++) {
        turno = (turno + 1) % texturas.length;
        if (turno === animada) turno = (turno + 1) % texturas.length;
        const r = texturas[turno]!;
        dibujos[turno]!(r.ctx, fase(turno));
        subir(r);
      }
      sucio = true;
    }
    const quieto = Math.abs(objetivo - mostrado) < 0.0005 && Math.abs(vel) < 0.0005;
    if (quieto) {
      mostrado = objetivo;
      vel = 0;
    }
    if (!quieto || sucio) {
      dibujar();
      sucio = false;
    }
  };
  new IntersectionObserver(([e]) => {
    gsap.ticker.remove(paso);
    if (e!.isIntersecting) {
      sucio = true;
      gsap.ticker.add(paso);
    }
  }).observe(caja);

  clicEnPantalla = (clientX: number) => {
    const r = caja.getBoundingClientRect();
    const ndc = ((clientX - r.left) / r.width) * 2 - 1;
    let mejor = Math.round(mostrado);
    let dist = Infinity;
    for (let s = Math.floor(mostrado) - 3; s <= Math.floor(mostrado) + 4; s++) {
      const x = (s - mostrado) * PASO * escala;
      const z = -0.15 * ((s - mostrado) * PASO) ** 2 * escala - CAM;
      const sx = (proy[0]! * x) / -z;
      const d = Math.abs(sx - ndc);
      if (d < dist) {
        dist = d;
        mejor = s;
      }
    }
    return mejor;
  };
  return true;
  }

  let clicEnPantalla = (_x: number) => Math.round(objetivo);
  const actual = () => mod(Math.round(objetivo), datos.length);
  const anunciar = () => {
    vivo.textContent = `${datos[actual()]!.alt}. ${actual() + 1} de ${datos.length}.`;
  };
  const asentar = (impulso = 0) => {
    objetivo = Math.round(objetivo + impulso);
    fijarDesfase();
    anunciar();
  };

  // Arrastre (puntero)
  let x0 = 0;
  let obj0 = 0;
  let movido = 0;
  let ultX = 0;
  let ultT = 0;
  let velPuntero = 0;
  caja.addEventListener("pointerdown", (e) => {
    armar();
    arrastrando = true;
    x0 = ultX = e.clientX;
    ultT = performance.now();
    obj0 = objetivo;
    movido = 0;
    velPuntero = 0;
    caja.setPointerCapture(e.pointerId);
  });
  caja.addEventListener("pointermove", (e) => {
    if (!arrastrando) return;
    const dx = e.clientX - x0;
    movido = Math.max(movido, Math.abs(dx));
    objetivo = obj0 - (dx / innerWidth) * 4.2;
    const ahora = performance.now();
    velPuntero = (e.clientX - ultX) / Math.max(1, ahora - ultT);
    ultX = e.clientX;
    ultT = ahora;
  });
  const soltar = (e: PointerEvent) => {
    if (!arrastrando) return;
    arrastrando = false;
    if (movido < 6) {
      ampliar(clicEnPantalla(e.clientX)); // clic: amplía la pantalla que quedó bajo el puntero
      return;
    }
    // asienta con un poco de inercia
    asentar(-(velPuntero * 160) / innerWidth * 4.2);
  };
  caja.addEventListener("pointerup", soltar);
  caja.addEventListener("pointercancel", () => {
    arrastrando = false;
    asentar();
  });

  // Rueda: solo el gesto horizontal (o con Shift) para no secuestrar el scroll de la página
  let reposo = 0;
  caja.addEventListener(
    "wheel",
    (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!d) return;
      e.preventDefault();
      objetivo += d * 0.0045;
      clearTimeout(reposo);
      reposo = window.setTimeout(() => asentar(), 140);
    },
    { passive: false },
  );

  // Teclado
  caja.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") objetivo = Math.round(objetivo) + 1;
    else if (e.key === "ArrowLeft") objetivo = Math.round(objetivo) - 1;
    else if (e.key === "Enter" || e.key === " ") ampliar(actual());
    else return;
    e.preventDefault();
    fijarDesfase();
    anunciar();
  });
  caja.addEventListener("focus", armar);

  return {
    total: datos.length,
    seguir(pos: number) {
      // solo si el scroll de verdad se movió (un foco o un refresh no deben borrar lo que la persona eligió)
      if (Math.abs(pos - posScroll) < 0.0005) return;
      posScroll = pos;
      if (arrastrando) return;
      objetivo = pos + desfase;
    },
  };
}
