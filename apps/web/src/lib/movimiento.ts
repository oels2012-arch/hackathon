// Lenguaje de movimiento ¡YAKéDO! v4 — menos secciones, una sola historia, continuo; cada elemento entra Y sale,
// easing largo (expo/power4) y scrub suavizado (Lenis con lerp del token --suavizado; nada de saltos):
// portada: el orbe se asienta, titular por palabras, íconos que flotan · títulos: líneas enmascaradas en dos tiempos (Savor) ·
// video: la historia de El Güero de punta a punta, una composición que se transforma con el scroll ·
// gigantes: una palabra a la vez, cada una sale antes de que entre la otra · panel: carril curvo WebGL llevado por el scroll
// (una acción por pantalla, con inercia) · giros: la colección se abre · plan: llega desde el fondo con profundidad ·
// cierre: el wordmark se arma de borde a borde y el orbe se asoma.
// Mejora progresiva: todo es visible sin JS. Nunca se usa visibility:hidden en contenido (Tab no se salta nada).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { montarOrbe, type Orbe, type Expresion } from "./orbe";
import { montarCarril, type Carril } from "./carril";
import { montarColeccion } from "./coleccion";
import { montarVoz } from "./voz";
import { correrLoader } from "./loader";

const $ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) =>
  Array.from(raiz.querySelectorAll<T>(sel));

let lenis: Lenis | null = null;
const orbes = new Map<HTMLElement, Orbe>();
let carril: Carril | null = null;

export function iniciar() {
  const raiz = document.documentElement;
  const conMov = raiz.classList.contains("mov");

  // Lo que funciona igual con o sin movimiento
  $$("[data-orbe]").forEach((o) => {
    const orbe = montarOrbe(o, conMov, Number(o.dataset.orbeN ?? 900));
    if (orbe) orbes.set(o, orbe);
  });
  const c = $("[data-carril]");
  if (c) carril = montarCarril(c, conMov);
  if (!conMov) return;

  cinta();
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const lerp = parseFloat(getComputedStyle(raiz).getPropertyValue("--suavizado")) || 0.075;
    lenis = new Lenis({ autoRaf: false, anchors: true, lerp });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis?.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    titulos();
    entradas();
    salidas();
    vuelan();
    portada();
    video();
    gigantes();
    panel();
    plan();
    cierre();
    focoVisible();
    const col = $("[data-coleccion]");
    if (col) {
      const cc = montarColeccion(col);
      ScrollTrigger.addEventListener("refresh", cc.medir);
    }
    // Las secciones fijas cambian dónde empieza todo lo que va después: se calculan primero.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    lenis.stop();
    correrLoader(() => {
      document.documentElement.classList.add("cargado");
      lenis?.start();
      ScrollTrigger.refresh();
    }, portadaEntra);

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

/* ---------- Portada: tras el loader el orbe se asienta, el titular entra por palabras y los íconos se acomodan flotando ---------- */
function portadaEntra() {
  const desde = [
    [-60, -30],
    [60, -40],
    [-80, 20],
    [80, 10],
    [-50, 50],
    [50, 50],
  ];
  const tl = gsap.timeline();
  tl.fromTo("[data-portada-orbe]", { scale: 0.88 }, { scale: 1, duration: 1.6, ease: "expo.out" }, 0)
    .from("[data-portada-palabra]", { yPercent: 110, duration: 1.15, stagger: 0.08, ease: "expo.out" }, 0.1)
    .from("[data-portada-sub]", { y: 28, opacity: 0, duration: 1.2, ease: "expo.out" }, 0.45)
    .from("[data-portada-boton]", { y: 22, opacity: 0, duration: 1.2, ease: "expo.out" }, 0.6)
    .from(
      "[data-portada-ico]",
      {
        x: (i: number) => desde[i]?.[0] ?? 0,
        y: (i: number) => desde[i]?.[1] ?? 0,
        scale: 0.55,
        opacity: 0,
        rotation: (i: number) => (i % 2 ? 14 : -14),
        duration: 1.8,
        stagger: 0.09,
        ease: "expo.out",
      },
      0.2,
    );
  return tl;
}

function portada() {
  const sec = $("#inicio");
  const orbeEl = $("#orbe-portada");
  if (!sec || !orbeEl) return;
  const orbe = orbes.get(orbeEl);
  lenis?.on("scroll", (l: Lenis) => orbe?.impulso(Math.abs(l.velocity) / 40));
  // salida: el orbe sube y crece un poco; el texto se va; los íconos se apartan hacia los lados
  const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: 1 } });
  tl.to(orbeEl, { yPercent: -14, scale: 1.12, ease: "none" }, 0)
    .to(["#titulo-portada", "[data-portada-sub]", "[data-portada-boton]"], { y: -70, opacity: 0, stagger: 0.06, ease: "none" }, 0)
    .to("[data-portada-ico]", { x: (i: number) => (i % 2 ? 120 : -120), y: -90, opacity: 0, ease: "none" }, 0);
}

