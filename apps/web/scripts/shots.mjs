// Screenshots de verificación (390, 768, 1440): reduced motion completa + cuadros a media animación + arrastre del carril.
// v5: loader nuevo (manos + letras), 13 tiempos del video de El Güero, chispas de las palabras grandes, carril animado,
// y un "recorrido" (una captura por cada pantalla de alto) para cazar huecos en blanco.
// Requiere `npm run preview` corriendo. Uso: node scripts/shots.mjs <url> <carpeta> [ancho]
// Si playwright no está en el proyecto: PLAYWRIGHT_PATH=/ruta/a/node_modules/playwright
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const url = process.argv[2];
const dir = process.argv[3];
const solo = process.argv[4]; // opcional: un ancho
mkdirSync(dir, { recursive: true });
const anchos = [
  { n: "390", w: 390, h: 844 },
  { n: "768", w: 768, h: 1024 },
  { n: "1440", w: 1440, h: 900 },
].filter((a) => !solo || a.n === solo);
const errores = [];
const b = await chromium.launch();
for (const a of anchos) {
  // 1) reduced motion: página completa
  const c1 = await b.newContext({ viewport: { width: a.w, height: a.h }, reducedMotion: "reduce" });
  const p1 = await c1.newPage();
  p1.on("pageerror", (e) => errores.push(`[${a.n} reduce] ${e.message}`));
  p1.on("console", (m) => ["error", "warning"].includes(m.type()) && errores.push(`[${a.n} reduce] ${m.type()}: ${m.text()}`));
  await p1.goto(url, { waitUntil: "networkidle" });
  await p1.evaluate(() => document.fonts.ready);
  // asegura imágenes lazy
  await p1.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); });
  await p1.waitForTimeout(400);
  await p1.screenshot({ path: `${dir}/${a.n}-reduce-completa.png`, fullPage: true });
  const sobra = await p1.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (sobra > 0) errores.push(`[${a.n} reduce] scroll horizontal ${sobra}px`);
  await c1.close();

  // 2) con movimiento
  const c2 = await b.newContext({ viewport: { width: a.w, height: a.h } });
  const p = await c2.newPage();
  p.on("pageerror", (e) => errores.push(`[${a.n} mov] ${e.message}`));
  p.on("console", (m) => ["error", "warning"].includes(m.type()) && errores.push(`[${a.n} mov] ${m.type()}: ${m.text()}`));
  await p.goto(url, { waitUntil: "networkidle" });
  for (const t of [300, 800, 1400, 2000, 2700]) {
    await p.waitForTimeout(t - (p.__t || 0)); p.__t = t;
    await p.screenshot({ path: `${dir}/${a.n}-mov-loader-${t}ms.png` });
  }
  await p.waitForTimeout(1300);
  await p.screenshot({ path: `${dir}/${a.n}-mov-portada.png` });
  // el puntero sobre el orbe: las partículas se apartan
  const ob = await p.locator("#orbe-portada").boundingBox();
  if (ob) {
    await p.mouse.move(ob.x + ob.width * 0.3, ob.y + ob.height * 0.35, { steps: 8 });
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${dir}/${a.n}-mov-portada-cursor.png` });
  }
  const tit = await p.evaluate(() => { const r = document.querySelector("#t-cinta-giros").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; });
  if (tit[0] < 0 || tit[1] > a.w + 2) errores.push(`[${a.n}] título de la cinta fuera de pantalla ${tit}`);
  console.log(`[${a.n}] título cinta left/right: ${tit}`);
  const sobra2 = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (sobra2 > 0) errores.push(`[${a.n} mov] scroll horizontal ${sobra2}px`);
  const ir = async (sel, f) => {
    await p.evaluate(([s, f]) => {
      const el = document.querySelector(s);
      const caja = el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el;
      const top = caja.getBoundingClientRect().top + scrollY;
      window.scrollTo(0, top + (caja.offsetHeight - (f > 0 ? innerHeight : 0)) * f);
    }, [sel, f]);
    await p.waitForTimeout(1200);
  };
  const paradas = [
    ["cinta", "[data-cinta]", 0.0],
    ...Array.from({ length: 13 }, (_, i) => [`video-${String(i).padStart(2, "0")}`, "[data-pin-video]", (i + 0.5) / 13]),
    ["video-cambio", "[data-pin-video]", 2.95 / 13],
    // palabras grandes: varios cuadros, incluidos los de cambio, para comprobar que nunca se enciman
    ...[0.08, 0.2, 0.3, 0.36, 0.42, 0.52, 0.64, 0.7, 0.76, 0.86].map((f) => [`gigantes-${Math.round(f * 100)}`, "[data-pin-gigantes]", f]),
    ["carril-a", "[data-pin-panel]", 0.05], ["carril-b", "[data-pin-panel]", 0.25], ["carril-c", "[data-pin-panel]", 0.45],
    ["carril-d", "[data-pin-panel]", 0.65], ["carril-e", "[data-pin-panel]", 0.85], ["carril-salida", "[data-pin-panel]", 0.97],
    ["coleccion-0", "[data-coleccion]", 0.0], ["coleccion-50", "[data-coleccion]", 0.45], ["coleccion-100", "[data-coleccion]", 1],
    ["plan-a", "[data-pin-plan]", 0.15], ["plan-b", "[data-pin-plan]", 0.45], ["plan-c", "[data-pin-plan]", 0.75],
    ["cierre", ".cierre__marca", 0.5], ["fin", "footer", 1],
  ];


  for (const [n, sel, f] of paradas) {
    await ir(sel, f);
    if (n === "cinta") await p.evaluate(() => { const c = document.querySelector("[data-cinta]"); scrollTo(0, c.getBoundingClientRect().top + scrollY - innerHeight * 0.5); });
    if (n === "cinta") await p.waitForTimeout(800);
    await p.screenshot({ path: `${dir}/${a.n}-mov-${n}.png` });
  }
  // 3) arrastre del carril con eventos de puntero
  const gl = p.locator("[data-carril-gl]");
  if (await gl.isVisible()) {
    await ir("[data-pin-panel]", 0.3);
    await p.waitForTimeout(1000);
    const bx = await gl.boundingBox();
    const y = bx.y + bx.height / 2;
    await p.mouse.move(bx.x + bx.width * 0.7, y);
    await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(bx.x + bx.width * 0.7 - (a.w * 0.22) * (i / 12), y); await p.waitForTimeout(16); }
    await p.screenshot({ path: `${dir}/${a.n}-mov-carril-arrastrando.png` });
    await p.mouse.up();
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${dir}/${a.n}-mov-carril-asentado.png` });
    const vivo = await p.locator("[data-carril-vivo]").textContent();
    console.log(`[${a.n}] carril tras arrastre: ${vivo}`);
    // clic → diálogo
    await p.mouse.click(bx.x + bx.width / 2, y);
    await p.waitForTimeout(500);
    await p.waitForTimeout(700);
    const abierto = await p.evaluate(() => document.querySelector("[data-amplia]").open);
    await p.screenshot({ path: `${dir}/${a.n}-mov-carril-ampliado.png` });
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    const cerrado = await p.evaluate(() => !document.querySelector("[data-amplia]").open);
    console.log(`[${a.n}] diálogo abre=${abierto} cierra con Escape=${cerrado}`);
    // teclado
    await gl.focus();
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(900);
    console.log(`[${a.n}] tras flecha: ${await p.locator("[data-carril-vivo]").textContent()}`);
  } else errores.push(`[${a.n}] carril WebGL no visible`);
  // 4) recorrido: una captura por cada alto de pantalla, con rueda real (scroll suave), para cazar huecos vacíos
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(800);
  const total = await p.evaluate(() => document.documentElement.scrollHeight);
  let k = 0;
  for (let y = 0; y < total - a.h; y += a.h) {
    await p.mouse.move(a.w / 2, a.h / 2);
    for (let j = 0; j < 6; j++) { await p.mouse.wheel(0, a.h / 6); await p.waitForTimeout(40); }
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/${a.n}-recorrido-${String(k++).padStart(2, "0")}.png` });
  }
  await c2.close();
}
await b.close();
console.log(errores.length ? "Errores:\n" + [...new Set(errores)].join("\n") : "Sin errores de consola ni scroll horizontal.");
