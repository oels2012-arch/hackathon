// Lenguaje de movimiento ¡YAKéDO! (design.md):
// 1) la mano señala y lo señalado aparece; 2) los íconos son la estela: vuelan, se acomodan, se van;
// 3) los títulos se arman por palabra y salen hacia arriba; 4) el fondo cambia suave por momento.
// Mejora progresiva: todo es visible sin JS. Aquí solo se anima "desde" su lugar final.
// Nunca se usa visibility:hidden en contenido (así Tab no se salta nada).
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

const $ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) => raiz.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, raiz: ParentNode = document) =>
  Array.from(raiz.querySelectorAll<T>(sel));

let lenis: Lenis | null = null;

export function iniciar() {
  const raiz = document.documentElement;
  const conMov = raiz.classList.contains("mov");
  giroQueCambia(conMov);
  if (!conMov) return;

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
    estelas();
    problema();
    facil();
    reservan();
    reagenda();
    panel();
    giros();
    cierre();
    enormes();
    relojes();
    focoVisible();
    // Las secciones fijas cambian dónde empieza todo lo que va después: se calculan primero.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    loader();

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

/* ---------- Portada: la palabra del negocio cambia en su lugar ---------- */
function giroQueCambia(conMov: boolean) {
  const datos = $("[data-giros]");
  const texto = $("[data-giro-texto]");
  const iconos = $$("[data-giro-icono]");
  if (!datos || !texto || !conMov) return; // con reduced motion la palabra se queda quieta
  const giros = JSON.parse(datos.textContent || "[]") as { nombre: string; color: string }[];
  const portada = $("#inicio");
  let i = 0;
  let pausa = false;
  portada?.addEventListener("pointerenter", () => (pausa = true));
  portada?.addEventListener("pointerleave", () => (pausa = false));
  portada?.addEventListener("focusin", () => (pausa = true));
  portada?.addEventListener("focusout", () => (pausa = false));
  setInterval(() => {
    if (pausa || document.hidden || !document.documentElement.classList.contains("mov")) return;
    const sig = (i + 1) % giros.length;
    const g = giros[sig]!;
    gsap
      .timeline()
      .to([texto, iconos[i]!], { yPercent: -60, opacity: 0, duration: 0.22, ease: "power2.in" })
      .add(() => {
        texto.textContent = g.nombre;
        texto.className = `portada__giro-texto c-${g.color}`;
        iconos.forEach((ic, k) => ic.classList.toggle("activo", k === sig));
      })
      .fromTo(
        [texto, iconos[sig]!],
        { yPercent: 60, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.35, ease: "back.out(1.7)" },
      )
      .set(iconos[i]!, { clearProps: "all" });
    i = sig;
  }, 1900);
}

/* ---------- Loader ---------- */
function loader() {
  const l = $("[data-loader]");
  if (!l) return;
  l.style.animation = "none"; // el JS toma el control (el CSS solo era red de seguridad)
  const icos = $$("[data-loader-ico]", l);
  const logo = $("[data-loader-logo]", l)!;
  const letras = $$(".logo__letra", logo);
  const manos = $$(".logo__mano", logo);
  lenis?.stop();

  const fin = () => {
    document.documentElement.classList.add("cargado");
    lenis?.start();
    ScrollTrigger.refresh();
  };
  const tl = gsap.timeline({ onComplete: fin });
  tl.from(icos, {
    x: () => gsap.utils.random(-70, 70) + "vw",
    y: () => gsap.utils.random(-70, 70) + "vh",
    rotation: () => gsap.utils.random(-200, 200),
    scale: 0.2,
    opacity: 0,
    duration: 0.9,
    stagger: 0.05,
    ease: "power3.out",
  })
    .from(letras, { yPercent: 120, opacity: 0, stagger: 0.06, duration: 0.5, ease: "back.out(1.6)" }, 0.25)
    .to($(".erelo__minutos", logo), { rotation: 720, svgOrigin: "50 55", duration: 1.25, ease: "power2.inOut" }, 0.25)
    .to($(".erelo__horas", logo), { rotation: 360, svgOrigin: "50 55", duration: 1.25, ease: "power2.inOut" }, 0.25)
    .from(manos[0]!, { x: -60, opacity: 0, duration: 0.4, ease: "power3.out" }, 0.95)
    .from(manos[1]!, { x: 60, opacity: 0, duration: 0.4, ease: "power3.out" }, 0.95)
    .to(manos[0]!, { x: 12, duration: 0.14, yoyo: true, repeat: 1, ease: "power1.inOut" }, 1.35)
    .to(manos[1]!, { x: -12, duration: 0.14, yoyo: true, repeat: 1, ease: "power1.inOut" }, 1.35)
    .to(icos, { scale: 0.4, opacity: 0, duration: 0.3, stagger: 0.02 }, 1.6)
    .to(logo, { scale: 1.6, y: "-12vh", opacity: 0, duration: 0.45, ease: "power2.in" }, 1.7)
    .to(l, { opacity: 0, duration: 0.35 }, 1.85)
    .add(portadaEntra(), 1.8);

  // Saltable: cualquier tecla o toque lo termina.
  const saltar = () => tl.progress(1);
  addEventListener("keydown", saltar, { once: true });
  l.addEventListener("pointerdown", saltar, { once: true });
}

function portadaEntra() {
  const tl = gsap.timeline();
  tl.from("[data-portada-palabra], [data-giro]", { yPercent: 80, opacity: 0, stagger: 0.09, duration: 0.6, ease: "power3.out" })
    .from("[data-portada-sub]", { y: 24, opacity: 0, duration: 0.5, ease: "power3.out" }, 0.25)
    .from("[data-portada-boton]", { scale: 0.6, opacity: 0, duration: 0.55, ease: "back.out(1.8)" }, 0.35)
    .from(
      "#inicio [data-vuela]",
      {
        x: (_i: number, el: Element) => ((el as HTMLElement).style.left.startsWith("9") ? -1 : 1) * 160,
        opacity: 0,
        scale: 0.3,
        rotation: () => gsap.utils.random(-90, 90),
        stagger: 0.04,
        duration: 0.7,
        ease: "power3.out",
      },
      0.1,
    );
  return tl;
}

/* ---------- Regla 4: el fondo cambia suave por momento ---------- */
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

/* ---------- Regla 3: títulos que se arman por palabra ---------- */
function titulos() {
  $$("[data-titulo]").forEach((h) => {
    if (h.closest("[data-pin-facil]")) return;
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
    aviso: { y: 50, scale: 0.7, opacity: 0, rotation: -4 },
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

/* ---------- Regla 2: la estela de íconos ---------- */
function estelas() {
  $$("section").forEach((sec) => {
    if (sec.id === "inicio") return; // la portada entra con el loader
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
  $$(".estela").forEach((e) => {
    gsap.to(e, {
      yPercent: -25,
      opacity: 0,
      ease: "none",
      scrollTrigger: { trigger: e.parentElement, start: "bottom 70%", end: "bottom top", scrub: true },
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

/* ---------- Así de fácil: la app se arma como video (sección fija) ---------- */
function facil() {
  const sec = $("[data-pin-facil]");
  if (!sec) return;
  const pasos = $$(".paso", sec);
  const [p0, p1, p2] = pasos as [HTMLElement, HTMLElement, HTMLElement];
  gsap.set([p1, p2], { opacity: 0, y: 50 });

  // Entrada del primer paso antes de fijarse
  gsap.from([...$$(".paso__titulo", p0), $(".cel", p0)], {
    y: 80,
    opacity: 0,
    stagger: 0.15,
    ease: "power2.out",
    scrollTrigger: { trigger: sec, start: "top 85%", end: "top 15%", scrub: 0.8 },
  });

  const tl = gsap.timeline({
    defaults: { ease: "power2.inOut" },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=320%", scrub: 0.8, refreshPriority: 2 },
  });
  tl.from($$("[data-onda] i", p0), { scaleY: 0.15, stagger: 0.04, duration: 1 })
    .from($("[data-globo]", p0), { y: 30, opacity: 0, scale: 0.9, duration: 1 }, "<0.3")
    .to({}, { duration: 0.6 })
    .to(p0, { y: -50, opacity: 0, duration: 0.8 })
    .to(p1, { y: 0, opacity: 1, duration: 0.8 }, "<0.2")
    .to($("[data-foto]", p1), { scale: 0.75, rotation: 0, opacity: 0.35, y: -6, duration: 1 })
    .from($$("[data-servicio]", p1), { x: 50, opacity: 0, stagger: 0.25, duration: 0.8 }, "<0.3")
    .to({}, { duration: 0.6 })
    .to(p1, { y: -50, opacity: 0, duration: 0.8 })
    .to(p2, { y: 0, opacity: 1, duration: 0.8 }, "<0.2")
    .from($$("[data-arma]", p2), { y: 24, opacity: 0, stagger: 0.15, duration: 0.6 }, "<0.3")
    .to({}, { duration: 0.8 })
    // salida: el título sube y el celular se va
    .to($(".paso__titulo", p2), { y: -60, opacity: 0, duration: 0.8 })
    .to($(".cel", p2), { y: -80, scale: 0.9, opacity: 0, duration: 0.8 }, "<0.1");
}

/* ---------- Clientes reservan: pantallas apiladas a distinto ritmo ---------- */
function reservan() {
  $$("[data-vel]").forEach((capa) => {
    const vel = Number(capa.dataset.vel ?? 0);
    const pila = capa.parentElement!;
    gsap.fromTo(
      capa,
      { y: () => vel * innerHeight },
      { y: () => -vel * innerHeight, ease: "none", scrollTrigger: { trigger: pila, start: "top bottom", end: "bottom top", scrub: true, invalidateOnRefresh: true } },
    );
    gsap.from(capa, {
      x: vel > 0.1 ? -120 : vel < 0 ? 120 : 0,
      opacity: 0,
      ease: "power2.out",
      scrollTrigger: { trigger: pila, start: "top 95%", end: "top 45%", scrub: 0.8 },
    });
  });
}

/* ---------- Momento grande: nadie se queda sin su cita ---------- */
function reagenda() {
  const sec = $("[data-pin-reagenda]");
  if (!sec) return;
  const slot = $("[data-fila='hueco'] .agenda__slot", sec)!;
  const sale = $("[data-sale]", sec)!;
  const raya = $(".agenda__raya", sec)!;
  const entra = $("[data-entra-luis]", sec)!;
  const msgs = $$("[data-msg]", sec);
  const apagado = "rgba(252, 254, 253, 0.1)";

  gsap.set(slot, { backgroundColor: apagado, color: "#fcfefd", borderColor: "rgba(252,254,253,0)" });
  gsap.set(raya, { scaleX: 0 });
  gsap.set(sale, { opacity: 1 });
  gsap.set(entra, { opacity: 0, x: 24 });
  gsap.set(msgs, { opacity: 0, y: 24 });
  gsap.set("[data-re-sub]", { opacity: 0, y: 20 });

  gsap.from($$("[data-gran]", sec), {
    yPercent: 115,
    stagger: 0.12,
    ease: "power3.out",
    scrollTrigger: { trigger: sec, start: "top 80%", end: "top 15%", scrub: 0.8 },
  });
  gsap.from(".agenda__fila", {
    x: 60,
    opacity: 0,
    stagger: 0.1,
    scrollTrigger: { trigger: sec, start: "top 70%", end: "top 10%", scrub: 0.8 },
  });

  const tl = gsap.timeline({
    defaults: { ease: "power2.out", duration: 0.8 },
    scrollTrigger: { trigger: sec, pin: true, start: "top top", end: "+=260%", scrub: 0.8, refreshPriority: 1 },
  });
  tl.to(msgs[0]!, { opacity: 1, y: 0 })
    .to(raya, { scaleX: 1 }, "<")
    .to(sale, { opacity: 0.45 }, "<")
    .to(slot, { backgroundColor: "rgba(252,254,253,0)", borderColor: "rgba(252,254,253,0.55)" }, "<")
    .to(msgs[1]!, { opacity: 1, y: 0 }, "+=0.3")
    .fromTo(msgs[2]!, { opacity: 0, y: 24, scale: 0.6 }, { opacity: 1, y: 0, scale: 1, ease: "back.out(2)" }, "+=0.3")
    .to(sale, { opacity: 0, x: -24 }, "+=0.2")
    .to(entra, { opacity: 1, x: 0 }, "<0.2")
    .fromTo("[data-anillo]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2 }, "<")
    .to(slot, { backgroundColor: "#01a66e", color: "#092727", borderColor: "rgba(1,166,110,1)", boxShadow: "0 0 0 8px rgba(1,166,110,0.25), 0 0 48px rgba(1,166,110,0.55)" }, "<")
    .to(msgs[3]!, { opacity: 1, y: 0 }, "<0.3")
    .to("[data-re-sub]", { opacity: 1, y: 0 }, "+=0.2")
    .to({}, { duration: 0.8 })
    .to(sec.querySelector(".reagenda__caja"), { y: -60, opacity: 0, duration: 0.8, ease: "power2.in" });
}

/* ---------- Panel: la pregunta se vuelve gráfica ---------- */
function panel() {
  const barras = $$("[data-barra]");
  if (!barras.length) return;
  gsap.from(barras, {
    scaleX: 0,
    stagger: 0.15,
    ease: "power2.out",
    scrollTrigger: { trigger: barras[0]!.closest("figure"), start: "top 80%", end: "top 35%", scrub: 0.8 },
  });
  const orbe = $("[data-orbe-panel]");
  if (orbe)
    gsap.fromTo(orbe, { scale: 0.6 }, { scale: 1.08, ease: "sine.inOut", scrollTrigger: { trigger: orbe, start: "top 95%", end: "top 50%", scrub: true } });
}

/* ---------- Todos los giros: vuelan y se acomodan en arco ---------- */
function giros() {
  const items = $$("[data-giro-arco]");
  if (!items.length) return;
  gsap.from(items, {
    x: () => gsap.utils.random(-0.45, 0.45) * innerWidth,
    y: () => gsap.utils.random(-0.4, 0.5) * innerHeight,
    rotation: () => gsap.utils.random(-120, 120),
    scale: 0.4,
    opacity: 0,
    stagger: { each: 0.03, from: "center" },
    ease: "power3.out",
    scrollTrigger: { trigger: items[0]!.closest("ul"), start: "top 95%", end: "center 55%", scrub: 0.9 },
  });
}

/* ---------- Cierre: logo gigante letra por letra + botón que crece ---------- */
function cierre() {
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
    if (b.closest("#inicio")) return;
    gsap.fromTo(b, { scale: 0.75 }, { scale: 1.12, ease: "none", scrollTrigger: { trigger: b, start: "top bottom", end: "center 45%", scrub: true } });
  });
}

/* ---------- Palabras enormes: cruzan la pantalla cortadas por el borde ---------- */
function enormes() {
  $$("[data-enorme]").forEach((p) => {
    const s = Number(p.dataset.enorme ?? 1);
    gsap.fromTo(
      p,
      { xPercent: 30 * s },
      { xPercent: -45 * s, ease: "none", scrollTrigger: { trigger: p.parentElement, start: "top bottom", end: "bottom top", scrub: true } },
    );
  });
  // Cierre: el logo gigante se desliza un poco (cortado por el borde)
  const logo = $("[data-logo-gigante]");
  if (logo)
    gsap.fromTo(logo, { xPercent: 8 }, { xPercent: -6, ease: "none", scrollTrigger: { trigger: logo, start: "top bottom", end: "bottom top", scrub: true } });
}

/* ---------- Abstracto del reloj: arcos y manecillas giran con el scroll ---------- */
function relojes() {
  $$("[data-gira]").forEach((g) => {
    const vel = Number(g.dataset.gira ?? 1);
    const sec = g.closest(".momento, section, div") ?? g;
    gsap.fromTo(
      g,
      { rotation: -90 * vel, svgOrigin: "100 100" },
      { rotation: 90 * vel, svgOrigin: "100 100", ease: "none", scrollTrigger: { trigger: sec, start: "top bottom", end: "bottom top", scrub: true } },
    );
  });
  const aguja = $("[data-anillo-aguja]");
  if (aguja) gsap.fromTo(aguja, { rotation: -120, svgOrigin: "100 100" }, { rotation: 128, svgOrigin: "100 100", ease: "none", scrollTrigger: { trigger: aguja.closest("section"), start: "top 60%", end: "bottom top", scrub: true } });
}

/* ---------- Tab: lo enfocado siempre queda a la vista (no a media animación) ---------- */
function focoVisible() {
  document.addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement;
    if (!el || el === document.body || el.closest("[data-barra]")) return;
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.2 || r.bottom > innerHeight * 0.6) {
      window.scrollTo({ top: scrollY + r.top - innerHeight * 0.35, behavior: "instant" });
      ScrollTrigger.update();
    }
  });
}
