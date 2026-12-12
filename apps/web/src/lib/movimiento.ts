// Lenguaje de movimiento ¡YAKéDO! v6 — continuo; cada elemento entra Y sale, easing largo (expo/power4),
// scrub suavizado (Lenis con lerp del token --suavizado).
// Rendimiento (v5, se conserva): el loader es CSS puro; la preparación se hace en pedazos y DESPUÉS de que la mano se dibujó;
// todo lo que dibuja cada cuadro va en UN bucle (gsap.ticker) y se pausa fuera de pantalla; el carril WebGL se arma al acercarse.
// v6 (Eddy): el logo del loader vuela a la barra y la portada entra coreografiada (orbe → titular por palabras → sub → botón);
// "Manejar tus [ícono] citas…" con íconos entre palabras que se dibujan (estilo Genie); recorrido en zigzag
// Hablas → Apartan → ¡Ya quedó! con línea que se dibuja; líneas de velocidad al bajar; plan que se inclina hacia el puntero.
// Para no dejar pantallas vacías: la última escena de cada sección fija NO se desvanece; la sección se va con el scroll.
// Mejora progresiva: todo es visible sin JS. Nunca se usa visibility:hidden en contenido (Tab no se salta nada).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CustomEase } from "gsap/CustomEase";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { montarOrbe, type OrbeVivo } from "./orbe";
import { montarCarril, type Carril } from "./carril";
import { montarColeccion } from "./coleccion";
import { montarVelocidad } from "./velocidad";
import { correrLoader } from "./loader";

const $ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) =>
  Array.from(raiz.querySelectorAll<T>(sel));
/** cede el hilo principal un momento (para no hacer una sola tarea larga) */
const respira = () => new Promise<void>((r) => setTimeout(r, 0));
/** espera hasta que la página lleve `ms` abierta (la mano del loader se dibuja sin que nadie le robe el hilo) */
const hasta = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms - performance.now())));
const conPuntero = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

let lenis: Lenis | null = null;
// v7 (Eddy: "las animaciones salen muy rápido"): todo más lento y suave.
// SCRUB = segundos que tarda la animación en alcanzar al scroll (interpolación por cuadro dentro del ticker de GSAP,
// el mismo único bucle de Lenis). Antes 1 → ahora 1.6. Entradas con curva "suave" = cubic-bezier(.22,1,.36,1);
// salidas con "suave-sale" (ida y vuelta, sin arrancón).
const SCRUB = 1.6;
/** alarga las duraciones con tiempo (no ligadas al scroll): ~1.4–1.5x */
const LENTO = 1.45;
const orbes = new Map<HTMLElement, OrbeVivo>();
let carril: Carril | null = null;

export function iniciar() {
  const raiz = document.documentElement;
  const conMov = raiz.classList.contains("mov");
  if (!conMov) {
    $$("[data-orbe]").forEach((o) => {
      const orbe = montarOrbe(o, false, Number(o.dataset.orbeN ?? 900));
      if (orbe) orbes.set(o, orbe);
    });
    const c = $("[data-carril]");
    if (c) montarCarril(c, false);
    return;
  }
  cinta();
  gsap.registerPlugin(ScrollTrigger, CustomEase);
  CustomEase.create("suave", ".22,1,.36,1");
  CustomEase.create("suave-sale", ".45,0,.25,1");
  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const lerp = parseFloat(getComputedStyle(raiz).getPropertyValue("--suavizado")) || 0.1;
    lenis = new Lenis({ autoRaf: false, anchors: true, lerp });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis?.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
    portadaEspera();

    // La preparación va en pedazos y empieza cuando la mano ya se dibujó: el loader (CSS) sigue fluido.
    const lista = (async () => {
      await hasta(1050);
      $$("[data-orbe]").forEach((o) => {
        const orbe = montarOrbe(o, true, Number(o.dataset.orbeN ?? 900));
        if (orbe) orbes.set(o, orbe);
      });
      await respira();
      const c = $("[data-carril]");
      if (c) carril = montarCarril(c, true);
      await respira();
      titulos();
      entradas();
      salidas();
      frase();
      portada();
      botones();
      await respira();
      recorrido();
      await respira();
      panel();
      plan();
      cierre();
      focoVisible();
      interaccion();
      const col = $("[data-coleccion]");
      if (col) {
        const cc = montarColeccion(col);
        ScrollTrigger.addEventListener("refresh", cc.medir);
      }
      await respira();
      // Las secciones fijas cambian dónde empieza todo lo que va después: se calculan primero.
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      await respira();
      const v = $("[data-velocidad]");
      if (v) montarVelocidad(v);
    })();

    correrLoader(lista, () => {
      lenis?.start();
      portadaEntra();
    });

    return () => {
      gsap.ticker.remove(tick);
      lenis?.destroy();
      lenis = null;
    };
  });

  // Si la persona activa "reducir movimiento" a media visita: quitamos todo lo que se mueve.
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => {
    if (e.matches) raiz.classList.remove("mov");
  });
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

