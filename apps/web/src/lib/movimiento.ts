// Lenguaje de movimiento ¡YAKéDO! v5 — continuo; cada elemento entra Y sale, easing largo (expo/power4),
// scrub suavizado (Lenis con lerp del token --suavizado).
// v5 (Eddy): rendimiento primero → el loader es CSS puro y la preparación se hace en pedazos mientras corre;
// todo lo que dibuja cada cuadro va en UN bucle (gsap.ticker) y se pausa fuera de pantalla; el carril WebGL se arma al acercarse.
// Momentos: portada (botón magnético) · "Manejar tus citas…" en escalera · video de El Güero (un protagonista a la vez) ·
// palabras gigantes con ícono que se dibuja y chispas · carril continuo · giros · plan · cierre. Lluvia de partículas al bajar.
// Para no dejar pantallas vacías: la última escena de cada sección fija NO se desvanece; la sección se va con el scroll.
// Mejora progresiva: todo es visible sin JS. Nunca se usa visibility:hidden en contenido (Tab no se salta nada).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { montarOrbe, type OrbeVivo } from "./orbe";
import { montarCarril, type Carril } from "./carril";
import { montarColeccion } from "./coleccion";
import { montarLluvia } from "./lluvia";
import { montarChispas } from "./chispas";
import { correrLoader } from "./loader";

const $ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) =>
  Array.from(raiz.querySelectorAll<T>(sel));
/** cede el hilo principal un momento (para no hacer una sola tarea larga) */
const respira = () => new Promise<void>((r) => setTimeout(r, 0));

