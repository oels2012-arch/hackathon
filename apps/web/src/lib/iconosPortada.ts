// v8 (Eddy, 12 dic): los íconos de la portada llegan desde fuera de los lados y se acomodan con un rebotito.
// Vive en su propia capa ([data-portada-llega]) para no chocar con movimiento.ts, que anima la capa de afuera
// ([data-portada-ico]: aparece y se va con el scroll).
// Arranca cuando el loader sale (su clase "sale", la misma llamada que dispara la coreografía de la portada),
// un poco después de que aparece el orbe. Sin JS o con "reducir movimiento": los íconos ya están en su lugar, quietos.
//
// v10 (Eddy: "que estén en constante movimiento, girando en órbita, flotando, y que reaccionen al cursor"):
// · órbita: cada ícono da vueltas en una elipse suave (8–16 s por vuelta, unos al revés), con giro propio y
//   respiración de escala → capa [data-portada-orbita].
// · cursor (solo mouse): los cercanos se apartan con resorte suave y se inclinan, y vuelven al alejarse; un leve
//   paralaje con profundidad (data-profundidad) sustituye al de movimiento.ts → capa [data-portada-reacciona].
// · encima de uno: crece un poco y gira con rebote (el <svg> mismo).
// Un solo bucle (gsap.ticker), pausado cuando la portada no se ve. Valores visuales: tokens "v10 portada" (marca.css).
import gsap from "gsap";

/** segundos después de que sale el loader (el orbe aparece a ~0.25 s) */
const INICIO = 0.7;
const ESCALON = 0.1;

interface Vivo {
  orbita: HTMLElement;
  reac: HTMLElement;
  ico: SVGElement | null;
  ancla: HTMLElement; // capa de afuera: su centro es el "lugar" del ícono
  rx: number;
  ry: number;
  w: number; // rad/s (con signo: unos giran al revés)
  fase: number;
  wGiro: number;
  wResp: number;
  prof: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  encima: boolean;
  lado: number;
}

const token = (nombre: string, def: number) => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(nombre));
  return Number.isFinite(v) ? v : def;
};

export function montarIconosPortada() {
  const raiz = document.documentElement;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  if (!raiz.classList.contains("mov") || quieto.matches) return;
  const capas = Array.from(document.querySelectorAll<HTMLElement>("[data-portada-llega]")).filter(
    (c) => c.offsetParent !== null, // los ocultos en celular no cuentan para el escalonado
  );
  if (!capas.length) return;

  // punto de partida: justo afuera de su orilla, inclinados y un poco más chicos
  const fuera = (c: HTMLElement) => {
    const r = c.getBoundingClientRect();
    return c.dataset.portadaLlega === "der" ? innerWidth - r.left + r.width + 40 : -(r.right + r.width + 40);
  };
  capas.forEach((c, i) => {
    const izq = c.dataset.portadaLlega !== "der";
    gsap.set(c, {
      x: fuera(c),
      y: (i % 3) * 14 - 14,
      rotation: (izq ? -1 : 1) * (22 + (i % 4) * 4),
      scale: 0.8,
    });
  });

  let listo = false;
  const entra = () => {
    if (listo) return;
    listo = true;
    obs.disconnect();
    const tl = gsap.timeline({ delay: INICIO });
    capas.forEach((c, i) => {
      const t = i * ESCALON;
      tl.to(c, { x: 0, duration: 1.35, ease: "power3.out" }, t)
        .to(c, { y: 0, duration: 1.1, ease: "sine.out" }, t)
        // el giro y el tamaño pasan un poquito de largo y regresan: el rebote suave al acomodarse
        .to(c, { rotation: 0, duration: 1.6, ease: "back.out(2.2)" }, t + 0.15)
        .to(c, { scale: 1, duration: 1.3, ease: "back.out(2.6)" }, t + 0.2);
    });
    tl.eventCallback("onComplete", () => gsap.set(capas, { clearProps: "transform" }));
    // v10: la órbita despierta mientras se acomodan (crece de 0 a su tamaño, sin tirón)
    vida.arranca(INICIO + 1.1);
  };

  const vida = montarVida(capas, quieto);

  const loader = document.querySelector<HTMLElement>("[data-loader]");
  const revisa = () => {
    if (loader ? loader.classList.contains("sale") : raiz.classList.contains("cargado")) entra();
  };
  const obs = new MutationObserver(revisa);
  obs.observe(loader ?? raiz, { attributes: true, attributeFilter: ["class"] });
  revisa();
}

