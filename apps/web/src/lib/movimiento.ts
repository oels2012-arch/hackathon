// Lenguaje de movimiento ¡YAKéDO! v3 — minimalista e inmersivo; cada momento tiene su propio mecanismo,
// con entrada Y salida, easing largo (expo/power4) y scrub suavizado (nada de saltos):
// portada: el orbe se asienta, titular por palabras, íconos que flotan · títulos: líneas enmascaradas en dos tiempos (Savor) ·
// problema: el lío se ordena · frase: se arma paso a paso · video: una composición que se transforma con el scroll ·
// gigantes: palabras que entran por lados opuestos y sus letras se arman · reservan: una interfaz que cambia por paso ·
// reagenda: el reloj se llena · panel: carril curvo WebGL que avanza con el scroll · giros: la colección se abre ·
// plan: se revela por pasos · cierre: el wordmark se arma de borde a borde y el orbe se asoma.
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
    lenis = new Lenis({ autoRaf: false, anchors: true, lerp: 0.085 });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis?.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    titulos();
    entradas();
    salidas();
    vuelan();
    portada();
    problema();
    frase();
    video();
    gigantes();
    reservan();
    reagenda();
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
      yPercent: 115,
      rotation: 2,
      stagger: 0.07,
      ease: "power4.out",
      scrollTrigger: { trigger: h, start: "top 94%", end: "top 64%", scrub: 1 },
    });
    if (b.length)
      gsap.from(b, {
        yPercent: 115,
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

/* ---------- Problema: el lío llega y al bajar se ordena solo ---------- */
function problema() {
  const lio = $("[data-lio]");
  if (!lio) return;
  const piezas = $$("[data-desorden]", lio);
  gsap.from(piezas, {
    "--y": "140px",
    opacity: 0,
    stagger: 0.12,
    ease: "power3.out",
    scrollTrigger: { trigger: lio, start: "top 92%", end: "top 40%", scrub: 1 },
  });
  gsap.fromTo(
    piezas,
    { "--r": (i: number) => [-9, 7, -6, 9, 8][i] + "deg", "--x": (i: number) => ["-3%", "4%", "-5%", "3%", "4%"][i] },
    {
      "--r": "0deg",
      "--x": "0%",
      stagger: 0.05,
      ease: "power2.inOut",
      scrollTrigger: { trigger: lio, start: "center 60%", end: "bottom 20%", scrub: 1 },
    },
  );
}

/* ---------- Frase: se arma PASO A PASO (cada tramo de scroll prende una pieza y su ícono llega girando) ---------- */
function frase() {
  const sec = $("[data-frase]");
  if (!sec) return;
  const pasos = $$("[data-frase-paso]", sec);
  const tl = gsap.timeline({
    defaults: { ease: "power3.out" },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: `+=${pasos.length * 42}%`, scrub: 1, refreshPriority: 6 },
  });
  pasos.forEach((p) => {
    const ico = $("[data-frase-ico]", p);
    const ps = $$("[data-frase-p]", p);
    if (ico) tl.fromTo(ico, { scale: 0, rotation: -120, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 0.8, ease: "back.out(1.8)" });
    tl.fromTo(ps, { opacity: 0.12, y: "0.18em" }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12 }, ico ? "<0.25" : ">");
  });
  tl.to({}, { duration: 0.6 }).to($(".frase__texto", sec), { y: -60, opacity: 0, duration: 0.8, ease: "power2.in" });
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
  tl.from(en(6, "[data-v-barra]"), { scaleX: 0, stagger: 0.15, duration: 0.6, ease: "power3.out" });
  marca("feliz");
  pausa(0.7);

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

/* ---------- Palabras gigantes: una entra por cada lado y sus letras se arman (Create / Like / Magic) ---------- */
function gigantes() {
  const sec = $("[data-pin-gigantes]");
  if (!sec) return;
  const capas = $$("[data-gigante]", sec);
  gsap.set(capas.slice(1), { opacity: 0 });
  const tl = gsap.timeline({
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=320%", scrub: 1, refreshPriority: 4 },
  });
  capas.forEach((c, i) => {
    const lado = i % 2 === 0 ? -1 : 1; // -1: entra por la izquierda
    const letras = $$("[data-gigante-l]", c);
    const t0 = i * 2.1;
    tl.fromTo(c, { opacity: 1, xPercent: lado * 55 }, { opacity: 1, xPercent: 0, duration: 1.1, ease: "power3.out" }, t0)
      .fromTo(
        letras,
        { yPercent: 120, rotation: lado * -28, opacity: 0 },
        { yPercent: 0, rotation: 0, opacity: 1, duration: 0.7, stagger: { each: 0.06, from: lado < 0 ? "start" : "end" }, ease: "power3.out" },
        t0 + 0.05,
      )
      .fromTo($("[data-gigante-ico]", c), { scale: 0.3, rotation: lado * 90, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 0.8, ease: "back.out(1.6)" }, t0 + 0.2);
    if (i < capas.length - 1)
      tl.to(c, { xPercent: -lado * 55, opacity: 0, duration: 0.7, ease: "power2.in" }, t0 + 1.35).to(
        letras,
        { yPercent: -40, rotation: -lado * 12, stagger: 0.03, duration: 0.5, ease: "power2.in" },
        t0 + 1.35,
      );
  });
  tl.to({}, { duration: 0.6 });
}

/* ---------- Reservan: una sola interfaz que se transforma paso a paso; la frase de al lado cambia ---------- */
function reservan() {
  const sec = $("[data-pin-reservan]");
  if (!sec) return;
  const frases = $$("[data-r-frase]", sec);
  const capas = $$("[data-r-capa]", sec);
  const tinta = getComputedStyle(document.documentElement).getPropertyValue("--tinta").trim();
  const tl = gsap.timeline({
    defaults: { ease: "power3.out" },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: `+=${capas.length * 75}%`, scrub: 1, refreshPriority: 3 },
  });
  capas.forEach((capa, i) => {
    if (i > 0) {
      tl.to(capas[i - 1]!, { opacity: 0, y: -30, scale: 0.97, duration: 0.45, ease: "power2.in" })
        .fromTo(capa, { opacity: 0, y: 40, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.6 }, "<0.25")
        .to(frases[i - 1]!, { opacity: 0, yPercent: -40, duration: 0.4, ease: "power2.in" }, "<-0.2")
        .fromTo(frases[i]!, { opacity: 0, yPercent: 50 }, { opacity: 1, yPercent: 0, duration: 0.5 }, "<0.25");
    }
    const elige = $$("[data-r-elige]", capa);
    if (elige.length) tl.from(elige, { backgroundColor: "rgba(0,0,0,0)", color: tinta, duration: 0.4 }, "+=0.15");
    const pop = $$("[data-r-pop]", capa);
    if (pop.length) tl.from(pop, { scale: 0.6, opacity: 0, stagger: 0.15, duration: 0.5, ease: "back.out(2)" }, "+=0.05");
    const aviso = $("[data-r-aviso]", capa);
    if (aviso) tl.from(aviso, { y: -80, opacity: 0, duration: 0.7, ease: "back.out(1.4)" }, "+=0.1");
    tl.to({}, { duration: 0.45 });
  });
  tl.to($(".reservan__caja", sec), { y: -50, opacity: 0, duration: 0.6, ease: "power2.in" });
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
  gsap.set(entra, { opacity: 0, x: 120, y: -120, rotation: 12 });
  gsap.set("[data-re-sub]", { opacity: 0, y: 20 });

  gsap.from($$("[data-gran]", sec), {
    yPercent: 115,
    stagger: 0.12,
    ease: "power4.out",
    scrollTrigger: { trigger: sec, start: "top 80%", end: "top 15%", scrub: 1 },
  });

  const tl = gsap.timeline({
    defaults: { ease: "power3.out", duration: 0.6 },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=240%", scrub: 1, refreshPriority: 2 },
  });
  tl.to(arcos, { strokeDashoffset: 0, stagger: 0.12 })
    .fromTo(aguja, { rotation: 0, svgOrigin: "100 100" }, { rotation: 300, svgOrigin: "100 100", duration: 2.6, ease: "none" }, 0)
    .fromTo(hueco, { opacity: 0 }, { opacity: 1, duration: 0.3 })
    .from(sale, { y: 20, opacity: 0, duration: 0.35 }, "<")
    .to(sale, { rotation: -16, y: "+=120", opacity: 0, duration: 0.6, ease: "power2.in" }, "+=0.35")
    .to(entra, { opacity: 1, x: 0, y: 0, rotation: 0, duration: 0.7, ease: "expo.out" }, "-=0.15")
    .to(lleno, { strokeDashoffset: 0, duration: 0.6 }, "<0.2")
    .to(hueco, { opacity: 0, duration: 0.3 }, "<")
    .to(svg, { scale: 1.04, duration: 0.2, yoyo: true, repeat: 1, transformOrigin: "50% 50%" })
    .to("[data-re-sub]", { opacity: 1, y: 0, duration: 0.4 })
    .to({}, { duration: 0.5 })
    .to(sec.querySelector(".reagenda__caja"), { y: -60, opacity: 0, duration: 0.6, ease: "power2.in" });
}