/* ---------- Portada v6: mientras corre el loader, todo espera en su punto de partida (sin cortes al salir) ---------- */
const DESDE_ICO = [
  [-60, -30], [60, -40], [-50, -20], [50, -20], [-80, 20],
  [80, 10], [-50, 50], [50, 50], [-30, 60], [30, 60],
];
function portadaEspera() {
  gsap.set("#orbe-portada", { opacity: 0 });
  gsap.set("[data-portada-orbe]", { scale: 0.55 });
  gsap.set("[data-portada-palabra]", { yPercent: 118, rotation: 7, transformOrigin: "0% 100%" });
  gsap.set("[data-portada-sub]", { y: 26, opacity: 0, clipPath: "inset(0 100% 0 0)" });
  gsap.set("[data-portada-boton]", { y: 24, opacity: 0, scale: 0.88 });
  gsap.set("[data-portada-ico]", {
    x: (i: number) => DESDE_ICO[i]?.[0] ?? 0,
    y: (i: number) => DESDE_ICO[i]?.[1] ?? 0,
    scale: 0.5,
    opacity: 0,
    rotation: (i: number) => (i % 2 ? 14 : -14),
  });
}

/* Tras el loader (mientras el logo vuela a la barra): el orbe despierta (aparece, crece, se sorprende y sonríe),
   el titular sube palabra por palabra desde su máscara, la línea de abajo se descubre de izquierda a derecha,
   el botón llega con un rebotito y los íconos se acomodan flotando. */
function portadaEntra() {
  const orbeEl = $("#orbe-portada");
  const orbe = orbeEl ? orbes.get(orbeEl) : undefined;
  const tl = gsap.timeline({ delay: 0.25 });
  tl.to("#orbe-portada", { opacity: 1, duration: 0.9, ease: "power2.out" }, 0)
    .to("[data-portada-orbe]", { scale: 1, duration: 1.9, ease: "expo.out" }, 0)
    .call(() => orbe?.expresion("sorpresa", false), [], 0.15)
    .call(() => orbe?.expresion("feliz", false), [], 1.3)
    .to("[data-portada-palabra]", { yPercent: 0, rotation: 0, duration: 1.25, stagger: 0.09, ease: "expo.out" }, 0.45)
    .to("[data-portada-sub]", { y: 0, opacity: 1, clipPath: "inset(0 0% 0 0)", duration: 1.1, ease: "power3.out" }, 1.0)
    .to("[data-portada-boton]", { y: 0, opacity: 1, scale: 1, duration: 0.9, ease: "back.out(1.7)" }, 1.25)
    .to("[data-portada-ico]", { x: 0, y: 0, scale: 1, opacity: 1, rotation: 0, duration: 1.8, stagger: 0.08, ease: "expo.out" }, 0.6)
    .set("[data-portada-sub]", { clearProps: "clipPath" });
  tl.timeScale(1 / LENTO); // v7: misma coreografía, 1.45x más pausada
  return tl;
}

