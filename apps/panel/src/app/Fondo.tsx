/**
 * T-049 · Fondo en la GPU (WebGL, sin librerías): un solo triángulo a pantalla completa con un shader que pinta
 * la base teñida, tres luces suaves que flotan y el polvo de partículas en 3 capas con parallax.
 *
 * Por qué así (investigacion/10-motion-panel.md): antes el fondo eran 3 degradados radiales de CSS cuyos colores
 * se interpolaban con @property; eso repinta TODA la pantalla en cada cuadro durante ~1.1 s (y además un lienzo
 * 2D de partículas). Ahora el navegador no repinta nada: el JS solo cambia 6 colores (uniforms) y la GPU dibuja.
 *
 * - Color: sale de los tokens de la sección (--sec, --sec-luz, --sec-luz-2, --color-fondo) leídos del DOM.
 * - Subsección: cada una acomoda las luces en otro lugar y gira un poco el tono de la segunda luz (emparentado).
 * - Transición de color y de acomodo: ~800 ms con curva suave, todo en la GPU.
 * - Reducir movimiento: sin flotar ni parallax; el color cambia con un fundido corto.
 * - Sin WebGL: se queda el degradado de CSS de siempre (.fondo sin data-gl).
 */
import { useEffect, useRef } from 'react';
import { useSinMovimiento } from '../graficas/movimiento';
import { ID_ESCENAS, type IdEscena, type IdSeccion } from './secciones';

/** Duración del cambio de color/acomodo entre secciones (ms). Igual que --dur-fondo-gl en tokens.css. */
const DUR_CAMBIO = 820;
const DUR_CAMBIO_QUIETO = 200;

/** Dónde caen las 3 luces (x, y en 0..1, y=0 arriba) según la subsección. La primera es la de la sección. */
const ACOMODOS: [number, number, number, number, number, number][] = [
  [0.12, 0.02, 0.92, 0.98, 0.7, 0.36],
  [0.88, 0.06, 0.1, 0.92, 0.32, 0.5],
  [0.5, -0.04, 0.85, 0.7, 0.12, 0.62],
  [0.08, 0.4, 0.9, 0.2, 0.55, 1.0],
  [0.92, 0.45, 0.2, 0.08, 0.45, 0.95],
  [0.3, 0.1, 0.75, 0.9, 0.95, 0.3],
];
/** Reposo (orbe grande): las luces abrazan el centro. */
const ACOMODO_REPOSO: [number, number, number, number, number, number] = [0.15, 0.05, 0.88, 0.95, 0.5, 0.42];

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

// Luces: gaussianas anchas que flotan despacio. Polvo: 3 capas de celdas con un punto por celda (hash),
// suben despacio y se mueven con el cursor (parallax). Grano fino para que el degradado no haga escalones.
const FRAG = `precision mediump float;
uniform vec2 uRes;uniform float uT;uniform float uDpr;uniform vec2 uCur;uniform float uMov;
uniform vec3 uBase;uniform vec4 uL1;uniform vec4 uL2;uniform vec3 uAcc;uniform vec2 uC1;uniform vec2 uC2;uniform vec2 uC3;uniform float uPolvo;uniform float uPie;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float luz(vec2 uv,vec2 c,vec2 r){vec2 d=(uv-c)/r;return exp(-dot(d,d)*1.6);}
float capa(vec2 px,float tam,float vel,float par,float k){
  vec2 q=px+vec2(sin(uT*.13+k)*14.,-uT*vel)*uMov-uCur*par*uMov;
  vec2 cel=floor(q/tam);vec2 f=q-cel*tam;float r=h(cel+k);
  if(r>.42)return 0.;
  vec2 pos=vec2(h(cel+k+1.3),h(cel+k+7.1))*tam;
  float d=length(f-pos);float rad=(.5+.6*h(cel+3.7))*(1.+k*.35);
  float tw=.75+.25*sin(uT*.8+r*40.)*uMov;
  return smoothstep(rad+.9,rad-.3,d)*tw;
}
void main(){
  vec2 px=gl_FragCoord.xy/uDpr;vec2 uv=gl_FragCoord.xy/uRes;uv.y=1.-uv.y;
  float asp=uRes.x/uRes.y;vec2 r=asp>1.?vec2(.62,.62*asp):vec2(.62/asp*.9,.62);
  vec2 dr=vec2(sin(uT*.07),cos(uT*.05))*.05*uMov;
  vec3 col=uBase;
  float a1=luz(uv,uC1+dr,r*1.05)*uL1.a;
  float a2=luz(uv,uC2-dr,r*.95)*uL2.a;
  float a3=luz(uv,uC3+dr.yx,r*.7)*uL2.a*.55;
  col=mix(col,uL1.rgb,a1);col=mix(col,uL2.rgb,a2);col=mix(col,mix(uL1.rgb,uL2.rgb,.5),a3);
  float pz=capa(px,46.,2.,8.,0.)*.28+capa(px,64.,4.,22.,1.)*.45+capa(px,90.,6.,44.,2.)*.7;
  col=mix(col,uAcc,clamp(pz*uPolvo,0.,1.));
  col=mix(col,uBase,1.-smoothstep(uPie,uPie+72.,px.y));
  col+=(h(gl_FragCoord.xy+fract(uT))-.5)/255.;
  gl_FragColor=vec4(col,1.);
}`;

