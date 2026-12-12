// Carril curvo arrastrable ("Kinetic Portfolio"). Aquí vive lo que no es dibujo: el estado del movimiento (scroll,
// arrastre, rueda, flechas), la leyenda y el halo, el diálogo ampliado y los respaldos.
// v8 (Eddy: "los videos no se ven de buena calidad, anímalos con Three.js"): el dibujo se mudó a carril-gl.ts (Three.js,
// carga perezosa: import dinámico cuando la sección se acerca). Cada pantalla es una escena viva con geometría real
// (videos-escenas.ts) pintada en su render-target con MSAA y mapeada sobre el plano curvo.
// Respaldos: sin movimiento (reduced motion) → carril nativo con el cuadro quieto final de cada pantalla (hecho con Three);
// sin WebGL → los dibujos 2D de pantallas.ts. Sin JS → la lista de pantallas en texto.
import gsap from "gsap";
import type { CarrilGL } from "./carril-gl";
import type { Pantalla as Datos } from "./videos-escenas";
import { DURACION } from "./videos-tiempo";

interface Pantalla extends Datos { alt: string }
export interface Carril {
  /** el scroll lleva el carril de forma continua (posición en "pantallas", con decimales) */
  seguir(pos: number): void;
  total: number;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const QUIETO_2D = 0.8;

/** dibujos 2D (solo sin WebGL) */
const dibujos2D = async (datos: Pantalla[]) => (await import("./pantallas")).crearDibujos(datos);

export function montarCarril(raiz: HTMLElement, usarGL: boolean): Carril | null {
  const seccion = raiz.closest("section")!;
  const datos = JSON.parse(seccion.querySelector("[data-carril-datos]")?.textContent || "[]") as Pantalla[];
  const dialogo = seccion.querySelector<HTMLDialogElement>("[data-amplia]")!;
  let lienzoGrande = dialogo.querySelector<HTMLCanvasElement>("[data-amplia-img]")!;
  const vivo = raiz.querySelector<HTMLElement>("[data-carril-vivo]")!;
  const halo = raiz.querySelector<HTMLElement>("[data-carril-halo]");
  // leyenda de la acción que está al centro (una por pantalla) + color del halo
  const acciones = Array.from(seccion.querySelectorAll<HTMLElement>("[data-accion]"));
  let accionActual = -1;
  const marcarAccion = (k: number) => {
    if (k === accionActual) return;
    accionActual = k;
    acciones.forEach((a, i) => (a.dataset.pos = i < k ? "antes" : i > k ? "despues" : "actual"));
    if (halo) halo.style.color = `var(--${datos[k]!.color})`;
  };

  let gl: CarrilGL | null = null;

  // Diálogo ampliado: con el carril Three listo, la pantalla corre en vivo (renderer propio a tamaño real) y el carril
  // de atrás se pausa; si no, cuadro quieto (Three) o dibujo 2D (sin WebGL).
  let proyector: { lienzo: HTMLCanvasElement; medir(w: number): void; pintar(k: number, t: number): void } | null = null;
  let kDialogo = 0;
  let tDialogo = 0;
  const animaDialogo = (_: number, dt: number) => {
    tDialogo = (tDialogo + dt / 1000 / DURACION) % 1;
    proyector?.pintar(kDialogo, tDialogo);
  };
  const cuadroQuieto = async (k: number, w: number, h: number): Promise<HTMLCanvasElement> => {
    const m = await import("./carril-gl").catch(() => null);
    const fotos = m ? await m.cuadrosQuietos([datos[k]!], w, h).catch(() => null) : null;
    if (fotos?.[0]) return fotos[0];
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    (await dibujos2D([datos[k]!]))[0]!(c.getContext("2d")!, QUIETO_2D);
    return c;
  };
  const ampliar = async (i: number) => {
    kDialogo = mod(i, datos.length);
    const anchoD = Math.min(innerWidth * 0.96, 1440);
    lienzoGrande.setAttribute("aria-label", datos[kDialogo]!.alt);
    if (!dialogo.open) dialogo.showModal();
    if (gl) {
      if (!proyector) {
        proyector = (await import("./carril-gl")).crearProyector(gl.videos);
        const c = proyector.lienzo;
        c.className = lienzoGrande.className;
        c.setAttribute("role", "img");
        c.setAttribute("aria-label", datos[kDialogo]!.alt);
        c.dataset.ampliaImg = "";
        lienzoGrande.replaceWith(c);
        lienzoGrande = c;
      }
      proyector.medir(anchoD);
      tDialogo = gl.fase(kDialogo);
      proyector.pintar(kDialogo, tDialogo);
      gl.pausar(true);
      gsap.ticker.remove(animaDialogo);
      gsap.ticker.add(animaDialogo);
    } else {
      const d = Math.min(2, devicePixelRatio || 1);
      const w = Math.round(anchoD * d);
      const h = Math.round((w * 9) / 16);
      const foto = await cuadroQuieto(kDialogo, w, h);
      lienzoGrande.width = w;
      lienzoGrande.height = h;
      lienzoGrande.getContext("2d")?.drawImage(foto, 0, 0);
    }
  };
  dialogo.addEventListener("close", () => {
    gsap.ticker.remove(animaDialogo);
    gl?.pausar(false);
  });
  dialogo.querySelector("[data-amplia-cerrar]")!.addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("click", (e) => {
    if (e.target === dialogo) dialogo.close(); // clic en el fondo
  });
  raiz.querySelectorAll<HTMLButtonElement>("[data-carril-abrir]").forEach((a) =>
    a.addEventListener("click", () => void ampliar(Number(a.dataset.carrilAbrir))),
  );

  // Carril nativo (reduced motion / sin WebGL): cuadros quietos (el final de cada video), solo cuando se acercan
  const pintarNativo = async () => {
    const huecos = datos.map((_, i) => raiz.querySelector<HTMLElement>(`[data-carril-img="${i}"]`));
    if (huecos.every((h) => !h || h.firstChild)) return;
    const m = await import("./carril-gl").catch(() => null);
    let fotos = m ? await m.cuadrosQuietos(datos, 1920, 1080).catch(() => null) : null;
    if (!fotos) {
      const dib = await dibujos2D(datos);
      fotos = dib.map((f) => {
        const c = document.createElement("canvas");
        c.width = 1280;
        c.height = 720;
        f(c.getContext("2d")!, QUIETO_2D);
        return c;
      });
    }
    huecos.forEach((h, i) => {
      if (h && !h.firstChild && fotos[i]) h.append(fotos[i]);
    });
  };
  if (!usarGL || !datos.length) {
    const io = new IntersectionObserver(([e]) => {
      if (e!.isIntersecting) {
        io.disconnect();
        void pintarNativo();
      }
    }, { rootMargin: "100% 0px" });
    io.observe(raiz);
    return null;
  }

  // Estado del movimiento (existe desde ya: el scroll lo puede mover antes de que el WebGL esté listo)
  let objetivo = 0;
  let posScroll = 0;
  let desfase = 0;
  let arrastrando = false;
  let armado = false;
  const fijarDesfase = () => (desfase = objetivo - posScroll);
  const caja = raiz.querySelector<HTMLElement>("[data-carril-gl]")!;
  caja.hidden = false;
  raiz.classList.add("carril--gl");
  marcarAccion(0);

  const respaldo = () => {
    caja.hidden = true;
    raiz.classList.remove("carril--gl");
    void pintarNativo();
  };
  // Three.js se carga aquí (import dinámico), cuando la sección está a una pantalla de distancia
  const armar = () => {
    if (armado) return;
    armado = true;
    import("./carril-gl")
      .then((m) => m.armarCarrilGL({ caja, datos, objetivo: () => objetivo, alCentro: marcarAccion }))
      .then((r) => {
        if (!r) return respaldo();
        gl = r;
      })
      .catch(respaldo);
  };
  const ioArmar = new IntersectionObserver(([e]) => {
    if (e!.isIntersecting) {
      ioArmar.disconnect();
      armar();
    }
  }, { rootMargin: "120% 0px" });
  ioArmar.observe(caja);

  const actual = () => mod(Math.round(objetivo), datos.length);
  const anunciar = () => {
    vivo.textContent = `${datos[actual()]!.alt}. ${actual() + 1} de ${datos.length}.`;
  };
  const asentar = (impulso = 0) => {
    objetivo = Math.round(objetivo + impulso);
    fijarDesfase();
    anunciar();
  };

  // Arrastre (puntero)
  let x0 = 0;
  let obj0 = 0;
  let movido = 0;
  let ultX = 0;
  let ultT = 0;
  let velPuntero = 0;
  caja.addEventListener("pointerdown", (e) => {
    armar();
    arrastrando = true;
    x0 = ultX = e.clientX;
    ultT = performance.now();
    obj0 = objetivo;
    movido = 0;
    velPuntero = 0;
    caja.setPointerCapture(e.pointerId);
  });
  caja.addEventListener("pointermove", (e) => {
    if (!arrastrando) return;
    const dx = e.clientX - x0;
    movido = Math.max(movido, Math.abs(dx));
    objetivo = obj0 - (dx / innerWidth) * 4.2;
    const ahora = performance.now();
    velPuntero = (e.clientX - ultX) / Math.max(1, ahora - ultT);
    ultX = e.clientX;
    ultT = ahora;
  });
  const soltar = (e: PointerEvent) => {
    if (!arrastrando) return;
    arrastrando = false;
    if (movido < 6) {
      // clic: amplía la pantalla que quedó bajo el puntero
      void ampliar(gl ? gl.clicEnPantalla(e.clientX) : Math.round(objetivo));
      return;
    }
    // asienta con un poco de inercia
    asentar(-(velPuntero * 160) / innerWidth * 4.2);
  };
  caja.addEventListener("pointerup", soltar);
  caja.addEventListener("pointercancel", () => {
    arrastrando = false;
    asentar();
  });

  // Rueda: solo el gesto horizontal (o con Shift) para no secuestrar el scroll de la página
  let reposo = 0;
  caja.addEventListener(
    "wheel",
    (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!d) return;
      e.preventDefault();
      objetivo += d * 0.0045;
      clearTimeout(reposo);
      reposo = window.setTimeout(() => asentar(), 140);
    },
    { passive: false },
  );

  // Teclado
  caja.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") objetivo = Math.round(objetivo) + 1;
    else if (e.key === "ArrowLeft") objetivo = Math.round(objetivo) - 1;
    else if (e.key === "Enter" || e.key === " ") void ampliar(actual());
    else return;
    e.preventDefault();
    fijarDesfase();
    anunciar();
  });
  caja.addEventListener("focus", armar);

  return {
    total: datos.length,
    seguir(pos: number) {
      // solo si el scroll de verdad se movió (un foco o un refresh no deben borrar lo que la persona eligió)
      if (Math.abs(pos - posScroll) < 0.0005) return;
      posScroll = pos;
      if (arrastrando) return;
      objetivo = pos + desfase;
    },
  };
}