function portada() {
  const sec = $("#inicio");
  const orbeEl = $("#orbe-portada");
  if (!sec || !orbeEl) return;
  const orbe = orbes.get(orbeEl);
  lenis?.on("scroll", (l: Lenis) => orbe?.impulso(Math.abs(l.velocity) / 40));
  // salida: el orbe sube y crece un poco; el texto se va; los íconos se apartan hacia los lados
  const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: SCRUB } });
  // (fromTo sin render inmediato: la portada se crea mientras todo espera escondido por el loader)
  tl.to(orbeEl, { yPercent: -14, scale: 1.12, ease: "none" }, 0)
    .to("#titulo-portada", { y: -70, opacity: 0, ease: "none" }, 0)
    .fromTo(["[data-portada-sub]", "[data-portada-boton]"], { y: 0, opacity: 1 }, { y: -70, opacity: 0, stagger: 0.06, ease: "none", immediateRender: false }, 0.06)
    .fromTo("[data-portada-ico]", { x: 0, y: 0, opacity: 1 }, { x: (i: number) => (i % 2 ? 120 : -120), y: -90, opacity: 0, ease: "none", immediateRender: false }, 0);
}

/* ---------- Títulos (estilo Savor): líneas enmascaradas que suben desde abajo de su línea, en dos tiempos:
   la primera parte de la frase llega primero y la otra se completa después, con el scroll ---------- */
function titulos() {
  $$("[data-titulo]:not([data-escalera])").forEach((h) => {
    const ps = $$(".palabra", h);
    if (!ps.length) return;
    let corte = ps.findIndex((p, i) => i < ps.length - 1 && /[.,?!:]$/.test(p.textContent ?? ""));
    corte = corte >= 0 ? corte + 1 : Math.ceil(ps.length / 2);
    const a = ps.slice(0, corte);
    const b = ps.slice(corte);
    gsap.from(a, {
      yPercent: 130,
      rotation: 2,
      stagger: 0.1,
      ease: "suave",
      scrollTrigger: { trigger: h, start: "top 98%", end: "top 54%", scrub: SCRUB },
    });
    if (b.length)
      gsap.from(b, {
        yPercent: 130,
        rotation: 2,
        stagger: 0.1,
        ease: "suave",
        scrollTrigger: { trigger: h, start: "top 86%", end: "top 40%", scrub: SCRUB },
      });
  });
}

function entradas() {
  $$("[data-entra]").forEach((el) => {
    gsap.from(el, {
      y: 50,
      opacity: 0,
      ease: "suave",
      scrollTrigger: { trigger: el, start: "top 98%", end: "top 56%", scrub: SCRUB },
    });
  });
}

// Salida: sube, se encoge y se desvanece mientras se va.
function salidas() {
  $$("[data-salida]").forEach((el) => {
    gsap.to(el, {
      y: -70,
      scale: 0.98,
      opacity: 0,
      ease: "suave-sale",
      scrollTrigger: { trigger: el, start: "bottom 46%", end: "bottom -14%", scrub: SCRUB },
    });
  });
}

/* ---------- "Manejar tus [ícono] citas…" (Genie "create"), v8 (Eddy: "sale muy rápido; más smooth"):
   1) ENTRA mientras sube hasta el centro: cada letra se crea (sube desde abajo de su línea, crece y se endereza) y cada
      ícono se dibuja girando; escalonado amplio, curvas seno (sin arrancones).
   2) Se QUEDA FIJA al centro un tramo (pin) para leerse completa; respira apenas (crece 3%) para que el scroll no se sienta muerto.
   3) SALE palabra por palabra hacia arriba, repartida en más de una pantalla de scroll, todavía fija. Luego la sección sigue. ---------- */