/* ---------- Títulos (estilo Savor): líneas enmascaradas que suben desde abajo de su línea, en dos tiempos:
   la primera parte de la frase llega primero y la otra se completa después, con el scroll ---------- */
function titulos() {
  $$("[data-titulo]").forEach((h) => {
    const ps = $$(".palabra", h);
    if (!ps.length) return;
    let corte = ps.findIndex((p, i) => i < ps.length - 1 && /[.,?!:]$/.test(p.textContent ?? ""));
    corte = corte >= 0 ? corte + 1 : Math.ceil(ps.length / 2);
    const a = ps.slice(0, corte);
    const b = ps.slice(corte);
    gsap.from(a, {
      yPercent: 130,
      rotation: 2,
      stagger: 0.07,
      ease: "power4.out",
      scrollTrigger: { trigger: h, start: "top 94%", end: "top 64%", scrub: 1 },
    });
    if (b.length)
      gsap.from(b, {
        yPercent: 130,
        rotation: 2,
        stagger: 0.07,
        ease: "power4.out",
        scrollTrigger: { trigger: h, start: "top 80%", end: "top 48%", scrub: 1 },
      });
  });
}

function entradas() {
  $$("[data-entra]").forEach((el) => {
    gsap.from(el, {
      y: 50,
      opacity: 0,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 94%", end: "top 66%", scrub: 1 },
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
      ease: "none",
      scrollTrigger: { trigger: el, start: "bottom 38%", end: "bottom -2%", scrub: 1 },
    });
  });
}

/* ---------- Íconos sueltos que flotan a su lugar ---------- */
function vuelan() {
  $$("section").forEach((sec) => {
    const icos = $$("[data-vuela]", sec);
    if (!icos.length) return;
    gsap.from(icos, {
      x: (i: number) => (i % 2 ? 140 : -140),
      y: 160,
      rotation: (i: number) => (i % 2 ? 40 : -40),
      scale: 0.4,
      opacity: 0,
      stagger: 0.08,
      ease: "power3.out",
      scrollTrigger: { trigger: sec, start: "top 85%", end: "top 25%", scrub: 1 },
    });
  });
}