type RGBA = [number, number, number, number];

/** Convierte cualquier color CSS (oklch, color-mix…) a RGBA 0..1 pintándolo en un lienzo de 1×1. */
function lectorDeColor(p3: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const ctx = (p3 ? c.getContext('2d', { colorSpace: 'display-p3', willReadFrequently: true } as CanvasRenderingContext2DSettings) : null)
    ?? c.getContext('2d', { willReadFrequently: true });
  return (css: string, respaldo: RGBA): RGBA => {
    if (!ctx || !css) return respaldo;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]! / 255, d[1]! / 255, d[2]! / 255, d[3]! / 255];
  };
}

/** Gira el tono de un color (para que cada subsección sea "pariente" de la sección). */
function girarTono([r, g, b, a]: RGBA, ang: number): RGBA {
  const c = Math.cos(ang), s = Math.sin(ang);
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const i = 0.596 * r - 0.274 * g - 0.322 * b;
  const q = 0.211 * r - 0.523 * g + 0.312 * b;
  const i2 = i * c - q * s, q2 = i * s + q * c;
  const k = (v: number) => Math.min(1, Math.max(0, v));
  return [k(y + 0.956 * i2 + 0.621 * q2), k(y - 0.272 * i2 - 0.647 * q2), k(y - 1.106 * i2 + 1.703 * q2), a];
}

function subseccion(escena: IdEscena | null | undefined): number {
  if (!escena) return -1;
  const sec = escena.split('.')[0]!;
  return ID_ESCENAS.filter((e) => e.startsWith(sec + '.')).indexOf(escena);
}

interface Estado { base: RGBA; l1: RGBA; l2: RGBA; acc: RGBA; c: number[] }
const mezclar = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i]! - x) * k);