function frase() {
  const h = $("[data-frase]");
  if (!h) return;
  const vista = $(".frase__vista", h);
  if (!vista) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: h, start: "top 96%", end: "center 50%", scrub: SCRUB } });
  let t = 0;
  // piezas en orden de lectura: cada palabra (sus letras) o cada ícono
  const piezas: { ico?: HTMLElement; letras?: HTMLElement[] }[] = [];
  Array.from(vista.children).forEach((n) => {
    const el = n as HTMLElement;
    if (el.hasAttribute("data-frase-ico")) {
      piezas.push({ ico: el });
      tl.fromTo(el, { scale: 0, rotation: -70 }, { scale: 1, rotation: 0, duration: 1.3, ease: "back.out(1.3)" }, t)
        .fromTo($$("[data-trazo]", el), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.3, stagger: 0.12, ease: "sine.inOut" }, t + 0.1);
      t += 0.45;
    } else {
      const ls = $$("[data-frase-l]", el);
      piezas.push({ letras: ls });
      tl.fromTo(
        ls,
        { yPercent: 115, scale: 0.4, rotation: -12, opacity: 0 },
        { yPercent: 0, scale: 1, rotation: 0, opacity: 1, duration: 1.1, stagger: 0.07, ease: "sine.out" },
        t,
      );
      t += 0.3 + ls.length * 0.06;
    }
  });
  // fija al centro: primero se lee (respira), luego sale palabra por palabra
  const sal = gsap.timeline({
    defaults: { ease: "sine.inOut" },
    scrollTrigger: { trigger: h, pin: true, start: "center 50%", end: () => `+=${innerHeight * 1.45}`, scrub: SCRUB, refreshPriority: 2 },
  });
  const PASO = 0.42;
  const DUR = 1.5;
  const salida = (piezas.length - 1) * PASO + DUR;
  const lectura = salida * 0.55; // ≈ 0.5 pantallas de lectura quieta (de ~1.45)
  sal.fromTo(vista, { scale: 1 }, { scale: 1.03, duration: lectura, ease: "none" }, 0);
  piezas.forEach((pz, i) => {
    const pos = lectura + i * PASO;
    if (pz.letras)
      sal.fromTo(pz.letras, { yPercent: 0, rotation: 0, opacity: 1 }, { yPercent: -115, rotation: 6, opacity: 0, duration: DUR, stagger: 0.05, immediateRender: false }, pos);
    else if (pz.ico)
      sal.fromTo(pz.ico, { scale: 1, rotation: 0, opacity: 1 }, { scale: 0.3, rotation: 50, opacity: 0, duration: DUR, immediateRender: false }, pos);
  });
}

/* ---------- Recorrido Hablas → Apartan → ¡Ya quedó!: cada parada entra desde su lado (letras que se arman, ícono que se dibuja,
   chispitas, la línea de El Güero) y sale hacia arriba. Una línea de colores une las paradas y se dibuja con el scroll;
   una bolita marca la punta. ---------- */
