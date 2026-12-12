// Loader v6: la animación es 100% CSS (components/Loader.astro) y corre en la tarjeta de video,
// así que no se traba aunque el JS esté preparando la página. Aquí solo decidimos CUÁNDO sale y A DÓNDE va el logo:
// sale cuando ya pasó su coreografía (≈3 s) Y la página está lista (o antes, si la persona toca o presiona una tecla).
// Al salir, el logo grande vuela exactamente al logo de la barra (mismo tamaño y lugar) y ahí se cruza con él.
const MINIMO = 3100; // ms desde que empezó a cargar la página
const VUELO = 950; // ms (igual que logo-va en Loader.astro)

export function correrLoader(lista: Promise<unknown>, alSalir: () => void) {
  const l = document.querySelector<HTMLElement>("[data-loader]");
  const raiz = document.documentElement;
  if (!l) {
    lista.then(() => {
      raiz.classList.add("cargado");
      alSalir();
    });
    return;
  }
  const tiempo = new Promise<void>((r) => {
    setTimeout(r, Math.max(0, MINIMO - performance.now()));
    const saltar = () => r();
    addEventListener("keydown", saltar, { once: true });
    l.addEventListener("pointerdown", saltar, { once: true });
  });
  Promise.all([lista, tiempo]).then(() => {
    const caja = l.querySelector<HTMLElement>("[data-loader-logo]");
    const desde = caja?.querySelector(".logo")?.getBoundingClientRect();
    const hacia = document.querySelector(".barra__logo .logo")?.getBoundingClientRect();
    if (caja && desde && hacia && desde.width) {
      const s = hacia.width / desde.width;
      caja.style.setProperty("--s", s.toFixed(4));
      caja.style.setProperty("--dx", `${hacia.left + hacia.width / 2 - (desde.left + desde.width / 2)}px`);
      caja.style.setProperty("--dy", `${hacia.top + hacia.height / 2 - (desde.top + desde.height / 2)}px`);
    }
    l.classList.add("sale");
    alSalir();
    setTimeout(() => raiz.classList.add("cargado"), VUELO);
  });
}