let lenis: Lenis | null = null;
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
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const lerp = parseFloat(getComputedStyle(raiz).getPropertyValue("--suavizado")) || 0.1;
    lenis = new Lenis({ autoRaf: false, anchors: true, lerp });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis?.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
    gsap.set("#orbe-portada", { opacity: 0 });

    // La preparación va en pedazos: el loader (CSS) sigue fluido mientras tanto.
    const lista = (async () => {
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
      escalera();
      portada();
      botones();
      await respira();
      video();
      await respira();
      gigantes();
      panel();
      await respira();
      plan();
      cierre();
      focoVisible();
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
      const ll = $<HTMLCanvasElement>("[data-lluvia]");
      if (ll) montarLluvia(ll);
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

/* ---------- Portada: tras el loader el orbe se asienta, el titular entra por palabras y los íconos se acomodan flotando ---------- */
function portadaEntra() {
  const desde = [
    [-60, -30], [60, -40], [-50, -20], [50, -20], [-80, 20],
    [80, 10], [-50, 50], [50, 50], [-30, 60], [30, 60],
  ];
  const tl = gsap.timeline();
  tl.fromTo("#orbe-portada", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.out" }, 0)
    .fromTo("[data-portada-orbe]", { scale: 0.6 }, { scale: 1, duration: 1.6, ease: "expo.out" }, 0)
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

/* ---------- "Manejar tus citas nunca había sido tan fácil.": las palabras entran en escalera (cada una un escalón más abajo
   y un poco después) y salen igual, hacia arriba. Ligado al scroll. ---------- */
function escalera() {
  const h = $("[data-escalera]");
  const sec = h?.closest("section");
  if (!h || !sec) return;
  const ps = $$(".palabra", h);
  const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top 92%", end: "bottom 8%", scrub: 1 } });
  tl.fromTo(
    ps,
    { y: (i: number) => `${1.1 + i * 0.16}em`, opacity: 0 },
    { y: 0, opacity: 1, duration: 1, stagger: 0.12, ease: "power3.out" },
  )
    .to({}, { duration: 1.1 })
    .to(ps, { y: (i: number) => `${-(0.7 + i * 0.12)}em`, opacity: 0, duration: 1, stagger: 0.12, ease: "power2.in" });
}

/* ---------- Botón "Pruébalo gratis": magnético (se acerca al puntero) y el texto lo sigue un poco más ---------- */
function botones() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  $$("[data-boton]").forEach((b) => {
    const tx = $("[data-boton-texto]", b);
    const bx = gsap.quickTo(b, "x", { duration: 0.5, ease: "power3" });
    const by = gsap.quickTo(b, "y", { duration: 0.5, ease: "power3" });
    const lx = tx ? gsap.quickTo(tx, "x", { duration: 0.5, ease: "power3" }) : null;
    const ly = tx ? gsap.quickTo(tx, "y", { duration: 0.5, ease: "power3" }) : null;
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

/* ---------- Video de El Güero v5: UN protagonista a la vez, centrado. Cada "tiempo" entra, se queda y sale antes del siguiente.
   presentación → (por historia) dice → hace (el orbe) → queda (el resultado). La última escena no se desvanece. ---------- */
function video() {
  const sec = $("[data-pin-video]");
  if (!sec) return;
  const tiempos = $$("[data-tiempo]", sec);
  const orbeCaja = $("[data-video-orbe]", sec);
  const orbeEl = $("#orbe-video", sec);
  const orbe = orbeEl ? orbes.get(orbeEl) : undefined;
  const puntos = $$("[data-punto]", sec);
  const ENTRA = 0.55;
  const QUEDA = 0.75;
  const SALE = 0.45;
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  const marcas: { t: number; fin: number; tipo: string; historia: number }[] = [];
  gsap.set(tiempos, { opacity: 0 });
  if (orbeCaja) gsap.set(orbeCaja, { opacity: 0, scale: 0.5 });
  let historia = -1;

  tiempos.forEach((el, i) => {
    const tipo = el.dataset.tiempo!;
    if (tipo === "dice") historia++;
    // el siguiente tiempo entra cuando el anterior va a media salida: nunca queda la pantalla vacía
    const t0 = i * (ENTRA + QUEDA + SALE * 0.5);
    const ultimo = i === tiempos.length - 1;
    marcas.push({ t: t0, fin: t0 + ENTRA + QUEDA + SALE * 0.5, tipo, historia });
    const linea = $$("[data-linea]", el);
    tl.set(el, { opacity: 1 }, t0);
    if (tipo === "intro") {
      tl.fromTo($$("[data-trazo]", el), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: ENTRA, stagger: 0.06, ease: "power2.inOut" }, t0)
        .fromTo($("[data-intro-ico]", el), { scale: 0.5, rotation: -30 }, { scale: 1, rotation: 0, duration: ENTRA }, t0)
        .fromTo(linea, { yPercent: 70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: ENTRA }, t0 + 0.15);
    } else if (tipo === "dice") {
      tl.fromTo($$("[data-onda] span", el), { scaleY: 0 }, { scaleY: 1, duration: 0.3, stagger: 0.04, clearProps: "transform" }, t0)
        .fromTo($$("[data-w]", el), { y: "0.5em", opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: ENTRA / 8 }, t0 + 0.08);
    } else if (tipo === "hace") {
      if (orbeCaja) tl.fromTo(orbeCaja, { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: ENTRA, ease: "back.out(1.6)" }, t0);
      tl.fromTo(linea, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: ENTRA }, t0 + 0.1);
    } else {
      const res = $$("[data-res]", el);
      const id = el.closest<HTMLElement>("[data-historia]")?.dataset.historia;
      if (id === "precios") {
        tl.fromTo(res, { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, stagger: 0.1 }, t0)
          .fromTo($$("[data-guia]", el), { scaleX: 0 }, { scaleX: 1, duration: 0.35, stagger: 0.1 }, t0 + 0.1);
      } else if (id === "aparta") {
        tl.fromTo($("[data-res-cita]", el), { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: ENTRA, ease: "back.out(1.7)" }, t0)
          .fromTo(res, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: 0.08 }, t0 + 0.12);
      } else if (id === "hueco") {
        tl.fromTo($("[data-res-gira]", el), { rotation: -180, scale: 0.5 }, { rotation: 0, scale: 1, duration: ENTRA }, t0)
          .fromTo($$("[data-trazo]", el), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: ENTRA, stagger: 0.04 }, t0)
          .fromTo($("[data-res-sale]", el), { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.25 }, t0 + 0.05)
          .fromTo($("[data-res-entra]", el), { opacity: 0, y: 40, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: "back.out(1.8)" }, t0 + 0.3);
      } else if (id === "semana") {
        const arcos = $$<SVGElement>("[data-arco]", el);
        tl.fromTo(arcos, { strokeDashoffset: (_: number, a: Element) => Number((a as HTMLElement).style.getPropertyValue("--f")) || 0.8 }, { strokeDashoffset: 0, duration: ENTRA + 0.2, stagger: 0.1, ease: "power3.inOut" }, t0)
          .fromTo(res, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: 0.08 }, t0 + 0.2);
      }
      tl.fromTo(linea, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4 }, t0 + 0.2);
    }
    // salida: se va hacia arriba antes de que entre el siguiente (la última escena se queda)
    const ts = t0 + ENTRA + QUEDA;
    if (!ultimo) {
      if (tipo === "dice") tl.to($$("[data-w]", el), { y: "-0.6em", opacity: 0, duration: SALE, stagger: 0.02, ease: "power2.in" }, ts);
      else tl.to(el, { y: -50, opacity: 0, duration: SALE, ease: "power2.in" }, ts);
      if (tipo === "hace" && orbeCaja) tl.to(orbeCaja, { opacity: 0, scale: 0.6, duration: SALE, ease: "power2.in" }, ts);
      tl.set(el, { opacity: 0 }, ts + SALE);
    } else tl.to({}, { duration: QUEDA * 0.6 }, ts);
  });

  let activo = -1;
  let expresion: "pensando" | "feliz" | "" = "";
  // se lee en cada cuadro de la línea de tiempo (no del scroll): así sigue al scrub suavizado hasta el final
  tl.eventCallback("onUpdate", () => {
    const t = tl.time();
    let k = 0;
    for (let i = 0; i < marcas.length; i++) if (marcas[i]!.t <= t + 0.001) k = i;
    const m = marcas[k]!;
    // el orbe solo se dibuja mientras se ve (entra, piensa y sale)
    orbe?.permitir(!!orbeCaja && Number(gsap.getProperty(orbeCaja, "opacity")) > 0.01);
    if (m.tipo === "hace") {
      const e = (t - m.t) / (m.fin - m.t) < 0.6 ? "pensando" : "feliz";
      if (e !== expresion) {
        expresion = e;
        orbe?.expresion(e, true);
      }
    }
    if (m.historia !== activo) {
      activo = m.historia;
      puntos.forEach((p, i) => p.toggleAttribute("data-activo", i === activo));
    }
  });
  ScrollTrigger.create({
    trigger: sec,
    pin: true,
    start: "top top",
    end: `+=${tiempos.length * 40}%`,
    scrub: 0.8,
    animation: tl,
    refreshPriority: 5,
    onToggle: (s) => {
      if (!s.isActive) {
        orbe?.libre();
        expresion = "";
      }
    },
  });
}