function recorrido() {
  const sec = $("[data-recorrido]");
  if (!sec) return;
  const svg = $<SVGSVGElement>("[data-ruta]", sec);
  const grupo = $<SVGGElement>("[data-ruta-tramos]", sec);
  const punta = $<SVGCircleElement>("[data-ruta-punta]", sec);
  const grad = $<SVGLinearGradientElement>("[data-ruta-grad]", sec);
  const anclas = $$("[data-ruta-ancla]", sec);
  // posición sin transformaciones (offsets), medida al cargar y en cada refresh, nunca cuadro a cuadro
  const enSec = (el: HTMLElement) => {
    let x = 0, y = 0;
    let e: HTMLElement | null = el;
    while (e && e !== sec) {
      x += e.offsetLeft;
      y += e.offsetTop;
      e = e.offsetParent as HTMLElement | null;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  // un trazo por tramo (el patrón de guiones se reinicia en cada subcamino, así que no sirve un solo <path> con saltos)
  let tramos: { el: SVGPathElement; ini: number; largo: number }[] = [];
  let total = 1;
  let avance = 0;
  const pintar = () => {
    if (!punta) return;
    const hecho = avance * total;
    let cabeza: DOMPoint | null = null;
    for (const t of tramos) {
      const f = Math.max(0, Math.min(1, (hecho - t.ini) / t.largo));
      t.el.style.strokeDashoffset = String(t.largo * (1 - f));
      if (f > 0 && (f < 1 || t === tramos[tramos.length - 1])) cabeza = t.el.getPointAtLength(t.largo * f);
    }
    if (cabeza) {
      punta.setAttribute("cx", cabeza.x.toFixed(1));
      punta.setAttribute("cy", cabeza.y.toFixed(1));
    }
    punta.style.opacity = cabeza ? "1" : "0";
  };
  const trazar = () => {
    if (!svg || !grupo) return;
    const W = sec.offsetWidth;
    const H = sec.offsetHeight;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    grad?.setAttribute("y2", String(H));
    const cajas = anclas.map(enSec);
    const sep = 14;
    grupo.replaceChildren();
    tramos = [];
    total = 0;
    for (let i = 0; i < cajas.length - 1; i++) {
      const a = cajas[i]!;
      const b = cajas[i + 1]!;
      const x0 = a.x + a.w / 2, y0 = a.y + a.h + sep;
      const x1 = b.x + b.w / 2, y1 = b.y - sep;
      const dy = y1 - y0;
      const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
      el.setAttribute("d", `M${x0.toFixed(1)} ${y0.toFixed(1)} C${x0.toFixed(1)} ${(y0 + dy * 0.62).toFixed(1)} ${x1.toFixed(1)} ${(y1 - dy * 0.62).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`);
      grupo.append(el);
      const largo = el.getTotalLength() || 1;
      el.style.strokeDasharray = `${largo} ${largo}`;
      tramos.push({ el, ini: total, largo });
      total += largo;
    }
    total = total || 1;
    pintar();
  };
  trazar();
  ScrollTrigger.addEventListener("refresh", trazar);
  const estado = { p: 0 };
  gsap.to(estado, {
    p: 1,
    ease: "none",
    scrollTrigger: { trigger: sec, start: "top 62%", end: "bottom 72%", scrub: SCRUB },
    onUpdate: () => {
      avance = estado.p;
      pintar();
    },
  });

  $$("[data-parada]", sec).forEach((parada, i) => {
    const lado = i % 2 === 0 ? -1 : 1;
    const letras = $$("[data-parada-l]", parada);
    const ico = $("[data-parada-ico]", parada);
    const trazos = ico ? $$("[data-trazo]", ico) : [];
    const chispas = $$("[data-chispa]", parada);
    const ejemplo = $("[data-parada-ejemplo]", parada);
    const r = () => (ico ? ico.offsetWidth * 0.5 : 40);
    // entra mientras sube desde abajo de la pantalla (termina antes de llegar al centro)…
    const tl = gsap.timeline({
      defaults: { ease: "suave" },
      scrollTrigger: { trigger: parada, start: "top 100%", end: "center 54%", scrub: SCRUB },
    });
    tl.fromTo(parada, { xPercent: lado * 10 }, { xPercent: 0, duration: 0.9 }, 0)
      .fromTo(letras, { yPercent: 125, rotation: lado * 8 }, { yPercent: 0, rotation: 0, duration: 0.6, stagger: { each: 0.07, from: lado < 0 ? "start" : "end" } }, 0.08);
    if (ico) tl.fromTo(ico, { scale: 0.35, rotation: lado * -40 }, { scale: 1, rotation: 0, duration: 0.8, ease: "back.out(1.6)" }, 0);
    tl.fromTo(trazos, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.75, stagger: 0.08, ease: "power2.inOut" }, 0.04)
      .fromTo(chispas, { x: () => r() * 0.7, scaleX: 0, opacity: 1 }, { x: () => r() * 1.05, scaleX: 1, duration: 0.18, ease: "power2.out" }, 0.62)
      .to(chispas, { x: () => r() * 1.45, scaleX: 0, opacity: 0, duration: 0.2, ease: "power2.in" }, 0.8);
    if (ejemplo) tl.fromTo(ejemplo, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, 0.45);
    // …y sale hacia arriba cuando ya pasó la parte alta de la pantalla
    const sal = gsap.timeline({
      defaults: { ease: "suave-sale" },
      scrollTrigger: { trigger: parada, start: "top 28%", end: "bottom -18%", scrub: SCRUB },
    });
    sal.fromTo(letras, { yPercent: 0 }, { yPercent: -125, duration: 0.8, stagger: { each: 0.06, from: lado < 0 ? "start" : "end" }, immediateRender: false }, 0);
    if (ejemplo) sal.fromTo(ejemplo, { y: 0, opacity: 1 }, { y: -24, opacity: 0, duration: 0.5, immediateRender: false }, 0);
    if (ico) sal.fromTo(ico, { scale: 1, opacity: 1, rotation: 0 }, { scale: 0.6, opacity: 0, rotation: lado * 30, duration: 0.6, immediateRender: false }, 0.05);
  });
}

/* ---------- Botón "Pruébalo gratis": magnético (se acerca al puntero) y el texto lo sigue un poco más ---------- */
function botones() {
  if (!conPuntero()) return;
  $$("[data-boton]").forEach((b) => {
    const tx = $("[data-boton-texto]", b);
    const bx = gsap.quickTo(b, "x", { duration: 0.7, ease: "power3" });
    const by = gsap.quickTo(b, "y", { duration: 0.7, ease: "power3" });
    const lx = tx ? gsap.quickTo(tx, "x", { duration: 0.7, ease: "power3" }) : null;
    const ly = tx ? gsap.quickTo(tx, "y", { duration: 0.7, ease: "power3" }) : null;
    b.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      bx(dx * 0.28);
      by(dy * 0.4);
      lx?.(dx * 0.1);
      ly?.(dy * 0.14);
    });
    b.addEventListener("pointerleave", () => {
      bx(0);
      by(0);
      lx?.(0);
      ly?.(0);
    });
  });
}

