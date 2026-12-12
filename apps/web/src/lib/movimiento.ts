// Lenguaje de movimiento ¡YAKéDO! — cada momento tiene su propio mecanismo:
// portada: el orbe respira y mira · problema: el lío se ordena · frase: palabras que se encienden y stickers que brincan ·
// video: reproductor fijo con escenas · gigantes: el color se abre en círculo · bento: tarjetas que caen como stickers ·
// reagenda: el reloj se llena · crece: la pastilla llena la pantalla · panel: carril curvo WebGL ·
// giros: la colección se abre · cinta que corre · cierre: el orbe se asoma.
// Mejora progresiva: todo es visible sin JS. Nunca se usa visibility:hidden en contenido (Tab no se salta nada).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { montarOrbe, type Orbe } from "./orbe";
import { montarCarril } from "./carril";
import { montarColeccion } from "./coleccion";
import { correrLoader } from "./loader";

const $ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) =>
  Array.from(raiz.querySelectorAll<T>(sel));

let lenis: Lenis | null = null;
const orbes = new Map<HTMLElement, Orbe>();

export function iniciar() {
  const raiz = document.documentElement;
  const conMov = raiz.classList.contains("mov");

  // Lo que funciona igual con o sin movimiento
  $$("[data-orbe]").forEach((o) => {
    const orbe = montarOrbe(o, conMov, Number(o.dataset.orbeN ?? 900));
    if (orbe) orbes.set(o, orbe);
  });
  const carril = $("[data-carril]");
  const sinWebGLPorMov = !conMov;
  if (carril) montarCarril(carril, !sinWebGLPorMov);
  if (!conMov) return;

  cinta();
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    lenis = new Lenis({ autoRaf: false, anchors: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis?.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    fondos();
    titulos();
    entradas();
    salidas();
    vuelan();
    portada();
    problema();
    frase();
    video();
    gigantes();
    bento();
    reagenda();
    crece();
    cierre();
    focoVisible();
    const col = $("[data-coleccion]");
    if (col) {
      const c = montarColeccion(col);
      ScrollTrigger.addEventListener("refresh", c.medir);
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

/* ---------- Portada: entra tras el loader; el orbe reacciona al scroll ---------- */
function portadaEntra() {
  const tl = gsap.timeline();
  tl.from("[data-portada-palabra]", { yPercent: 115, rotation: 4, stagger: 0.06, duration: 0.55, ease: "power3.out" })
    .from("[data-portada-sub]", { y: 24, opacity: 0, duration: 0.45, ease: "power3.out" }, 0.2)
    .from("[data-portada-boton]", { scale: 0.6, opacity: 0, duration: 0.5, ease: "back.out(1.8)" }, 0.3)
    .from("[data-portada-st]", { scale: 0, rotation: () => gsap.utils.random(-120, 120), stagger: 0.05, duration: 0.5, ease: "back.out(2)" }, 0.1);
  return tl;
}

function portada() {
  const sec = $("#inicio");
  const orbeEl = $("#orbe-portada");
  if (!sec || !orbeEl) return;
  const orbe = orbes.get(orbeEl);
  lenis?.on("scroll", (l: Lenis) => orbe?.impulso(Math.abs(l.velocity) / 40));
  // salida: el orbe crece y sube; el texto se va; los stickers se dispersan
  const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: 0.6 } });
  tl.to(orbeEl, { yPercent: -18, scale: 1.18, ease: "none" }, 0)
    .to(["#titulo-portada", "[data-portada-sub]", "[data-portada-boton]"], { y: -60, opacity: 0, stagger: 0.05, ease: "none" }, 0)
    .to("[data-portada-st]", { y: () => gsap.utils.random(-220, -80), x: () => gsap.utils.random(-60, 60), rotation: () => gsap.utils.random(-90, 90), opacity: 0, ease: "none" }, 0);
}

/* ---------- El fondo cambia suave por momento (pasteles que se turnan) ---------- */
function fondos() {
  $$("[data-fondo]").forEach((sec) => {
    ScrollTrigger.create({
      trigger: sec,
      start: "top 55%",
      end: "bottom 55%",
      onToggle: (self) => {
        if (self.isActive) document.body.style.backgroundColor = `var(${sec.dataset.fondo})`;
      },
    });
  });
}

/* ---------- Títulos que se arman por palabra ---------- */
function titulos() {
  $$("[data-titulo]").forEach((h) => {
    gsap.from($$(".palabra", h), {
      yPercent: 115,
      rotation: 4,
      stagger: 0.08,
      ease: "power3.out",
      scrollTrigger: { trigger: h, start: "top 90%", end: "top 55%", scrub: 0.8 },
    });
  });
}

function entradas() {
  const variantes: Record<string, gsap.TweenVars> = {
    sube: { y: 60, opacity: 0 },
    izq: { x: -80, opacity: 0 },
  };
  $$("[data-entra]").forEach((el) => {
    gsap.from(el, {
      ...(variantes[el.dataset.entra ?? "sube"] ?? variantes.sube),
      ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 94%", end: "top 66%", scrub: 0.6 },
    });
  });
}

// Salida de cada momento: sube, se encoge y se desvanece mientras se va.
function salidas() {
  $$("[data-salida]").forEach((el) => {
    gsap.to(el, {
      y: -70,
      scale: 0.97,
      opacity: 0,
      ease: "none",
      scrollTrigger: { trigger: el, start: "bottom 38%", end: "bottom -2%", scrub: true },
    });
  });
}

/* ---------- Stickers sueltos que vuelan a su lugar ---------- */
function vuelan() {
  $$("section").forEach((sec) => {
    const icos = $$("[data-vuela]", sec);
    if (!icos.length) return;
    gsap.from(icos, {
      x: () => gsap.utils.random(-220, 220),
      y: () => gsap.utils.random(80, 260),
      rotation: () => gsap.utils.random(-160, 160),
      scale: 0.3,
      opacity: 0,
      stagger: 0.05,
      ease: "power2.out",
      scrollTrigger: { trigger: sec, start: "top 85%", end: "top 25%", scrub: 0.8 },
    });
  });
}

/* ---------- Problema: el lío llega y al salir se ordena solo ---------- */
function problema() {
  const lio = $("[data-lio]");
  if (!lio) return;
  const piezas = $$("[data-desorden]", lio);
  gsap.from(piezas, {
    "--y": "140px",
    opacity: 0,
    stagger: 0.12,
    ease: "power2.out",
    scrollTrigger: { trigger: lio, start: "top 92%", end: "top 40%", scrub: 0.8 },
  });
  gsap.fromTo(
    piezas,
    { "--r": (i: number) => [-14, 11, -9, 15, 10][i] + "deg", "--x": (i: number) => ["-10%", "12%", "-14%", "8%", "6%"][i] },
    {
      "--r": "0deg",
      "--x": "0%",
      stagger: 0.05,
      ease: "power2.inOut",
      scrollTrigger: { trigger: lio, start: "center 55%", end: "bottom 15%", scrub: 0.8 },
    },
  );
}

/* ---------- Frase: las palabras se encienden y los stickers brincan entre ellas ---------- */
function frase() {
  const sec = $("[data-frase]");
  if (!sec) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top 75%", end: "bottom 70%", scrub: 0.7 } });
  // se recorre en orden del documento: palabra, palabra, sticker…
  $$("[data-frase-p], [data-frase-st]", sec).forEach((el) => {
    if (el.hasAttribute("data-frase-st"))
      tl.fromTo(el, { scale: 0, rotation: -60 }, { scale: 1, rotation: 0, duration: 0.5, ease: "back.out(2.4)" }, ">-0.1");
    else tl.fromTo(el, { opacity: 0.16 }, { opacity: 1, duration: 0.3, ease: "none" }, ">-0.05");
  });
  gsap.to(sec.firstElementChild, { y: -60, opacity: 0, ease: "none", scrollTrigger: { trigger: sec, start: "bottom 45%", end: "bottom top", scrub: true } });
}

/* ---------- Video de ejemplo: reproductor fijo, escenas al bajar, play/pausa ---------- */
function video() {
  const sec = $("[data-pin-video]");
  if (!sec) return;
  const esc = $$("[data-escena]", sec);
  const barra = $("[data-video-progreso]", sec);
  const en = (i: number, s: string) => $$(s, esc[i]!);

  const tl = gsap.timeline({
    defaults: { ease: "power2.out" },
    scrollTrigger: {
      trigger: sec,
      pin: true,
      start: "top top",
      end: "+=700%",
      scrub: 0.6,
      refreshPriority: 3,
      onUpdate: (s) => barra && (barra.style.transform = `scaleX(${s.progress})`),
    },
  });
  const pausa = (d = 0.5) => tl.to({}, { duration: d });
  const cambia = (a: number, b: number) =>
    tl.to(esc[a]!, { opacity: 0, x: -30, duration: 0.35, ease: "power2.in" }).fromTo(esc[b]!, { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: 0.4 }, "<0.15");

  // 0 · le habla al orbe
  tl.from(en(0, "[data-v-orbe]"), { scale: 0.5, opacity: 0, duration: 0.5, ease: "back.out(1.6)" })
    .from(en(0, "[data-v-onda] i"), { scaleY: 0.12, stagger: 0.025, duration: 0.5 }, "<0.2")
    .from(en(0, "[data-v-globo]"), { y: 24, opacity: 0, scale: 0.9, duration: 0.5 }, "<0.25");
  pausa();
  cambia(0, 1);
  // 1 · la foto de la lista se vuelve servicios
  tl.from(en(1, "[data-v-foto]"), { y: -60, rotation: -20, opacity: 0, duration: 0.45 })
    .from(en(1, "[data-v-servicio]"), { x: -60, opacity: 0, scale: 0.8, stagger: 0.14, duration: 0.4 }, "+=0.15")
    .to(en(1, "[data-v-foto]"), { scale: 0.82, opacity: 0.55, duration: 0.4 }, "<");
  pausa();
  cambia(1, 2);
  // 2 · tu página ya quedó
  tl.from(en(2, "[data-v-cel]"), { y: 60, scale: 0.9, duration: 0.4 }).from(en(2, "[data-v-arma]"), { y: 18, opacity: 0, stagger: 0.1, duration: 0.35 }, "<0.15");
  pausa();
  cambia(2, 3);
  // 3 · Carlos aparta + calendario
  tl.from(en(3, "[data-v-ok]"), { scale: 0.6, opacity: 0, duration: 0.45, ease: "back.out(1.8)" }).from(
    en(3, "[data-v-cal]"),
    { y: 24, opacity: 0, scale: 0.8, stagger: 0.15, duration: 0.35, ease: "back.out(2)" },
    "+=0.1",
  );
  pausa();
  cambia(3, 4);
  // 4 · Carlos cancela: hueco
  tl.from(en(4, ".agenda-mini__fila"), { x: 40, opacity: 0, stagger: 0.08, duration: 0.35 })
    .from(en(4, "[data-v-sale]"), { textDecorationColor: "rgba(212, 91, 144, 0)", duration: 0.3 }, "+=0.1")
    .from(en(4, "[data-v-libre]"), { x: 20, opacity: 0, duration: 0.3 }, "<0.1")
    .from(en(4, "[data-v-fila='hueco']"), { scale: 1.06, duration: 0.3, ease: "back.out(3)" }, "<");
  pausa();
  cambia(4, 5);
  // 5 · la lista de espera llena el hueco
  tl.from(en(5, "[data-v-msg]"), { y: 24, opacity: 0, duration: 0.4 })
    .fromTo(en(5, "[data-v-si]"), { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(2.4)" }, "+=0.15")
    .from(en(5, "[data-v-slot]"), { backgroundColor: "rgba(252, 254, 253, 0)", duration: 0.4 }, "+=0.1")
    .from(en(5, "[data-v-entra]"), { x: 24, opacity: 0, duration: 0.35 }, "<");
  pausa();
  cambia(5, 6);
  // 6 · ¿cómo nos fue? → gráfica
  tl.from(en(6, "[data-v-orbe2]"), { scale: 0.6, opacity: 0, duration: 0.4 }).from(en(6, "[data-v-barra]"), { scaleX: 0, stagger: 0.15, duration: 0.5 }, "<0.2");
  pausa(0.7);

  // Play / pausa: recorre el momento solo (desplaza la página a ritmo de video)
  const btn = $<HTMLButtonElement>("[data-video-play]", sec);
  const texto = $("[data-video-play-texto]", sec);
  const st = tl.scrollTrigger!;
  let jugando = false;
  const poner = (v: boolean) => {
    jugando = v;
    btn?.setAttribute("aria-pressed", String(v));
    if (texto) texto.textContent = v ? "Pausar el ejemplo" : "Reproducir el ejemplo";
  };
  const parar = () => {
    if (!jugando) return;
    lenis?.scrollTo(scrollY, { immediate: true, force: true });
    poner(false);
  };
  btn?.addEventListener("click", () => {
    if (jugando) return parar();
    if (st.progress > 0.995) lenis?.scrollTo(st.start, { immediate: true, force: true });
    const desde = Math.max(scrollY, st.start);
    const resta = (st.end - desde) / (st.end - st.start);
    poner(true);
    lenis?.scrollTo(st.end, { duration: Math.max(1.5, resta * 26), easing: (t: number) => t, force: true, onComplete: () => poner(false) });
  });
  addEventListener("wheel", parar, { passive: true });
  addEventListener("touchstart", parar, { passive: true });
  addEventListener("keydown", (e) => {
    if (jugando && e.target !== btn) parar();
  });
}

/* ---------- Palabras gigantes: el siguiente color se abre en círculo desde el sticker ---------- */
function gigantes() {
  const sec = $("[data-pin-gigantes]");
  if (!sec) return;
  const capas = $$("[data-gigante]", sec);
  capas.slice(1).forEach((c) => gsap.set(c, { clipPath: "circle(0% at 50% 40%)" }));
  const tl = gsap.timeline({
    defaults: { ease: "power2.inOut" },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=220%", scrub: 0.7, refreshPriority: 2 },
  });
  tl.from($$("[data-gigante-l]", capas[0]!), { yPercent: 110, rotation: 8, opacity: 0, stagger: 0.05, duration: 0.5, ease: "power3.out" }).from(
    $("[data-gigante-st]", capas[0]!),
    { scale: 0, rotation: -90, duration: 0.4, ease: "back.out(2)" },
    "<",
  );
  capas.slice(1).forEach((c, i) => {
    tl.to($$("[data-gigante-l]", capas[i]!), { yPercent: -40, opacity: 0, stagger: 0.03, duration: 0.4 }, "+=0.3")
      .to(c, { clipPath: "circle(150% at 50% 40%)", duration: 0.9 }, "<0.1")
      .from($("[data-gigante-st]", c), { scale: 0, rotation: -120, duration: 0.45, ease: "back.out(2)" }, "<0.15")
      .from($$("[data-gigante-l]", c), { yPercent: 120, rotation: 8, stagger: 0.05, duration: 0.5, ease: "power3.out" }, "<0.1");
  });
  tl.to({}, { duration: 0.4 });
}

/* ---------- Bento: las tarjetas caen como stickers sobre la mesa ---------- */
function bento() {
  $$("[data-bento-t]").forEach((t, i) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: t, start: "top 96%", end: "top 50%", scrub: 0.7 } });
    tl.from(t, { y: 160, rotation: i % 2 ? 14 : -14, scale: 0.85, opacity: 0, ease: "power3.out", duration: 1 });
    const si = (els: HTMLElement[], vars: gsap.TweenVars, pos: number) => els.length && tl.from(els, vars, pos);
    si($$("[data-paso-1], [data-paso-2], [data-paso-3]", t), { x: -30, opacity: 0, stagger: 0.2, duration: 0.5 }, 0.4);
    si($$("[data-bento-pop]", t), { scale: 0.5, opacity: 0, stagger: 0.15, duration: 0.5, ease: "back.out(2)" }, 0.4);
    si($$("[data-bento-baja]", t), { y: -50, opacity: 0, duration: 0.5, ease: "back.out(1.6)" }, 0.45);
  });
}

