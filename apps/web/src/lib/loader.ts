// Loader v5: la animación es 100% CSS (components/Loader.astro) y corre en la tarjeta de video,
// así que no se traba aunque el JS esté preparando la página. Aquí solo decidimos CUÁNDO sale:
// cuando ya pasó su animación mínima Y la página está lista (o antes, si la persona toca o presiona una tecla).
const MINIMO = 1900; // ms desde que empezó a cargar la página

export function correrLoader(lista: Promise<unknown>, alSalir: () => void) {
  const l = document.querySelector<HTMLElement>("[data-loader]");
  if (!l) {
    lista.then(alSalir);
    return;
  }
  const tiempo = new Promise<void>((r) => {
    setTimeout(r, Math.max(0, MINIMO - performance.now()));
    const saltar = () => r();
    addEventListener("keydown", saltar, { once: true });
    l.addEventListener("pointerdown", saltar, { once: true });
  });
  Promise.all([lista, tiempo]).then(() => {
    l.classList.add("sale");
    alSalir();
    setTimeout(() => document.documentElement.classList.add("cargado"), 750);
  });
}