/* ---------- Video de ejemplo: una composición fija que se transforma con el scroll ---------- */
function video() {
  const sec = $("[data-pin-video]");
  if (!sec) return;
  const esc = $$("[data-escena]", sec);
  const orbeEl = $("#orbe-video", sec);
  const orbe = orbeEl ? orbes.get(orbeEl) : undefined;
  const lienzo = $<HTMLCanvasElement>("[data-voz]", sec);
  const boca = $("[data-boca]", sec);
  const voz = lienzo && boca && orbeEl ? montarVoz(lienzo, boca, orbeEl) : null;
  const en = (i: number, s: string) => $$(s, esc[i]!);

  // marcas de expresión y voz a lo largo de la línea de tiempo
  const marcas: { t: number; e: Expresion; voz: number; sentido: 1 | -1 }[] = [];
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  const marca = (e: Expresion, v = 0, sentido: 1 | -1 = 1) => marcas.push({ t: tl.duration(), e, voz: v, sentido });
  const pausa = (d = 0.45) => tl.to({}, { duration: d });
  const habla = (i: number) => tl.from(en(i, "[data-w]"), { opacity: 0, y: 8, duration: 0.14, stagger: 0.045, ease: "power2.out" });
  const entra = (i: number) => {
    if (i > 0) tl.to(esc[i - 1]!, { opacity: 0, y: -14, duration: 0.35, ease: "power2.inOut" });
    tl.fromTo(esc[i]!, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4 }, i > 0 ? "<0.12" : 0);
    tl.from(en(i, "[data-v-sub]"), { yPercent: 60, opacity: 0, duration: 0.4 }, "<");
  };
  const aparece = (sel: string, i: number, extra: gsap.TweenVars = {}, pos: gsap.Position = ">") =>
    tl.from(en(i, sel), { y: 18, opacity: 0, stagger: 0.12, duration: 0.4, ...extra }, pos);

  // 0 · Don Beto le cuenta su negocio
  marca("normal");
  entra(0);
  marca("normal", 1, 1);
  habla(0);
  marca("pensando", 0);
  aparece("[data-v]", 0, {}, "+=0.15");
  marca("feliz");
  pausa();
  // 1 · sube la foto de sus precios: la lee y salen los servicios
  entra(1);
  marca("normal", 1, 1);
  habla(1);
  marca("pensando", 0);
  tl.from(en(1, "[data-v-foto]"), { x: -50, rotation: -14, opacity: 0, duration: 0.5 }, "<0.1")
    .fromTo(en(1, "[data-v-escaneo]"), { opacity: 1, top: "0%" }, { top: "100%", duration: 0.6, ease: "none" })
    .to(en(1, "[data-v-escaneo]"), { opacity: 0, duration: 0.1 });
  marca("sorpresa");
  aparece("[data-v]", 1, { x: -20, y: 0 });
  marca("feliz");
  pausa();
  // 2 · su página ya quedó (habla el orbe)
  entra(2);
  marca("feliz", 1, -1);
  habla(2);
  marca("feliz", 0);
  aparece("[data-v]", 2, { y: 24, stagger: 0.1 });
  pausa();
  // 3 · Carlos aparta + calendario
  entra(3);
  marca("normal", 1, -1);
  habla(3);
  marca("normal", 0);
  aparece("[data-v]", 3, { y: 0, scale: 0.85, ease: "back.out(1.8)" });
  marca("feliz");
  pausa();
  // 4 · Carlos cancela: queda un hueco
  entra(4);
  marca("sorpresa", 1, -1);
  habla(4);
  marca("sorpresa", 0);
  aparece(".v-agenda__fila", 4, { x: 24, y: 0, stagger: 0.08 }, "<0.1");
  tl.from(en(4, "[data-v-tacha]"), { scaleX: 0, duration: 0.35 }).from(en(4, "[data-v-libre]"), { x: 16, opacity: 0, duration: 0.3 });
  marca("pensando");
  pausa(0.3);
  // 5 · la lista de espera lo llena ("¿Le aviso?" → "Sí")
  entra(5);
  marca("normal", 1, -1);
  habla(5);
  marca("normal", 0);
  tl.from(en(5, "[data-v-resp]"), { y: 14, opacity: 0, duration: 0.35 }, "+=0.1");
  marca("normal", 0.8, 1);
  tl.to({}, { duration: 0.25 });
  marca("feliz", 0);
  tl.from(en(5, "[data-v-entra]"), { x: 20, opacity: 0, duration: 0.4 }).from(en(5, "[data-v-marca]"), { scaleY: 0, duration: 0.35 }, "<");
  pausa();
  // 6 · ¿cómo nos fue esta semana? → gráfica por barbero
  entra(6);
  marca("normal", 1, 1);
  habla(6);
  marca("pensando", 0);
  aparece("[data-v]", 6, {}, "+=0.1");
  tl.from(en(6, "[data-v-arco]"), {
    strokeDashoffset: (_: number, el: Element) => Number((el as HTMLElement).style.getPropertyValue("--f")) || 0.8,
    stagger: 0.18,
    duration: 0.9,
    ease: "power3.inOut",
  }, "<0.1");
  tl.from(en(6, ".v-anillos__svg"), { rotation: -60, scale: 0.85, duration: 1.1, ease: "power3.out" }, "<");
  marca("feliz");
  pausa(0.7);
  // salida: la escena se va hacia arriba antes de soltar la sección
  tl.to($(".video__escenario", sec), { y: -60, opacity: 0, duration: 0.6, ease: "power2.in" });

  let ultima = -1;
  ScrollTrigger.create({
    trigger: sec,
    pin: true,
    start: "top top",
    end: `+=${esc.length * 105}%`,
    scrub: 1,
    animation: tl,
    refreshPriority: 5,
    onUpdate: () => {
      const t = tl.time();
      let k = 0;
      for (let i = 0; i < marcas.length; i++) if (marcas[i]!.t <= t + 0.001) k = i;
      if (k !== ultima) {
        ultima = k;
        const m = marcas[k]!;
        orbe?.expresion(m.e, true);
        voz?.poner(m.voz, m.sentido);
      }
    },
    onToggle: (s) => {
      if (!s.isActive) {
        orbe?.libre();
        voz?.poner(0, 1);
        ultima = -1;
      }
    },
  });
}

