// Carril curvo arrastrable ("Kinetic Portfolio") en WebGL puro, sin librerías.
// Especificación: planos 16:9 subdivididos 26×20, half-width 1.5, half-height 0.84375, centros cada 3.35,
// índices que se envuelven; x mundial = centro + vértice; z = -0.15·x²; deriva vertical sin(x·0.65)·0.14;
// cámara a 4.3. Arrastrar un ancho de viewport = 4.2 lugares. Posición mostrada → objetivo con 1-pow(.88, dt/16).
// Texturas tipo cover. Click amplía en un <dialog>. Se pausa fuera de pantalla.

interface Captura { src: string; alt: string }

const COLS = 26;
const FILAS = 20;
const HW = 1.5;
const HH = 0.84375;
const PASO = 3.35;
const CAM = 4.3;
const FOV = (35 * Math.PI) / 180;

const VS = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform float uCentro;
uniform float uVel;
uniform float uEscala;
uniform mat4 uProy;
varying vec2 vUv;
void main() {
  float x = uCentro + aPos.x;
  float t = aPos.y / ${HH.toFixed(5)};
  x -= uVel * 0.22 * (1.0 - t * t);
  float z = -0.15 * x * x;
  float y = aPos.y + sin(x * 0.65) * 0.14;
  gl_Position = uProy * vec4(x * uEscala, y * uEscala, z * uEscala - ${CAM.toFixed(2)}, 1.0);
  vUv = aUv;
}`;

const FS = `
precision mediump float;
uniform sampler2D uTex;
uniform float uImg;
varying vec2 vUv;
void main() {
  float plano = ${(HW / HH).toFixed(5)};
  vec2 uv = vUv;
  if (uImg > plano) uv.x = (uv.x - 0.5) * (plano / uImg) + 0.5;
  else uv.y = (uv.y - 0.5) * (uImg / plano) + 0.5;
  // esquinas redondeadas (recorte, sin marco ni borde)
  vec2 p = (vUv - 0.5) * vec2(plano, 1.0);
  vec2 q = abs(p) - vec2(plano * 0.5 - 0.035, 0.5 - 0.035);
  float d = length(max(q, 0.0)) - 0.035;
  if (d > 0.0) discard;
  vec4 c = texture2D(uTex, uv);
  gl_FragColor = vec4(c.rgb, 1.0);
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

export function montarCarril(raiz: HTMLElement, usarGL: boolean) {
  const datos = JSON.parse(raiz.closest("section")?.querySelector("[data-carril-datos]")?.textContent || "[]") as Captura[];
  const dialogo = raiz.closest("section")!.querySelector<HTMLDialogElement>("[data-amplia]")!;
  const imgGrande = dialogo.querySelector<HTMLImageElement>("[data-amplia-img]")!;
  const vivo = raiz.querySelector<HTMLElement>("[data-carril-vivo]")!;

  const ampliar = (i: number) => {
    const c = datos[mod(i, datos.length)]!;
    imgGrande.src = c.src;
    imgGrande.alt = c.alt;
    dialogo.showModal();
  };
  dialogo.querySelector("[data-amplia-cerrar]")!.addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("click", (e) => {
    if (e.target === dialogo) dialogo.close(); // clic en el fondo
  });
  // Carril nativo: los enlaces abren el diálogo (sin JS, abren la imagen)
  raiz.querySelectorAll<HTMLAnchorElement>("[data-carril-abrir]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      ampliar(Number(a.dataset.carrilAbrir));
    }),
  );
  if (!usarGL || !datos.length) return;

  const caja = raiz.querySelector<HTMLElement>("[data-carril-gl]")!;
  const lienzo = document.createElement("canvas");
  const gl = lienzo.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: true });
  if (!gl) return; // sin WebGL: se queda el carril nativo
  caja.hidden = false;
  caja.append(lienzo);
  raiz.classList.add("carril--gl");

  const sh = (tipo: number, src: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    caja.hidden = true;
    raiz.classList.remove("carril--gl");
    return;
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
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  // Texturas: menta mientras cargan
  const texturas = datos.map((d) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([218, 229, 225, 255]));
    const reg = { t, asp: 16 / 9 };
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      reg.asp = img.naturalWidth / img.naturalHeight;
      sucio = true;
    };
    img.src = d.src;
    return reg;
  });

  // Estado del movimiento
  let objetivo = 0;
  let mostrado = 0;
  let vel = 0;
  let sucio = true;
  let ancho = 1;
  let alto = 1;
  let escala = 1;
  let proy = perspectiva(FOV, 1, 0.1, 100);

  const medir = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    ancho = caja.clientWidth;
    alto = caja.clientHeight;
    lienzo.width = Math.round(ancho * dpr);
    lienzo.height = Math.round(alto * dpr);
    gl.viewport(0, 0, lienzo.width, lienzo.height);
    const asp = ancho / alto;
    proy = perspectiva(FOV, asp, 0.1, 100);
    const medioAlto = Math.tan(FOV / 2) * CAM;
    const medioAncho = medioAlto * asp;
    // la pantalla central (y un poco de sus vecinas) siempre cabe, aun en pantallas angostas
    escala = Math.min(1, medioAncho / (HW * 1.28), medioAlto / (HH * 1.32));
    sucio = true;
  };
  medir();
  new ResizeObserver(medir).observe(caja);

  const dibujar = () => {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uProy, false, proy);
    gl.uniform1f(uEscala, escala);
    gl.uniform1f(uVel, Math.max(-1, Math.min(1, vel)));
    const base = Math.floor(mostrado);
    for (let s = base - 3; s <= base + 4; s++) {
      const centro = (s - mostrado) * PASO;
      const reg = texturas[mod(s, texturas.length)]!;
      gl.bindTexture(gl.TEXTURE_2D, reg.t);
      gl.uniform1f(uImg, reg.asp);
      gl.uniform1f(uCentro, centro);
      gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
    }
  };

  // Bucle: solo mientras está en pantalla
  let raf = 0;
  let enPantalla = false;
  let tAnt = 0;
  let arrastrando = false;
  const paso = (t: number) => {
    const dt = tAnt ? Math.min(64, t - tAnt) : 16;
    tAnt = t;
    const antes = mostrado;
    mostrado += (objetivo - mostrado) * (1 - Math.pow(0.88, dt / 16));
    const v = ((mostrado - antes) / dt) * 16;
    vel += (v * 2.2 - vel) * 0.2;
    const quieto = Math.abs(objetivo - mostrado) < 0.0005 && Math.abs(vel) < 0.001;
    if (!quieto || sucio) {
      if (quieto) {
        mostrado = objetivo;
        vel = 0;
      }
      dibujar();
      sucio = false;
    }
    if (enPantalla) raf = requestAnimationFrame(paso);
  };
  new IntersectionObserver(([e]) => {
    enPantalla = e!.isIntersecting;
    cancelAnimationFrame(raf);
    if (enPantalla) {
      tAnt = 0;
      sucio = true;
      raf = requestAnimationFrame(paso);
    }
  }).observe(caja);

  const actual = () => mod(Math.round(objetivo), datos.length);
  const anunciar = () => {
    vivo.textContent = `${datos[actual()]!.alt}. ${actual() + 1} de ${datos.length}.`;
  };
  const asentar = (impulso = 0) => {
    objetivo = Math.round(objetivo + impulso);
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
      // clic: ¿qué pantalla quedó bajo el puntero?
      const r = caja.getBoundingClientRect();
      const ndc = ((e.clientX - r.left) / r.width) * 2 - 1;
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
      ampliar(mejor);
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
    anunciar();
  });
}
