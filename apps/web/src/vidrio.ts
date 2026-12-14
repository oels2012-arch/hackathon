// Íconos de vidrio del manual de marca (design-system/brand-id.html): atrás una pieza de color (a), adelante una de
// vidrio (f) y un solo dibujo blanco y sencillo (g). Lienzo de 120. La llave es el mismo nombre que usaba el ícono de línea.
const rr = (x: number, y: number, w: number, h: number, r: number, g = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${g ? ` transform="rotate(${g} ${x + w / 2} ${y + h / 2})"` : ""}/>`;
const ci = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const st = (cx: number, cy: number, r: number, k = 0.16) => {
  const q = r * k;
  return `<path d="M${cx} ${cy - r}Q${cx + q} ${cy - q} ${cx + r} ${cy}Q${cx + q} ${cy + q} ${cx} ${cy + r}Q${cx - q} ${cy + q} ${cx - r} ${cy}Q${cx - q} ${cy - q} ${cx} ${cy - r}Z"/>`;
};
const s5 = (cx: number, cy: number, R: number, r: number) => {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R;
    d += `${i ? "L" : "M"}${(cx + Math.cos(a) * q).toFixed(1)} ${(cy + Math.sin(a) * q).toFixed(1)}`;
  }
  return `<path d="${d}Z" stroke-linejoin="round"/>`;
};
const ln = (d: string) => `<path class="vidrio__ln" d="${d}"/>`;
const lc = (d: string) => `<path class="vidrio__lc" d="${d}"/>`;
const aro = (x: number, y: number, r: number) => `<circle class="vidrio__ln" cx="${x}" cy="${y}" r="${r}"/>`;
const puntos = (xs: number[], y: number) => xs.map((x) => ci(x, y, 4)).join("");
const CUERPO = "M24 102c0-20 16-34 36-34s36 14 36 34a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6z";
const OJOS = `<ellipse cx="51" cy="47" rx="3.8" ry="5.4" transform="rotate(-12 51 47)"/><ellipse cx="68" cy="44" rx="4.8" ry="6.4" transform="rotate(-8 68 44)"/>`;
const AGENDA = { a: rr(42, 16, 58, 58, 16, 12), f: rr(20, 36, 70, 68, 19) };

export interface Vidrio { a: string; f: string; g: string }
export const vidrios: Record<string, Vidrio> = {
  calendar: { ...AGENDA, g: ln("M41 44v9M69 44v9M33 66h44") },
  "calendar-check": { ...AGENDA, g: ln("M41 44v9M69 44v9M42 76l9 9 17-18") },
  "calendar-sync": { ...AGENDA, g: ln("M41 68a15 15 0 0 1 26-5M69 76a15 15 0 0 1-26 5M67 54v9h-9M43 90v-9h9") },
  clock: { a: rr(40, 14, 60, 60, 18, -14), f: rr(24, 34, 70, 70, 24), g: ln("M59 55v16l11 7") },
  mic: { a: rr(52, 10, 36, 60, 18, 14) + lc("M24 64a30 30 0 0 0 60 0M54 94v14"), f: rr(36, 20, 36, 62, 18), g: ln("M54 38v12") },
  "user-check": { a: `<path d="${CUERPO}"/>`, f: ci(60, 46, 27), g: OJOS },
  users: { a: `<path d="${CUERPO}" transform="translate(-8 0)"/>` + ci(90, 44, 17), f: ci(52, 46, 27), g: `<g transform="translate(-8 0)">${OJOS}</g>` },
  "bell-ring": { a: ci(86, 30, 16) + `<path d="M48 96a12 12 0 0 0 24 0z"/>`, f: `<path d="M60 20c-17 0-28 13-28 30v13c0 5-3 9-7 13-3 3-1 9 4 9h62c5 0 7-6 4-9-4-4-7-8-7-13V50c0-17-11-30-28-30z"/>`, g: ln("M46 46c2-7 7-11 14-11") },
  "credit-card": { a: rr(40, 20, 64, 44, 11, -10), f: rr(16, 46, 74, 52, 13), g: ln("M30 82h18") },
  "chart-column": { a: rr(70, 16, 28, 80, 11), f: rr(18, 44, 64, 58, 17), g: ln("M36 88v-8M50 88v-18M64 88v-28") },
  "message-circle-more": { a: rr(46, 14, 58, 44, 18), f: `<path d="M38 42h26a20 20 0 0 1 20 20v8a20 20 0 0 1-20 20H48l-17 13 2-15a20 20 0 0 1-15-19v-7a20 20 0 0 1 20-20z"/>`, g: puntos([38, 51, 64], 66) },
  check: { a: ci(76, 44, 28), f: ci(50, 68, 33), g: ln("M35 68l11 11 20-22") },
  "map-pin": { a: `<path d="M32 80h56a5 5 0 0 1 5 3l9 20a5 5 0 0 1-5 7H23a5 5 0 0 1-5-7l9-20a5 5 0 0 1 5-3z"/>`, f: `<path d="M60 12c-17 0-30 13-30 29 0 21 22 42 27 47a4 4 0 0 0 6 0c5-5 27-26 27-47 0-16-13-29-30-29z"/>`, g: ci(60, 41, 8) },
  sparkles: { a: st(78, 40, 36), f: rr(18, 42, 66, 64, 21), g: st(51, 74, 15) },
  star: { a: ci(80, 40, 27), f: rr(18, 42, 66, 64, 21), g: s5(51, 75, 17, 7.5) },
  scissors: { a: ci(80, 40, 27), f: rr(18, 40, 66, 66, 21), g: ln("M41 56l22 24M61 56l-22 24") + aro(36, 87, 6) + aro(66, 87, 6) },
  phone: { a: rr(50, 12, 50, 64, 16, 12), f: rr(26, 28, 50, 82, 16), g: ln("M44 96h14") },
  heart: { a: ci(82, 38, 25), f: `<path d="M58 106C20 80 14 54 30 40c12-10 25-4 28 6 4-10 17-16 29-6 16 14 10 40-29 66z"/>`, g: ln("M35 54c2-6 6-9 11-9") },
};
let cuenta = 0;
/** id único por ícono pintado (recorte y difuminado propios) */
export const siguienteId = () => ++cuenta;