/* ---------- Palabras grandes: UNA a la vez. Cada palabra entra (sus letras suben dentro de su línea, que hace de máscara),
   se queda un momento y SALE por completo (las letras siguen subiendo y se esconden) antes de que entre la siguiente.
   Hay un respiro vacío entre palabras: nunca se ven dos a la vez. ---------- */
function gigantes() {
  const sec = $("[data-pin-gigantes]");
  if (!sec) return;
  const capas = $$("[data-gigante]", sec);
  gsap.set(capas, { opacity: 0 });
  const tl = gsap.timeline({
    defaults: { immediateRender: false },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: `+=${capas.length * 95}%`, scrub: 1.2, refreshPriority: 4 },
  });
  const ENTRA = 0.9;
  const QUEDA = 0.7;
  const SALE = 0.7;
  const RESPIRO = 0.25;
  const ciclo = ENTRA + QUEDA + SALE + RESPIRO;
  capas.forEach((c, i) => {
    const lado = i % 2 === 0 ? -1 : 1;
    const letras = $$("[data-gigante-l]", c);
    const ico = $("[data-gigante-ico]", c);
    const t0 = i * ciclo;
    gsap.set(letras, { yPercent: 130 });
    if (ico) gsap.set(ico, { scale: 0.3, opacity: 0 });
    tl.set(c, { opacity: 1 }, t0)
      .fromTo(c, { xPercent: lado * 10 }, { xPercent: 0, duration: ENTRA + QUEDA, ease: "power2.out" }, t0)
      .fromTo(letras, { yPercent: 130 }, { yPercent: 0, duration: ENTRA, stagger: { each: 0.05, from: lado < 0 ? "start" : "end" }, ease: "power3.out" }, t0);
    if (ico) tl.fromTo(ico, { scale: 0.3, opacity: 0, rotation: lado * 60 }, { scale: 1, opacity: 1, rotation: 0, duration: ENTRA, ease: "back.out(1.6)" }, t0 + 0.1);
    // salida completa
    const ts = t0 + ENTRA + QUEDA;
    tl.to(letras, { yPercent: -130, duration: SALE, stagger: { each: 0.04, from: lado < 0 ? "start" : "end" }, ease: "power3.in" }, ts)
      .to(c, { xPercent: -lado * 10, duration: SALE, ease: "power2.in" }, ts);
    if (ico) tl.to(ico, { scale: 0.3, opacity: 0, duration: SALE * 0.8, ease: "power2.in" }, ts);
    tl.set(c, { opacity: 0 }, ts + SALE);
  });
  tl.to({}, { duration: RESPIRO });
}

/* ---------- Panel: la sección se queda fija y el scroll LLEVA el carril de forma continua.
   Cada pantalla descansa un momento al centro (meseta) y luego fluye a la siguiente; el carril le pone inercia. ---------- */
function panel() {
  const sec = $("[data-pin-panel]");
  if (!sec || !carril) return;
  const n = carril.total;
  const c = carril;
  gsap.from($("[data-carril]", sec), {
    y: 80,
    opacity: 0,
    ease: "power3.out",
    scrollTrigger: { trigger: sec, start: "top 85%", end: "top 25%", scrub: 1 },
  });
  // meseta: el primer y último 28% de cada tramo se queda quieto; en medio, curva suave (smoothstep)
  const meseta = (x: number) => {
    const t = Math.min(1, Math.max(0, (x - 0.28) / 0.44));
    return t * t * (3 - 2 * t);
  };
  const FIN = 0.88; // después de la última pantalla, la sección sale
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: sec,
      pin: true,
      start: "top top",
      end: `+=${n * 70}%`,
      scrub: true,
      refreshPriority: 1,
      onUpdate: (s) => {
        const p = (Math.min(s.progress, FIN) / FIN) * (n - 1);
        const k = Math.floor(p);
        c.seguir(k + meseta(p - k));
      },
    },
  });
  tl.to({}, { duration: FIN }).to([$("[data-panel-cabeza]", sec), $("[data-carril]", sec)], { y: -70, opacity: 0, stagger: 0.03, duration: 1 - FIN, ease: "power2.in" });
}