/* ---------- Momento grande: el reloj se llena ---------- */
function reagenda() {
  const sec = $("[data-pin-reagenda]");
  if (!sec) return;
  const arcos = $$("[data-arco]", sec);
  const lleno = $("[data-lleno]", sec)!;
  const hueco = $("[data-hueco]", sec)!;
  const sale = $("[data-sale]", sec)!;
  const entra = $("[data-entra-luis]", sec)!;
  const aguja = $("[data-aguja]", sec)!;
  const svg = $(".reloj__svg", sec)!;
  gsap.set(arcos, { strokeDasharray: "1 1", strokeDashoffset: 1 });
  gsap.set(lleno, { strokeDashoffset: 1 });
  gsap.set(entra, { opacity: 0, x: 140, y: -160, rotation: 25 });
  gsap.set("[data-re-sub]", { opacity: 0, y: 20 });

  gsap.from($$("[data-gran]", sec), {
    yPercent: 115,
    stagger: 0.12,
    ease: "power3.out",
    scrollTrigger: { trigger: sec, start: "top 80%", end: "top 15%", scrub: 0.8 },
  });

  const tl = gsap.timeline({
    defaults: { ease: "power2.out", duration: 0.6 },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=240%", scrub: 0.8, refreshPriority: 1 },
  });
  tl.to(arcos, { strokeDashoffset: 0, stagger: 0.12 })
    .fromTo(aguja, { rotation: 0, svgOrigin: "100 100" }, { rotation: 300, svgOrigin: "100 100", duration: 2.6, ease: "none" }, 0)
    .fromTo(hueco, { opacity: 0 }, { opacity: 1, duration: 0.3 })
    .from(sale, { scale: 0, opacity: 0, duration: 0.35, ease: "back.out(2)" }, "<")
    .to(sale, { rotation: -40, y: "+=180", x: "-=30", opacity: 0, duration: 0.6, ease: "power2.in" }, "+=0.35")
    .to(entra, { opacity: 1, x: 0, y: 0, rotation: 3, duration: 0.6, ease: "back.out(1.6)" }, "-=0.15")
    .to(lleno, { strokeDashoffset: 0, duration: 0.6 }, "<0.25")
    .to(hueco, { opacity: 0, duration: 0.3 }, "<")
    .to(svg, { scale: 1.06, duration: 0.18, yoyo: true, repeat: 1, transformOrigin: "50% 50%" })
    .to("[data-re-sub]", { opacity: 1, y: 0, duration: 0.4 })
    .to({}, { duration: 0.5 })
    .to(sec.querySelector(".reagenda__caja"), { y: -60, opacity: 0, duration: 0.6, ease: "power2.in" });
}

