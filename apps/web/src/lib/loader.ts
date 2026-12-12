// Loader: partículas → logo ¡YAKéDO! → partículas → orbe de la portada. ~3 s, saltable.
// v4 (Eddy): el paso partículas → orbe va al doble de lento y con curva suave de entrada y salida.
// Las posiciones del logo se sacan dibujando cada letra (misma fuente y tamaño) en un lienzo aparte
// y tomando sus pixeles; la é-reloj se arma sobre su anillo. Nada se lee del DOM dentro del cuadro a cuadro.
import gsap from "gsap";

interface P { sx: number; sy: number; lx: number; ly: number; ox: number; oy: number; c: string; d: number; r: number }

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll<T>(s));

function puntosDelLogo(logo: HTMLElement, max: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const off = document.createElement("canvas");
  const ctx = off.getContext("2d", { willReadFrequently: true })!;
  for (const letra of $$(".logo__letra", logo)) {
    const r = letra.getBoundingClientRect();
    if (letra.classList.contains("logo__letra--e")) {
      // anillo de la é-reloj: centro (50,55) radio 34 en su viewBox de 100
      const svg = $("svg", letra)!.getBoundingClientRect();
      const k = svg.width / 100;
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 1.75 - Math.PI * 0.12;
        const rr = (34 + (Math.random() - 0.5) * 12) * k;
        pts.push({ x: svg.left + 50 * k + Math.cos(a) * rr, y: svg.top + 55 * k + Math.sin(a) * rr });
      }
      continue;
    }
    const cs = getComputedStyle(letra);
    const fs = parseFloat(cs.fontSize);
    const w = Math.ceil(r.width) + 4;
    const h = Math.ceil(fs * 1.3);
    off.width = w;
    off.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.font = `400 ${fs}px ${cs.fontFamily}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#000";
    // la caja de línea (line-height 1) deja la línea base cerca del 80% de la letra
    const base = fs * 0.86;
    ctx.fillText(letra.textContent ?? "", 0, base);
    const datos = ctx.getImageData(0, 0, w, h).data;
    const paso = Math.max(2, Math.round(fs / 26));
    for (let y = 0; y < h; y += paso)
      for (let x = 0; x < w; x += paso)
        if (datos[(y * w + x) * 4 + 3]! > 128) pts.push({ x: r.left + x, y: r.top + y - fs * 0.02 });
  }
  // recorta al máximo repartiendo parejo
  if (pts.length > max) {
    const salto = pts.length / max;
    return Array.from({ length: max }, (_, i) => pts[Math.floor(i * salto)]!);
  }
  return pts;
}

export function correrLoader(onFin: () => void, alEntrarPortada: () => gsap.core.Timeline) {
  const l = $("[data-loader]");
  if (!l) return onFin();
  l.style.animation = "none"; // el JS toma el control (el CSS solo era red de seguridad)
  const lienzo = $<HTMLCanvasElement>("[data-loader-lienzo]", l)!;
  const logo = $("[data-loader-logo]", l)!;
  const listo = $("[data-loader-listo]", l)!;
  const letras = $$(".logo__letra", logo);
  const manos = $$(".logo__mano", logo);
  const orbePortada = $("#orbe-portada");
  const ctx = lienzo.getContext("2d")!;

  const W = innerWidth;
  const H = innerHeight;
  const dpr = Math.min(2, devicePixelRatio || 1);
  lienzo.width = W * dpr;
  lienzo.height = H * dpr;

  const css = getComputedStyle(document.documentElement);
  const paleta = ["--verde", "--azul", "--uva", "--rosa", "--miel", "--tinta"].map((v) => css.getPropertyValue(v).trim());

  const logoPts = puntosDelLogo(logo, 1100);
  // orbe de la portada: esfera proyectada en su caja
  const ro = orbePortada?.getBoundingClientRect();
  const ocx = ro ? ro.left + ro.width / 2 : W / 2;
  const ocy = ro ? ro.top + ro.height / 2 : H / 2;
  const oR = ro ? (ro.width / 2) * 0.9 : 120;
  const ga = Math.PI * (3 - Math.sqrt(5));
  const n = logoPts.length;
  const ps: P[] = logoPts.map((lp, i) => {
    const y = 1 - (i / Math.max(1, n - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const t = ga * i;
    const z = Math.sin(t) * rr;
    const k = (oR * 1.45) / (1.9 - z * 0.6);
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.max(W, H) * (0.55 + Math.random() * 0.4);
    return {
      sx: W / 2 + Math.cos(ang) * dist,
      sy: H / 2 + Math.sin(ang) * dist,
      lx: lp.x,
      ly: lp.y,
      ox: ocx + Math.cos(t) * rr * k,
      oy: ocy + (y * Math.cos(0.35) - z * Math.sin(0.35)) * k,
      c: y < -0.25 ? paleta[0]! : y < 0.35 ? paleta[1]! : paleta[2]!,
      d: Math.random(),
      r: 1.1 + Math.random() * 1.4,
    };
  });
  // al armar el logo, cada partícula usa un color del logo (estela de colores); al ir al orbe, el del orbe
  const colorLogo = ps.map((_, i) => paleta[i % paleta.length]!);

  const est = { armado: 0, alfa: 1, orbe: 0 };
  const facil = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  // entrada y salida suaves (para que el orbe se arme sin prisa)
  const suave = (t: number) => {
    const x = Math.min(1, Math.max(0, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const dibujar = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (est.alfa <= 0.01) return;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      let x: number, y: number;
      if (est.orbe > 0) {
        const a = suave((est.orbe - p.d * 0.35) / 0.65);
        x = p.lx + (p.ox - p.lx) * a;
        y = p.ly + (p.oy - p.ly) * a;
        ctx.fillStyle = a > 0.5 ? p.c : colorLogo[i]!;
      } else {
        const a = facil((est.armado - p.d * 0.35) / 0.65);
        x = p.sx + (p.lx - p.sx) * a;
        y = p.sy + (p.ly - p.sy) * a;
        ctx.fillStyle = colorLogo[i]!;
      }
      ctx.globalAlpha = est.alfa;
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  gsap.ticker.add(dibujar);

  if (orbePortada) gsap.set(orbePortada, { opacity: 0 });
  gsap.set(letras, { opacity: 0 });
  gsap.set(manos, { opacity: 0 });

  const fin = () => {
    gsap.ticker.remove(dibujar);
    if (orbePortada) gsap.set(orbePortada, { opacity: 1 });
    onFin();
  };
  const tl = gsap.timeline({ onComplete: fin });
  tl
    // 1) las partículas llegan y arman las letras
    .to(est, { armado: 1, duration: 0.95, ease: "none" }, 0)
    // 2) las letras de verdad aparecen encima y las partículas se apagan
    .to(letras, { opacity: 1, duration: 0.25, stagger: 0.05, ease: "power1.out" }, 0.75)
    .to(est, { alfa: 0, duration: 0.3 }, 0.95)
    // 3) las manos entran señalando
    .fromTo(manos[0]!, { x: -70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: "power3.out" }, 0.95)
    .fromTo(manos[1]!, { x: 70, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: "power3.out" }, 0.95)
    .to(manos[0]!, { x: 10, duration: 0.11, yoyo: true, repeat: 1, ease: "power1.inOut" }, 1.3)
    .to(manos[1]!, { x: -10, duration: 0.11, yoyo: true, repeat: 1, ease: "power1.inOut" }, 1.3)
    // 4) la manecilla da su vuelta
    // la barra de la e empieza apuntando a la izquierda y barre por arriba hasta la derecha: así se lee reloj y luego "e"
    .fromTo($(".erelo__horas", logo), { rotation: 180, svgOrigin: "50 55" }, { rotation: 360, svgOrigin: "50 55", duration: 0.75, ease: "power2.inOut" }, 0.8)
    .fromTo($(".erelo__minutos", logo), { rotation: -90, svgOrigin: "50 55" }, { rotation: 0, svgOrigin: "50 55", duration: 0.75, ease: "power2.inOut" }, 0.8)
    // 5) ¡listo!: rebote y asentado
    .to(logo, { scale: 1.12, duration: 0.14, ease: "power2.out" }, 1.52)
    .to(logo, { scale: 1, duration: 0.3, ease: "back.out(3)" }, 1.66)
    .fromTo(listo, { opacity: 0, y: 10, scale: 0.6 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "back.out(2.6)" }, 1.55)
    // 6) el logo se deshace en partículas que forman el orbe de la portada
    .set(est, { alfa: 1, orbe: 0.001 }, 1.85)
    .to([logo, listo], { opacity: 0, duration: 0.18 }, 1.85)
    .to(est, { orbe: 1, duration: 1.15, ease: "sine.inOut" }, 1.85)
    .to(l, { backgroundColor: "rgba(0,0,0,0)", duration: 0.6 }, 2.4)
    .to(orbePortada ?? {}, { opacity: 1, duration: 0.45 }, 2.75)
    .to(est, { alfa: 0, duration: 0.4 }, 2.85)
    .add(alEntrarPortada(), 2.5);

  const saltar = () => tl.progress(1);
  addEventListener("keydown", saltar, { once: true });
  l.addEventListener("pointerdown", saltar, { once: true });
}