/* ---------- Palabras grandes: UNA a la vez. Las letras suben dentro de su línea, el ícono se DIBUJA trazo por trazo
   al mismo tiempo y las chispas llegan y lo rodean; al salir, las letras se esconden, el ícono se borra y las chispas explotan.
   La última palabra se queda (sin pantalla vacía al final). ---------- */
function gigantes() {
  const sec = $("[data-pin-gigantes]");
  if (!sec) return;
  const capas = $$("[data-gigante]", sec);
  const icos = $$("[data-gigante-ico]", sec);
  const lienzo = $<HTMLCanvasElement>("[data-chispas]", sec);
  const chispas = lienzo ? montarChispas(lienzo, (lienzo.dataset.colores ?? "").split(","), icos) : null;
  if (chispas) ScrollTrigger.addEventListener("refresh", chispas.medir);
  gsap.set(capas, { opacity: 0 });
  const ENTRA = 0.9;
  const QUEDA = 0.7;
  const SALE = 0.7;
  const RESPIRO = -0.35; // negativo: la siguiente palabra empieza a entrar mientras la anterior termina de salir
  const ciclo = ENTRA + QUEDA + SALE + RESPIRO;
  const tl = gsap.timeline({ defaults: { immediateRender: false } });
  capas.forEach((c, i) => {
    const lado = i % 2 === 0 ? -1 : 1;
    const letras = $$("[data-gigante-l]", c);
    const ico = icos[i];
    const trazos = ico ? $$("[data-trazo]", ico) : [];
    const t0 = i * ciclo;
    const ultima = i === capas.length - 1;
    gsap.set(letras, { yPercent: 130 });
    gsap.set(trazos, { strokeDashoffset: 1 });
    tl.set(c, { opacity: 1 }, t0)
      .fromTo(c, { xPercent: lado * 8 }, { xPercent: 0, duration: ENTRA + QUEDA, ease: "power2.out" }, t0)
      .fromTo(letras, { yPercent: 130 }, { yPercent: 0, duration: ENTRA, stagger: { each: 0.05, from: lado < 0 ? "start" : "end" }, ease: "power3.out" }, t0)
      .fromTo(trazos, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: ENTRA, stagger: 0.08, ease: "power2.inOut" }, t0);
    if (ico) tl.fromTo(ico, { scale: 0.4, rotation: lado * 40 }, { scale: 1, rotation: 0, duration: ENTRA, ease: "back.out(1.5)" }, t0);
    if (ultima) return;
    const ts = t0 + ENTRA + QUEDA;
    tl.to(letras, { yPercent: -130, duration: SALE, stagger: { each: 0.04, from: lado < 0 ? "start" : "end" }, ease: "power3.in" }, ts)
      .to(trazos, { strokeDashoffset: -1, duration: SALE * 0.9, stagger: 0.05, ease: "power2.in" }, ts)
      .to(c, { xPercent: -lado * 8, duration: SALE, ease: "power2.in" }, ts);
    if (ico) tl.to(ico, { scale: 1.3, duration: SALE, ease: "power2.in" }, ts);
    tl.set(c, { opacity: 0 }, ts + SALE);
  });
  tl.to({}, { duration: QUEDA * 0.6 });
  let velocidad = 0;
  tl.eventCallback("onUpdate", () => {
    if (!chispas) return;
    // fase de las chispas a partir del momento de la línea de tiempo
    const t = tl.time();
    const i = Math.max(0, Math.min(capas.length - 1, Math.floor((t - RESPIRO * 0.5) / ciclo)));
    const lt = t - i * ciclo;
    let f: number;
    if (lt < ENTRA) f = lt / ENTRA - 1;
    else if (lt < ENTRA + QUEDA || i === capas.length - 1) f = 0;
    else f = Math.min(1, (lt - ENTRA - QUEDA) / SALE);
    chispas.poner(i, f, velocidad);
  });
  ScrollTrigger.create({
    trigger: sec,
    pin: true,
    start: "top top",
    end: `+=${capas.length * 85}%`,
    scrub: 1,
    animation: tl,
    refreshPriority: 4,
    onToggle: (s) => chispas?.activar(s.isActive),
    onUpdate: (s) => (velocidad = s.getVelocity()),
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
    ease: "power3.out",
    scrollTrigger: { trigger: sec, start: "top 85%", end: "top 25%", scrub: 1 },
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
      scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=170%", scrub: 1, refreshPriority: 0.5 },
    });
    cols.forEach((c, i) => entra(tl, c, i * 0.85));
    if (linea) tl.from(linea, { opacity: 0, y: 20, duration: 0.5 });
    tl.to({}, { duration: 0.4 }); // sin desvanecer: la sección se va con el scroll (nada de pantalla vacía)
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
    const min = $(".erelo__min", logo);
    if (min)
      gsap.to(min, { rotation: 360, ease: "none", scrollTrigger: { trigger: logo, start: "top bottom", end: "bottom bottom", scrub: 1 } });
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