/* ---------- Plan: las columnas llegan desde el fondo con profundidad (inclinadas, lejos → al frente), una por una;
   sus anillos se dibujan y el precio cuenta hasta su valor. Al final, todo sale hacia arriba. ---------- */
function plan() {
  const sec = $("[data-pin-plan]");
  if (!sec) return;
  const cols = $$("[data-plan-col]", sec);
  const linea = $(".plan__linea", sec);
  const cuenta = (tl: gsap.core.Timeline, c: HTMLElement, pos: gsap.Position) => {
    const m = $("[data-plan-monto]", c);
    const fin = Number(m?.dataset.planMonto ?? 0);
    if (!m || !fin) return;
    const o = { v: 0 };
    tl.to(o, { v: fin, duration: 0.8, ease: "power2.out", onUpdate: () => (m.textContent = "$" + Math.round(o.v)) , onComplete: () => (m.textContent = "$" + fin) }, pos);
  };
  const entra = (tl: gsap.core.Timeline, c: HTMLElement, pos: gsap.Position) => {
    tl.fromTo(c, { y: 140, z: -260, rotationX: 32, opacity: 0 }, { y: 0, z: 0, rotationX: 0, opacity: 1, duration: 1, ease: "power3.out" }, pos)
      .from($("[data-plan-raya]", c), { scaleX: 0, duration: 0.7, ease: "power3.inOut" }, "<0.2")
      .from($$("[data-plan-anillo]", c), { strokeDashoffset: 0.78, rotation: -90, svgOrigin: "50 50", stagger: 0.12, duration: 0.8, ease: "power3.out" }, "<")
      .from($$("[data-plan-item]", c), { x: -18, opacity: 0, stagger: 0.1, duration: 0.45 }, "<0.25");
    cuenta(tl, c, "<-0.2");
  };
  const mm = gsap.matchMedia();
  mm.add("(min-width: 60rem)", () => {
    const tl = gsap.timeline({
      defaults: { ease: "power3.out" },
      scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=240%", scrub: 1, refreshPriority: 0.5 },
    });
    cols.forEach((c, i) => entra(tl, c, i * 0.85));
    if (linea) tl.from(linea, { opacity: 0, y: 20, duration: 0.5 });
    tl.to({}, { duration: 0.6 }).to($(".plan__caja", sec), { y: -60, opacity: 0, duration: 0.6, ease: "power2.in" });
  });
  mm.add("(max-width: 59.99rem)", () => {
    cols.forEach((c) => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: c, start: "top 98%", end: "top 45%", scrub: 1 } });
      entra(tl, c, 0);
    });
  });
}

/* ---------- Cierre: el wordmark se arma letra por letra de borde a borde; el orbe se asoma ---------- */
function cierre() {
  const asoma = $("[data-orbe-asoma] .orbe");
  if (asoma)
    gsap.fromTo(asoma, { yPercent: 75 }, { yPercent: 6, ease: "power3.out", scrollTrigger: { trigger: ".cierre__marca", start: "top bottom", end: "bottom bottom", scrub: 1 } });
  const logo = $("[data-logo-gigante]");
  if (logo) {
    gsap.from($$(".logo__letra", logo), {
      yPercent: 110,
      rotation: (i: number) => (i % 2 ? 8 : -8),
      stagger: 0.12,
      ease: "power4.out",
      scrollTrigger: { trigger: logo, start: "top bottom", end: "bottom bottom", scrub: 1 },
    });
    const min = $(".erelo__minutos", logo);
    if (min)
      gsap.to(min, { rotation: 360, svgOrigin: "50 55", ease: "none", scrollTrigger: { trigger: logo, start: "top bottom", end: "bottom bottom", scrub: 1 } });
  }
  $$("#contenido [data-boton-crece]").forEach((b) => {
    gsap.fromTo(b, { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, ease: "power3.out", scrollTrigger: { trigger: b, start: "top bottom", end: "center 60%", scrub: 1 } });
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
    if (!el || el === document.body || el.closest("[data-barra], [data-pin-video], dialog")) return;
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.2 || r.bottom > innerHeight * 0.6) {
      lenis?.scrollTo(scrollY + r.top - innerHeight * 0.35, { immediate: true, force: true });
      ScrollTrigger.update();
    }
  });
}