/** RGB (0..1, gamma) ⇄ OKLab: el color viaja por OKLab para no pasar por gris entre tonos opuestos (azul → naranja). */
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const gam = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
function aLab([r, g, b, a]: RGBA): RGBA {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, a];
}
function deLab([L, A, Bb, a]: RGBA): RGBA {
  const l = (L + 0.3963377774 * A + 0.2158037573 * Bb) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * Bb) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * Bb) ** 3;
  const k = (v: number) => Math.min(1, Math.max(0, gam(v)));
  return [k(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), k(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), k(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), a];
}
const mezclarColor = (a: RGBA, b: RGBA, k: number) => deLab(mezclar(aLab(a), aLab(b), k) as RGBA);
const suave = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export function Fondo({ seccion, escena }: { seccion: IdSeccion; escena?: IdEscena | null }) {
  const marco = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const quieto = useSinMovimiento();
  /** El dibujante le avisa al efecto de colores cuándo cambiar (se llena cuando WebGL arranca). */
  const cambiar = useRef<(() => void) | null>(null);
  const sub = subseccion(escena);

  useEffect(() => {
    const c = lienzo.current, m = marco.current;
    if (!c || !m) return;
    const gl = c.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'low-power' });
    if (!gl) return; // Sin WebGL: queda el degradado de CSS.
    const p3 = 'drawingBufferColorSpace' in gl && matchMedia('(color-gamut: p3)').matches;
    if (p3) (gl as WebGLRenderingContext & { drawingBufferColorSpace: string }).drawingBufferColorSpace = 'display-p3';
    const leer = lectorDeColor(p3);

    const sombreador = (tipo: number, fuente: string) => {
      const s = gl.createShader(tipo)!;
      gl.shaderSource(s, fuente);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sombreador(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sombreador(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(ap);
    gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const u = {
      res: U('uRes'), t: U('uT'), dpr: U('uDpr'), cur: U('uCur'), mov: U('uMov'), base: U('uBase'), l1: U('uL1'), l2: U('uL2'),
      acc: U('uAcc'), c1: U('uC1'), c2: U('uC2'), c3: U('uC3'), polvo: U('uPolvo'), pie: U('uPie'),
    };
    m.dataset.gl = '';

    const movil = matchMedia('(max-width: 767px)').matches;
    let dpr = 1;
    const medir = () => {
      dpr = Math.min(movil ? 1.5 : 1.25, devicePixelRatio || 1);
      c.width = Math.round(innerWidth * dpr);
      c.height = Math.round(innerHeight * dpr);
      gl.viewport(0, 0, c.width, c.height);
    };
    medir();

    // Sonda: el navegador resuelve var()/color-mix() a un color final; luego el lienzo de 1×1 lo pasa a números.
    const sonda = document.createElement('span');
    sonda.hidden = true;
    m.appendChild(sonda);
    const token = (nombre: string, respaldo: RGBA): RGBA => {
      sonda.style.color = `var(${nombre})`;
      return leer(getComputedStyle(sonda).color, respaldo);
    };
    const objetivo = (): Estado => {
      const k = Number(m.dataset.sub ?? -1);
      const l2 = token('--sec-luz-2', [0.8, 0.9, 0.9, 0.4]);
      return {
        base: token('--fondo-base-gl', [0.96, 0.98, 0.97, 1]),
        l1: token('--sec-luz', [0.7, 0.9, 0.8, 0.5]),
        l2: k > 0 ? girarTono(l2, k * 0.22) : l2,
        acc: token('--sec', [0, 0.6, 0.4, 1]),
        c: [...(k < 0 ? ACOMODO_REPOSO : ACOMODOS[k % ACOMODOS.length]!)],
      };
    };
    let desde = objetivo();
    let hacia = desde;
    let actual = desde;
    let t0 = 0;
    let durCambio = quieto ? DUR_CAMBIO_QUIETO : DUR_CAMBIO;
    let cx = 0, cy = 0, mx = 0, my = 0, raf = 0, ultimo = 0;
    const inicio = performance.now();

    const pintar = (ahora: number) => {
      const k = t0 ? Math.min(1, (ahora - t0) / durCambio) : 1;
      if (t0) {
        const e = suave(k);
        actual = {
          base: mezclarColor(desde.base, hacia.base, e), l1: mezclarColor(desde.l1, hacia.l1, e),
          l2: mezclarColor(desde.l2, hacia.l2, e), acc: mezclarColor(desde.acc, hacia.acc, e), c: mezclar(desde.c, hacia.c, e),
        };
        if (k >= 1) t0 = 0;
      }
      cx += (mx - cx) * 0.05; cy += (my - cy) * 0.05;
      gl.uniform2f(u.res, c.width, c.height);
      gl.uniform1f(u.t, quieto ? 0 : (ahora - inicio) / 1000);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform2f(u.cur, cx, -cy);
      gl.uniform1f(u.mov, quieto ? 0 : 1);
      gl.uniform3f(u.base, actual.base[0], actual.base[1], actual.base[2]);
      gl.uniform4f(u.l1, actual.l1[0], actual.l1[1], actual.l1[2], actual.l1[3]);
      gl.uniform4f(u.l2, actual.l2[0], actual.l2[1], actual.l2[2], actual.l2[3]);
      gl.uniform3f(u.acc, actual.acc[0], actual.acc[1], actual.acc[2]);
      gl.uniform2f(u.c1, actual.c[0]!, actual.c[1]!);
      gl.uniform2f(u.c2, actual.c[2]!, actual.c[3]!);
      gl.uniform2f(u.c3, actual.c[4]!, actual.c[5]!);
      gl.uniform1f(u.polvo, 1);
      gl.uniform1f(u.pie, altoPie);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const bucle = (ahora: number) => {
      raf = 0;
      if (document.hidden) return;
      // En reposo el fondo flota despacio: basta con 30 cuadros por segundo. Durante un cambio, 60.
      if (t0 || ahora - ultimo > 30) { ultimo = ahora; pintar(ahora); }
      if (!quieto || t0) raf = requestAnimationFrame(bucle);
    };
    const despertar = () => { if (!raf) raf = requestAnimationFrame(bucle); };

    cambiar.current = () => {
      const n = objetivo();
      desde = actual; hacia = n; t0 = performance.now();
      durCambio = quieto ? DUR_CAMBIO_QUIETO : DUR_CAMBIO;
      despertar();
    };
    // El pie (aviso, tareas, caja del orbe) es sólido: abajo el fondo se funde a su mismo color, sin escalón.
    let altoPie = 0;
    const medirPie = () => {
      const pie = document.querySelector('.pie');
      const r = pie?.getBoundingClientRect();
      // T-053: solo si el pie es sólido. En vidrio (transparente) el color de la sección llega hasta abajo.
      const solido = pie ? getComputedStyle(pie).backgroundColor !== 'rgba(0, 0, 0, 0)' : false;
      altoPie = solido && r && r.height > 1 ? Math.max(0, innerHeight - r.top) : 0;
      despertar();
    };
    const ro = new ResizeObserver(medirPie);
    const pie = document.querySelector('.pie');
    if (pie) ro.observe(pie);
    medirPie();
    const mover = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; };
    const alMedir = () => { medir(); medirPie(); };
    // El tema (día/noche) cambia los tokens: se vuelve a leer.
    const obs = new MutationObserver(() => cambiar.current?.());
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    addEventListener('resize', alMedir);
    if (!quieto) addEventListener('pointermove', mover, { passive: true });
    document.addEventListener('visibilitychange', despertar);
    const perdido = (e: Event) => { e.preventDefault(); delete m.dataset.gl; cancelAnimationFrame(raf); };
    c.addEventListener('webglcontextlost', perdido);
    raf = requestAnimationFrame(bucle);
    return () => {
      cancelAnimationFrame(raf); obs.disconnect(); ro.disconnect(); cambiar.current = null;
      removeEventListener('resize', alMedir); removeEventListener('pointermove', mover);
      document.removeEventListener('visibilitychange', despertar);
      c.removeEventListener('webglcontextlost', perdido);
      delete m.dataset.gl; sonda.remove();
    };
  }, [quieto]);

  // Sección o subsección nueva: los tokens ya cambiaron en el DOM (data-seccion), el fondo viaja a ellos.
  // Pulido (trabones) · Se lee en el siguiente cuadro, no en el mismo commit de React: así el navegador calcula los
  // estilos una vez (antes los recalculaba a media escena entrando).
  useEffect(() => {
    const r = requestAnimationFrame(() => cambiar.current?.());
    return () => cancelAnimationFrame(r);
  }, [seccion, sub]);

  return (
    <div ref={marco} className="fondo" data-seccion={seccion} data-sub={sub} aria-hidden="true">
      <canvas ref={lienzo} className="fondo__lienzo" />
    </div>
  );
}