/* ---------- Panel: la sección se queda fija y el scroll avanza el carril pantalla por pantalla ---------- */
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
  ScrollTrigger.create({
    trigger: sec,
    pin: true,
    start: "top top",
    end: `+=${(n - 1) * 55}%`,
    refreshPriority: 1,
    onUpdate: (s) => c.irA(Math.min(n - 1, Math.floor(s.progress * n))),
  });
}

/* ---------- Plan: se revela por pasos (Gratis → Con voz → Negocio) ---------- */
function plan() {
  const sec = $("[data-pin-plan]");
  if (!sec) return;
  const cols = $$("[data-plan-col]", sec);
  const raya = $("[data-plan-raya]", sec);
  const linea = $(".plan__linea", sec);
  const mm = gsap.matchMedia();
  mm.add("(min-width: 60rem)", () => {
    const tl = gsap.timeline({
      defaults: { ease: "power3.out" },
      scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=200%", scrub: 1, refreshPriority: 0.5 },
    });
    cols.forEach((c, i) => {
      tl.from(c, { y: 90, opacity: 0, duration: 0.8 }, i * 0.9).from($$("[data-plan-item]", c), { x: -16, opacity: 0, stagger: 0.1, duration: 0.4 }, "<0.3");
      if (c.classList.contains("plan__col--destacado") && raya) tl.from(raya, { scaleX: 0, duration: 0.6 }, "<");
    });
    if (linea) tl.from(linea, { opacity: 0, y: 20, duration: 0.5 });
    tl.to({}, { duration: 0.5 });
  });
  mm.add("(max-width: 59.99rem)", () => {
    cols.forEach((c) =>
      gsap.from(c, { y: 70, opacity: 0, ease: "power3.out", scrollTrigger: { trigger: c, start: "top 95%", end: "top 60%", scrub: 1 } }),
    );
    if (raya) gsap.from(raya, { scaleX: 0, ease: "none", scrollTrigger: { trigger: raya, start: "top 85%", end: "top 55%", scrub: 1 } });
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