/* ---------- v10: órbita continua + reacción al cursor, en un solo bucle ---------- */
function montarVida(capas: HTMLElement[], quieto: MediaQueryList) {
  const seccion = document.getElementById("inicio");
  const conMouse = matchMedia("(pointer: fine)");

  const radio = token("--orbita-radio", 0.34);
  const vuelta = token("--orbita-vuelta", 12);
  const giro = token("--orbita-giro", 7);
  const respira = token("--orbita-respira", 0.05);
  const alcance = token("--repele-alcance", 190);
  const empuje = token("--repele-empuje", 74);
  const inclina = token("--repele-inclina", 16);
  const escEncima = token("--ico-encima-escala", 1.24);
  const giroEncima = token("--ico-encima-giro", 25);

  const vivos: Vivo[] = [];
  capas.forEach((c, i) => {
    const orbita = c.querySelector<HTMLElement>("[data-portada-orbita]");
    const reac = c.querySelector<HTMLElement>("[data-portada-reacciona]");
    const ancla = c.closest<HTMLElement>("[data-portada-ico]");
    if (!orbita || !reac || !ancla) return;
    // vueltas entre ~8 y ~16 s (con la vuelta media de 12 s); uno de cada tres va al revés
    const periodo = vuelta * (0.67 + ((i * 0.37) % 1) * 0.66);
    vivos.push({
      orbita,
      reac,
      ico: reac.querySelector<SVGElement>("svg.ico"),
      ancla,
      rx: 0,
      ry: 0,
      w: ((Math.PI * 2) / periodo) * (i % 3 === 1 ? -1 : 1),
      fase: i * 2.1,
      wGiro: (Math.PI * 2) / (periodo * 0.8),
      wResp: (Math.PI * 2) / (periodo * 0.55),
      prof: Number(reac.dataset.profundidad) || 1,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      encima: false,
      lado: c.dataset.portadaLlega === "der" ? 1 : -1,
    });
  });

  // el radio va en "em" del ícono: en celular (íconos chicos) la órbita también es chica
  const mide = () =>
    vivos.forEach((v, i) => {
      const em = parseFloat(getComputedStyle(v.orbita).fontSize) || 40;
      v.rx = em * radio * (0.75 + (i % 4) * 0.12);
      v.ry = v.rx * (0.5 + (i % 3) * 0.1);
    });
  mide();
  addEventListener("resize", mide, { passive: true });

  // puntero (null = fuera de la ventana o sin mouse)
  let px: number | null = null;
  let py = 0;
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !conMouse.matches) return;
      px = e.clientX;
      py = e.clientY;
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => (px = null));
  addEventListener("blur", () => (px = null));

  const amp = { v: 0 }; // 0 → 1: la órbita crece al despertar
  let t = 0;
  let visible = true;
  let arrancado = false;
  let corriendo = false;

  const sueltaEncima = (v: Vivo) => {
    v.encima = false;
    if (v.ico) gsap.to(v.ico, { scale: 1, rotation: 0, duration: 1.1, ease: "elastic.out(1, 0.45)", overwrite: true });
  };

  const tick = (_tiempo: number, dtMs: number) => {
    const dt = Math.min(dtMs, 50) / 1000;
    const k = dt * 60; // pasos de resorte por cuadro a 60 fps
    t += dt;
    const a = amp.v;

    // 1) lecturas (todas juntas, antes de escribir: un solo cálculo de diseño por cuadro)
    const hay = px !== null && conMouse.matches;
    const centros = hay
      ? vivos.map((v) => {
          const r = v.ancla.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2] as const;
        })
      : null;

    // 2) cuentas y escrituras
    vivos.forEach((v, i) => {
      // órbita
      const ang = t * v.w + v.fase;
      const x = Math.cos(ang) * v.rx * a;
      const y = Math.sin(ang) * v.ry * a;
      const rot = Math.sin(t * v.wGiro + v.fase) * giro * a;
      const esc = 1 + Math.sin(t * v.wResp + v.fase * 0.7) * respira * a;
      v.orbita.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${esc.toFixed(4)})`;

      // reacción: a dónde quiere ir (lejos del puntero + leve paralaje con profundidad)
      let tx = 0;
      let ty = 0;
      if (centros && px !== null) {
        const [cx, cy, medio] = centros[i];
        const dx = cx + v.ox - px;
        const dy = cy + v.oy - py;
        const d = Math.hypot(dx, dy) || 1;
        if (d < alcance) {
          const f = (1 - d / alcance) ** 2;
          tx = (dx / d) * empuje * f;
          ty = (dy / d) * empuje * f;
        }
        tx += -(px / innerWidth - 0.5) * 22 * v.prof;
        ty += -(py / innerHeight - 0.5) * 16 * v.prof;
        // encima de uno: crece y gira con rebote
        const toca = d < medio * 1.15;
        if (toca && !v.encima) {
          v.encima = true;
          if (v.ico)
            gsap.to(v.ico, {
              scale: escEncima,
              rotation: giroEncima * v.lado,
              duration: 0.9,
              ease: "back.out(3.2)",
              overwrite: true,
            });
        } else if (!toca && v.encima && d > medio * 1.5) sueltaEncima(v);
      } else if (v.encima) sueltaEncima(v);

      // resorte suave (un poquito de rebote al volver a su órbita)
      v.vx = (v.vx + (tx - v.ox) * 0.045 * k) * 0.84 ** k;
      v.vy = (v.vy + (ty - v.oy) * 0.045 * k) * 0.84 ** k;
      v.ox += v.vx * k;
      v.oy += v.vy * k;
      const inc = gsap.utils.clamp(-inclina, inclina, v.vx * 1.4 + v.ox * 0.14);
      v.reac.style.transform = `translate3d(${v.ox.toFixed(2)}px, ${v.oy.toFixed(2)}px, 0) rotate(${inc.toFixed(2)}deg)`;
    });
  };

  const pon = () => {
    const debe = arrancado && visible && !quieto.matches;
    if (debe && !corriendo) gsap.ticker.add(tick);
    if (!debe && corriendo) gsap.ticker.remove(tick);
    corriendo = debe;
  };

  // pausa cuando la portada no se ve
  if (seccion)
    new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        pon();
      },
      { rootMargin: "80px 0px" },
    ).observe(seccion);

  // si el usuario pide "reducir movimiento" a media visita: todo quieto, en su lugar
  quieto.addEventListener("change", () => {
    pon();
    if (quieto.matches)
      vivos.forEach((v) => {
        v.orbita.style.transform = "";
        v.reac.style.transform = "";
        if (v.ico) gsap.set(v.ico, { clearProps: "transform" });
      });
  });

  return {
    arranca(retraso: number) {
      if (arrancado) return;
      arrancado = true;
      gsap.to(amp, { v: 1, duration: 2.6, delay: retraso, ease: "sine.inOut" });
      pon();
    },
  };
}