/* ---------- Panel: la sección se queda fija y el scroll LLEVA el carril de forma continua: sin mesetas muertas,
   cada giro de la rueda lo mueve (curva suave que nunca se queda quieta). El carril le pone inercia. ---------- */
function panel() {
  const sec = $("[data-pin-panel]");
  if (!sec || !carril) return;
  const n = carril.total;
  const c = carril;
  gsap.from($("[data-carril]", sec), {
    y: 80,
    opacity: 0,
    ease: "suave",
    scrollTrigger: { trigger: sec, start: "top 92%", end: "top 18%", scrub: SCRUB },
  });
  // mitad lineal + mitad smoothstep: se asienta un poco en cada pantalla pero la pendiente nunca es cero
  const curva = (x: number) => 0.45 * x + 0.55 * x * x * (3 - 2 * x);
  ScrollTrigger.create({
    trigger: sec,
    pin: true,
    start: "top top",
    end: `+=${n * 55}%`,
    refreshPriority: 1,
    onUpdate: (s) => {
      const p = s.progress * (n - 1);
      const k = Math.min(n - 2, Math.floor(p));
      c.seguir(k + curva(p - k));
    },
  });
}

/* ---------- Plan v8: las columnas suben (con un poco de profundidad), una por una; la ESTRELLA llega girando con rebote
   (la de contorno se dibuja, el anillo de Negocio se traza) y el PRECIO se arma carácter por carácter en escalera, rápido
   (~0.5 s, con tiempo y no con el scroll: así nunca se queda "contando"). Al regresar, el precio se desarma. ---------- */
