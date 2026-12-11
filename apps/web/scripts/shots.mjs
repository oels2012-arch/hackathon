// Screenshots de verificación (390 y 1440). Requiere `npm run preview` corriendo.
// Uso: SHOTS_DIR=/ruta node scripts/shots.mjs [url]
// Si playwright no está en el proyecto: PLAYWRIGHT_PATH=/ruta/a/node_modules/playwright
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const url = process.argv[2] || "http://localhost:4321/";
const dir = process.env.SHOTS_DIR || "./shots";
mkdirSync(dir, { recursive: true });

const anchos = [
  { nombre: "390", width: 390, height: 844 },
  { nombre: "1440", width: 1440, height: 900 },
];
const momentos = ["portada", "problema", "facil", "reservan", "reagenda", "panel", "giros", "plan", "preguntas", "cierre"];

const browser = await chromium.launch();
const errores = [];
for (const a of anchos) {
  // 1) Reduced motion: toda la historia visible, sin movimiento.
  const ctx = await browser.newContext({ viewport: { width: a.width, height: a.height }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errores.push(`[${a.nombre} reduce] ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errores.push(`[${a.nombre} reduce] ${m.text()}`));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${dir}/${a.nombre}-completa.png`, fullPage: true });
  for (const m of momentos) {
    const el = page.locator(`section.${m}`).first();
    await el.screenshot({ path: `${dir}/${a.nombre}-${m}.png` });
  }
  const sobrepasa = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (sobrepasa > 0) errores.push(`[${a.nombre}] scroll horizontal de ${sobrepasa}px`);
  await ctx.close();

  // 2) Con movimiento: loader, y momentos clave a media animación.
  const ctx2 = await browser.newContext({ viewport: { width: a.width, height: a.height } });
  const p2 = await ctx2.newPage();
  p2.on("pageerror", (e) => errores.push(`[${a.nombre} mov] ${e.message}`));
  await p2.goto(url, { waitUntil: "networkidle" });
  await p2.waitForTimeout(900);
  await p2.screenshot({ path: `${dir}/${a.nombre}-mov-0-loader.png` });
  await p2.waitForTimeout(2200);
  await p2.screenshot({ path: `${dir}/${a.nombre}-mov-1-portada.png` });
  const paradas = [
    ["2-problema", ".problema", 0.15],
    ["3-facil-a", ".facil", 0.02],
    ["4-facil-b", ".facil", 0.38],
    ["5-facil-c", ".facil", 0.72],
    ["6-reservan", ".reservan", 0.1],
    ["7-reagenda-a", ".reagenda", 0.12],
    ["8-reagenda-b", ".reagenda", 0.6],
    ["9-panel", ".panel", 0.12],
    ["10-giros", ".giros", 0.2],
    ["11-cierre", ".cierre", 0.25],
  ];
  for (const [n, sel, frac] of paradas) {
    await p2.evaluate(
      ([s, f]) => {
        const el = document.querySelector(s);
        // la sección fija vive dentro de un pin-spacer: usamos su contenedor para medir
        const caja = el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el;
        const top = caja.getBoundingClientRect().top + scrollY;
        window.scrollTo(0, top + caja.offsetHeight * f);
      },
      [sel, frac],
    );
    await p2.waitForTimeout(1300);
    await p2.screenshot({ path: `${dir}/${a.nombre}-mov-${n}.png` });
  }
  await ctx2.close();
}
await browser.close();
console.log(errores.length ? "Errores:\n" + errores.join("\n") : "Sin errores de consola ni scroll horizontal.");