/* ---------- "Puedes [Hablarle] y listo.": la pastilla crece hasta llenar la pantalla ---------- */
function crece() {
  const sec = $("[data-pin-crece]");
  if (!sec) return;
  const pastilla = $("[data-crece-pastilla]", sec)!;
  const escala = () => Math.max(innerWidth / pastilla.offsetWidth, innerHeight / pastilla.offsetHeight) * 3.2;
  const tl = gsap.timeline({
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=160%", scrub: 0.6, invalidateOnRefresh: true },
  });
  tl.from(pastilla, { scale: 0.6, rotation: -6, duration: 0.4, ease: "back.out(2)" })
    .to($("[data-crece-antes]", sec), { xPercent: -70, opacity: 0, duration: 0.6 }, "+=0.2")
    .to($("[data-crece-despues]", sec), { xPercent: 70, opacity: 0, duration: 0.6 }, "<")
    .to(pastilla, { scale: escala, rotation: 0, duration: 1.4, ease: "power2.in" }, "<")
    .to(pastilla.children, { opacity: 0, duration: 0.3 }, "<0.3")
    .to(pastilla, { opacity: 0, duration: 0.3 });
}

/* ---------- Cierre: el orbe se asoma, logo gigante letra por letra ---------- */
function cierre() {
  const asoma = $("[data-orbe-asoma] .orbe");
  if (asoma)
    gsap.fromTo(asoma, { yPercent: 70 }, { yPercent: 8, ease: "power2.out", scrollTrigger: { trigger: asoma.parentElement, start: "top bottom", end: "bottom bottom", scrub: 0.8 } });
  const logo = $("[data-logo-gigante]");
  if (logo) {
    gsap.from($$(".logo__letra", logo), {
      yPercent: 130,
      rotation: (i: number) => (i % 2 ? 10 : -10),
      opacity: 0,
      stagger: 0.12,
      ease: "back.out(1.4)",
      scrollTrigger: { trigger: logo, start: "top 95%", end: "top 45%", scrub: 0.8 },
    });
    const min = $(".erelo__minutos", logo);
    if (min)
      gsap.to(min, { rotation: 360, svgOrigin: "50 55", ease: "none", scrollTrigger: { trigger: logo, start: "top bottom", end: "bottom top", scrub: true } });
  }
  $$("#contenido [data-boton-crece]").forEach((b) => {
    gsap.fromTo(b, { scale: 0.75 }, { scale: 1.08, ease: "none", scrollTrigger: { trigger: b, start: "top bottom", end: "center 45%", scrub: true } });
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