function plan() {
  const sec = $("[data-pin-plan]");
  if (!sec) return;
  const cols = $$("[data-plan-col]", sec);
  const linea = $(".plan__linea", sec);
  /** precio en escalera: cada carácter sube desde abajo de su línea, uno tras otro (≈0.5 s en total) */
  const precio = (c: HTMLElement) => {
    const ds = $$("[data-plan-d]", c);
    return gsap
      .timeline({ paused: true })
      .fromTo(ds, { yPercent: 110, rotation: 8, opacity: 0 }, { yPercent: 0, rotation: 0, opacity: 1, duration: 0.34, stagger: 0.06, ease: "power3.out" });
  };
  /** cuando la línea de tiempo con scroll pasa `en`, el precio se arma; si regresa, se desarma */
  const vigila = (tl: gsap.core.Timeline, precios: { anim: gsap.core.Timeline; en: number }[]) =>
    tl.eventCallback("onUpdate", () => {
      precios.forEach((p) => {
        if (tl.time() >= p.en) {
          if (p.anim.reversed() || p.anim.progress() < 1) p.anim.timeScale(1).play();
        } else if (p.anim.progress() > 0) p.anim.timeScale(1.6).reverse();
      });
    });
  const entra = (tl: gsap.core.Timeline, c: HTMLElement, pos: number) => {
    const est = $("[data-plan-estrella]", c);
    tl.fromTo(c, { y: 120, z: -200, rotationX: 24, opacity: 0 }, { y: 0, z: 0, rotationX: 0, opacity: 1, duration: 1.4, ease: "suave" }, pos);
    if (est) tl.fromTo(est, { scale: 0, rotation: -200 }, { scale: 1, rotation: 0, duration: 1.3, ease: "back.out(1.7)" }, pos + 0.15);
    const trazos = $$("[data-estrella-trazo]", c);
    if (trazos.length) tl.fromTo(trazos, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, ease: "power2.inOut" }, pos + 0.25);
    tl.from($$("[data-plan-item]", c), { x: -18, opacity: 0, stagger: 0.14, duration: 0.65 }, pos + 0.7);
    return pos + 0.55; // aquí se arma el precio
  };
  const mm = gsap.matchMedia();
  mm.add("(min-width: 60rem)", () => {
    const tl = gsap.timeline({
      defaults: { ease: "suave" },
      scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=230%", scrub: SCRUB, refreshPriority: 0.5 },
    });
    const precios = cols.map((c, i) => ({ anim: precio(c), en: entra(tl, c, i * 1.1) }));
    if (linea) tl.from(linea, { opacity: 0, y: 20, duration: 0.7 });
    tl.to({}, { duration: 0.4 }); // sin desvanecer: la sección se va con el scroll (nada de pantalla vacía)
    vigila(tl, precios);
  });
  mm.add("(max-width: 59.99rem)", () => {
    cols.forEach((c) => {
      const tl = gsap.timeline({ defaults: { ease: "suave" }, scrollTrigger: { trigger: c, start: "top 100%", end: "top 36%", scrub: SCRUB } });
      vigila(tl, [{ anim: precio(c), en: entra(tl, c, 0) }]);
    });
  });
}

/* ---------- Cierre: el wordmark se arma letra por letra de borde a borde; el orbe se asoma.
   (la manecilla de la é gigante da vueltas sola con CSS, ver Cierre.astro) ---------- */
function cierre() {
  const asoma = $("[data-orbe-asoma] .orbe");
  if (asoma)
    gsap.fromTo(asoma, { yPercent: 75 }, { yPercent: 6, ease: "suave", scrollTrigger: { trigger: ".cierre__marca", start: "top bottom", end: "bottom bottom", scrub: SCRUB } });
  const logo = $("[data-logo-gigante]");
  if (logo) {
    gsap.from($$(".logo__letra", logo), {
      yPercent: 110,
      rotation: (i: number) => (i % 2 ? 8 : -8),
      stagger: 0.16,
      ease: "suave",
      scrollTrigger: { trigger: logo, start: "top bottom", end: "bottom bottom", scrub: SCRUB },
    });
  }
  $$("#contenido [data-boton-crece]").forEach((b) => {
    gsap.fromTo(b, { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, ease: "suave", scrollTrigger: { trigger: b, start: "top bottom", end: "center 52%", scrub: SCRUB } });
  });
}

