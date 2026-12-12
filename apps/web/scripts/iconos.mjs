// Saca los trazos de los íconos Lucide (MIT) que usa la web y los deja en src/iconos.ts.
// Uso: node scripts/iconos.mjs   (requiere lucide-static instalado)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const base = join(dirname(require.resolve("lucide-static/package.json")), "icons");

const nombres = [
  "calendar", "calendar-check", "calendar-x", "clock", "timer", "scissors", "bell", "mic", "user",
  "star", "message-circle", "map-pin", "chart-column", "list", "notebook-pen", "check", "x", "camera",
  "stethoscope", "flower-2", "sparkles", "smile", "hand", "pen-tool", "paw-print", "apple", "brain",
  "activity", "wrench", "leaf", "dumbbell", "music", "car", "hand-heart", "scale", "book-open",
  "hospital", "glasses", "person-standing", "dog", "image", "chevron-down", "arrow-right", "play", "pause", "clipboard-list", "store", "upload", "chevron-left", "chevron-right", "maximize-2", "zoom-in", "calendar-plus", "users", "ear", "heart", "plus",
  "calendar-sync", "calendar-clock", "credit-card", "banknote", "message-circle-more", "user-check", "bell-ring", "list-checks", "audio-lines", "receipt", "sparkle", "phone",
];

const salida = {};
for (const n of nombres) {
  const svg = readFileSync(join(base, `${n}.svg`), "utf8");
  const cuerpo = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/\s+/g, " ").trim();
  salida[n] = cuerpo;
}
writeFileSync(
  new URL("../src/iconos.ts", import.meta.url),
  `// Generado por scripts/iconos.mjs desde lucide-static (licencia ISC/MIT). No editar a mano.\nexport const iconos: Record<string, string> = ${JSON.stringify(salida, null, 2)};\n`,
);
console.log(`ok: ${nombres.length} íconos`);
