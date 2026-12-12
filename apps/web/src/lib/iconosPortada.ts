// v8 (Eddy, 12 dic): los íconos de la portada llegan desde fuera de los lados y se acomodan con un rebotito.
// Vive en su propia capa ([data-portada-llega]) para no chocar con movimiento.ts, que anima la capa de afuera
// ([data-portada-ico]: aparece y se va con el scroll) ni con el paralaje del puntero ([data-par], capa de adentro).
// Arranca cuando el loader sale (su clase "sale", la misma llamada que dispara la coreografía de la portada),
// un poco después de que aparece el orbe. Sin JS o con "reducir movimiento": los íconos ya están en su lugar, quietos.
import gsap from "gsap";

/** segundos después de que sale el loader (el orbe aparece a ~0.25 s) */
const INICIO = 0.7;
const ESCALON = 0.1;

export function montarIconosPortada() {
  const raiz = document.documentElement;
  if (!raiz.classList.contains("mov") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
  };

  const loader = document.querySelector<HTMLElement>("[data-loader]");
  const revisa = () => {
    if (loader ? loader.classList.contains("sale") : raiz.classList.contains("cargado")) entra();
  };
  const obs = new MutationObserver(revisa);
  obs.observe(loader ?? raiz, { attributes: true, attributeFilter: ["class"] });
  revisa();
}