/* ---------- v6 Interacción con el puntero (solo mouse; nunca en táctil ni con reduced motion):
   · plan: cada columna se inclina hacia el puntero y se levanta (capa interna, no choca con la entrada)
   · portada: los íconos flotantes se apartan del puntero con profundidad (paralaje)
   · recorrido: el ícono de cada parada se asoma hacia el puntero (magnético suave) ---------- */
function interaccion() {
  if (!conPuntero()) return;
  $$("[data-plan-col]").forEach((col) => {
    const t = $("[data-plan-tilt]", col);
    if (!t) return;
    const rx = gsap.quickTo(t, "rotationX", { duration: 0.85, ease: "power3" });
    const ry = gsap.quickTo(t, "rotationY", { duration: 0.85, ease: "power3" });
    const ty = gsap.quickTo(t, "y", { duration: 0.85, ease: "power3" });
    col.addEventListener("pointermove", (e) => {
      const r = col.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      rx(-y * 9);
      ry(x * 11);
      ty(-10);
    });
    col.addEventListener("pointerleave", () => {
      rx(0);
      ry(0);
      ty(0);
    });
  });

  const pars = $$("[data-par]");
  const movs = pars.map((p) => ({
    x: gsap.quickTo(p, "x", { duration: 1.5, ease: "power3" }),
    y: gsap.quickTo(p, "y", { duration: 1.5, ease: "power3" }),
    k: Number(p.dataset.par) || 1,
  }));
  const portadaSec = $("#inicio");
  if (portadaSec && movs.length)
    portadaSec.addEventListener("pointermove", (e) => {
      const x = e.clientX / innerWidth - 0.5;
      const y = e.clientY / innerHeight - 0.5;
      movs.forEach((m) => {
        m.x(-x * 38 * m.k);
        m.y(-y * 30 * m.k);
      });
    });

  $$("[data-parada-ico] .ico").forEach((ico) => {
    const parada = ico.closest<HTMLElement>("[data-parada]");
    if (!parada) return;
    const mx = gsap.quickTo(ico, "x", { duration: 1.1, ease: "power3" });
    const my = gsap.quickTo(ico, "y", { duration: 1.1, ease: "power3" });
    const rot = gsap.quickTo(ico, "rotation", { duration: 1.1, ease: "power3" });
    parada.addEventListener("pointermove", (e) => {
      const r = ico.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      mx(gsap.utils.clamp(-18, 18, dx * 0.08));
      my(gsap.utils.clamp(-18, 18, dy * 0.08));
      rot(gsap.utils.clamp(-12, 12, dx * 0.03));
    });
    parada.addEventListener("pointerleave", () => {
      mx(0);
      my(0);
      rot(0);
    });
  });
}

/* ---------- Cinta: botón de pausa (además de hover y foco) ---------- */
function cinta() {
  const c = $("[data-cinta]");
  const b = $<HTMLButtonElement>("[data-cinta-pausa]", c ?? document);
  if (!c || !b) return;
  b.addEventListener("click", () => {
    const pausada = c.classList.toggle("en-pausa");
    b.setAttribute("aria-pressed", String(pausada));
    b.querySelector(".sr-only")!.textContent = pausada ? "Reanudar la cinta de giros" : "Pausar la cinta de giros";
  });
}

/* ---------- Tab: lo enfocado siempre queda a la vista (no a media animación) ---------- */
function focoVisible() {
  document.addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement;
    if (!el || el === document.body || el.closest("[data-barra], dialog")) return;
    // Solo con teclado (Tab): con mouse o dedo, mover la página al apretar hace que el clic caiga fuera del botón.
    if (!el.matches(":focus-visible")) return;
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.2 || r.bottom > innerHeight * 0.6) {
      lenis?.scrollTo(scrollY + r.top - innerHeight * 0.35, { immediate: true, force: true });
      ScrollTrigger.update();
    }
  });
}
