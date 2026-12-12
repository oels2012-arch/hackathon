// "Room Collection": la colección se abre al bajar. Mismos 14 giros (ícono + nombre, sin tarjeta) todo el tiempo.
// Inicio: matriz compacta centrada de miniaturas. Final: el acomodo del CSS (dos filas muy espaciadas).
// Se miden ambos rectángulos al cargar y al cambiar el viewport (nunca dentro del cuadro a cuadro).
// Scroll nativo → progreso acotado, suavizado exponencial (76 ms). Cada tarjeta: ventana de 1 s,
// stagger .04 s empezando por la última, smoothstep cúbico. Marco: traslada y escala; contenido: compensa inverso.

interface Caja { x: number; y: number; w: number; h: number }

export function montarColeccion(raiz: HTMLElement) {
  const escena = raiz.querySelector<HTMLElement>("[data-coleccion-escena]")!;
  const tarjetas = Array.from(raiz.querySelectorAll<HTMLElement>("[data-giro-t]"));
  const dentros = tarjetas.map((t) => t.querySelector<HTMLElement>("[data-giro-dentro]")!);
  const titulo = raiz.querySelector<HTMLElement>("[data-coleccion-titulo]");
  const n = tarjetas.length;
  const VENTANA = 1;
  const STAGGER = 0.04;
  const TOTAL = VENTANA + STAGGER * (n - 1);

  let finales: Caja[] = [];
  let iniciales: Caja[] = [];
  let inicioPista = 0;
  let largoPista = 1;
  let p = 0;
  let pMeta = 0;
  let tAnt = 0;
  let raf = 0;
  let visible = false;

  const medir = () => {
    tarjetas.forEach((t, i) => {
      t.style.transform = "";
      dentros[i]!.style.transform = "";
    });
    const re = escena.getBoundingClientRect();
    finales = tarjetas.map((t) => {
      const r = t.getBoundingClientRect();
      return { x: r.left - re.left, y: r.top - re.top, w: r.width, h: r.height };
    });
    // matriz compacta 7×2, centrada en el escenario
    const lado = Math.min(re.width * 0.085, 64);
    const sep = lado * 0.14;
    const col = 7;
    const anchoM = col * lado + (col - 1) * sep;
    const altoM = 2 * lado + sep;
    const x0 = (re.width - anchoM) / 2;
    const y0 = (re.height - altoM) / 2;
    iniciales = tarjetas.map((_, i) => ({ x: x0 + (i % col) * (lado + sep), y: y0 + Math.floor(i / col) * (lado + sep), w: lado, h: lado }));
    const rr = raiz.getBoundingClientRect();
    inicioPista = rr.top + scrollY;
    largoPista = Math.max(1, rr.height - innerHeight);
    pMeta = metaDesdeScroll();
    p = pMeta;
    pintar();
  };

  const metaDesdeScroll = () => Math.min(1, Math.max(0, (scrollY - inicioPista) / largoPista));
  const suaveCubico = (t: number) => t * t * (3 - 2 * t);

  const pintar = () => {
    const t = p * TOTAL;
    for (let i = 0; i < n; i++) {
      const retraso = (n - 1 - i) * STAGGER; // empieza por la última
      const l = Math.min(1, Math.max(0, (t - retraso) / VENTANA));
      const e = suaveCubico(l);
      const a = iniciales[i]!;
      const b = finales[i]!;
      const x = a.x + (b.x - a.x) * e;
      const y = a.y + (b.y - a.y) * e;
      const w = a.w + (b.w - a.w) * e;
      const h = a.h + (b.h - a.h) * e;
      const sx = w / b.w;
      const sy = h / b.h;
      tarjetas[i]!.style.transform = `translate(${x - b.x}px, ${y - b.y}px) scale(${sx}, ${sy})`;
      // el contenido no se estira: compensa al revés y conserva su proporción (tipo cover)
      const k = Math.max(sx, sy);
      dentros[i]!.style.transform = `scale(${k / sx}, ${k / sy})`;
    }
    if (titulo) {
      const o = Math.min(1, Math.max(0, (p - 0.45) / 0.35));
      titulo.style.opacity = String(o);
      titulo.style.transform = `translateY(${(1 - o) * 24}px)`;
    }
  };

  const paso = (tt: number) => {
    const dt = tAnt ? tt - tAnt : 16;
    tAnt = tt;
    pMeta = metaDesdeScroll();
    p += (pMeta - p) * (1 - Math.exp(-dt / 76));
    if (Math.abs(pMeta - p) < 0.0004) p = pMeta;
    pintar();
    if (visible) raf = requestAnimationFrame(paso);
  };

  new IntersectionObserver(([e]) => {
    visible = e!.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) {
      tAnt = 0;
      raf = requestAnimationFrame(paso);
    }
  }).observe(raiz);

  let espera = 0;
  const remedir = () => {
    clearTimeout(espera);
    espera = window.setTimeout(medir, 120);
  };
  addEventListener("resize", remedir);
  document.fonts?.ready.then(medir);
  medir();
  return { medir };
}
