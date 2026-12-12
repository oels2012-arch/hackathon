// Líneas de velocidad v6 (Eddy: reemplaza la lluvia de puntitos). Rayas rectas, finas, de los colores del logo,
// que se DIBUJAN cuando la persona baja (o sube) y se recogen cuando se detiene: aluden a la velocidad.
// - Largo y opacidad = velocidad del scroll (suavizada). En reposo se esconden y el bucle no toca nada.
// - Cada raya tiene su profundidad: las cercanas son más largas, más gruesas y corren más; se envuelven de arriba a abajo.
// - Rendimiento: NO es un lienzo. Son ~20 rayitas (elementos) que solo se mueven y estiran con transform/opacity
//   (trabajo de la tarjeta de video, sin volver a pintar la pantalla). Medido: un lienzo de pantalla completa
//   redibujado en cada cuadro trababa el carril WebGL. Corre en el bucle único (gsap.ticker). Solo existe con html.mov.
import gsap from "gsap";

interface Raya { el: HTMLElement; x: number; y: number; k: number; largo: number; d: number; vis: boolean }

export function montarVelocidad(caja: HTMLElement) {
  const colores = ["verde", "azul", "uva", "rosa", "miel"];
  const n = innerWidth < 700 ? 12 : 22;
  const rayas: Raya[] = Array.from({ length: n }, (_, i) => {
    const k = 0.25 + Math.random() * 0.75; // profundidad
    const el = document.createElement("i");
    el.className = "velocidad__raya";
    el.style.setProperty("--c", `var(--${colores[i % colores.length]})`);
    el.style.setProperty("--g", `${(1.2 + k * 1.6).toFixed(2)}px`);
    caja.append(el);
    // columnas repartidas (sin amontonarse) con un poco de azar
    return { el, x: (i + 0.15 + Math.random() * 0.7) / n, y: Math.random(), k, largo: 50 + k * 140, d: Math.random() * 0.35, vis: false };
  });
  let W = innerWidth, H = innerHeight;
  addEventListener("resize", () => ((W = innerWidth), (H = innerHeight)), { passive: true });

  let yAnt = scrollY;
  let vel = 0; // px por cuadro, suavizada
  let energia = 0; // 0 → nada; 1 → rayas completas
  let dormida = true;
  const paso = (_: number, dtMs: number) => {
    const sy = scrollY;
    const dt = Math.min(3, (dtMs || 16) / 16.7);
    const v = (sy - yAnt) / dt;
    yAnt = sy;
    vel += (v - vel) * 0.25;
    const meta = Math.min(1, Math.abs(vel) / 38);
    // se dibujan rápido y se recogen más lento
    energia += (meta - energia) * (meta > energia ? 0.22 : 0.07) * dt;
    if (energia < 0.015) {
      if (!dormida) {
        caja.style.opacity = "0";
        dormida = true;
      }
      return;
    }
    if (dormida) {
      caja.style.opacity = "1";
      dormida = false;
    }
    const abajo = vel >= 0;
    const alto = H + 300;
    for (const r of rayas) {
      // cada raya "se construye": su largo crece con la energía, con su propio retraso
      const e = Math.max(0, Math.min(1, (energia - r.d) / (1 - r.d)));
      if (e <= 0.01) {
        if (r.vis) {
          r.el.style.opacity = "0";
          r.vis = false;
        }
        continue;
      }
      r.vis = true;
      const largo = r.largo * e * (0.6 + 0.4 * Math.min(1, Math.abs(vel) / 60));
      // viajan al revés del scroll (como el paisaje desde un tren), más rápido las cercanas
      let y = (r.y * alto - sy * r.k * 0.9) % alto;
      if (y < 0) y += alto;
      y -= 150;
      // la cola queda del lado de donde viene el movimiento (el elemento mide 100px de alto)
      const top = abajo ? y : y - largo;
      r.el.style.transform = `translate3d(${(r.x * W).toFixed(1)}px, ${top.toFixed(1)}px, 0) scaleY(${(largo / 100).toFixed(3)})`;
      r.el.style.opacity = (0.2 + 0.4 * r.k * e).toFixed(3);
    }
  };
  gsap.ticker.add(paso);
  document.addEventListener("visibilitychange", () => (document.hidden ? gsap.ticker.remove(paso) : gsap.ticker.add(paso)));
}
