/**
 * Voz gratis · paso 1: dejar la frase "plana" para compararla con el catálogo.
 * minúsculas, sin acentos, números dichos con palabras → cifras ("ciento cincuenta" → 150),
 * horas habladas → "h:mm" ("cinco y media" → "5:30", "cuarto para las seis" → "5:45").
 * Todo es puro: sin red, sin IA.
 */

export function sinAcentos(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const UNIDAD: Record<string, number> = {
  cero: 0, uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
};
const DECENA: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const CENTENA: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};
const ARTICULOS = new Set(['un', 'una', 'uno']);

function esNumero(w: string): boolean {
  return w in UNIDAD || w in DECENA || w in CENTENA || w === 'mil';
}

/** Junta palabras-número seguidas y las cambia por la cifra. "un"/"una" solas se quedan (son artículos). */
export function numerosEnCifras(texto: string): string {
  const t = texto.split(' ');
  const out: string[] = [];
  let i = 0;
  while (i < t.length) {
    if (!esNumero(t[i]!)) { out.push(t[i]!); i++; continue; }
    let total = 0;
    let actual = 0;
    let j = i;
    let ultimo = '';
    const usados: string[] = [];
    while (j < t.length) {
      const w = t[j]!;
      if (w === 'y' && ultimo in DECENA && t[j + 1] && (UNIDAD[t[j + 1]!] ?? 99) < 10 && (UNIDAD[t[j + 1]!] ?? 0) > 0) { j++; continue; }
      if (!esNumero(w)) break;
      if (w === 'mil') { total += (actual || 1) * 1000; actual = 0; }
      else if (w in CENTENA) actual += CENTENA[w]!;
      else if (w in DECENA) actual += DECENA[w]!;
      else actual += UNIDAD[w]!;
      usados.push(w);
      ultimo = w;
      j++;
    }
    if (usados.length === 1 && ARTICULOS.has(usados[0]!)) { out.push(usados[0]!); i = j; continue; }
    out.push(String(total + actual));
    i = j;
  }
  return out.join(' ');
}

/** Horas habladas → "h:mm". Se corre después de numerosEnCifras. */
export function horasHabladas(t: string): string {
  return t
    .replace(/\b(?:medio dia|mediodia)\b/g, '12:00')
    .replace(/\buna y media\b/g, '1:30')
    .replace(/\buna y cuarto\b/g, '1:15')
    .replace(/\bla una\b/g, 'la 1')
    .replace(/\bcuarto para (?:las |la )?(\d{1,2})\b/g, (_, h) => `${((Number(h) + 11) % 12) || 12}:45`)
    .replace(/\b(\d{1,2}) menos cuarto\b/g, (_, h) => `${((Number(h) + 11) % 12) || 12}:45`)
    .replace(/\b(\d{1,2}) y media\b/g, '$1:30')
    .replace(/\b(\d{1,2}) y cuarto\b/g, '$1:15')
    .replace(/\b(las?|a las|a la) (\d{1,2}) y (\d{1,2})\b(?! pesos)/g, (_, a, h, m) => (Number(m) < 60 ? `${a} ${h}:${String(m).padStart(2, '0')}` : `${a} ${h} y ${m}`))
    .replace(/\b(\d{1,2})\.(\d{2})\b/g, '$1:$2')
    .replace(/\b(\d{1,2}) ?(?:p\.? ?m\.?|pm)\b/g, '$1 pm')
    .replace(/\b(\d{1,2}) ?(?:a\.? ?m\.?|am)\b/g, '$1 am');
}

/** Minúsculas, sin acentos, sin signos; deja "$", ":" y "@". Las comas y puntos marcan dónde se parte la frase (" , "). */
export function normalizar(texto: string): string {
  let t = sinAcentos(texto.toLowerCase());
  t = t.replace(/\+/g, ' y ');
  t = t.replace(/(\d),(\d{3})\b/g, '$1$2'); // 1,500 → 1500
  t = t.replace(/(\d)\.(\d{2})\b/g, '$1:$2'); // 4.30 → 4:30
  t = t.replace(/[¿?¡!"“”«»()]/g, ' ');
  t = t.replace(/[,;.](?!\d)/g, ' , ');
  t = t.replace(/[^a-z0-9$:@ ,%]/g, ' ');
  t = t.replace(/\$\s+(\d)/g, '$$$1');
  t = t.replace(/\s+/g, ' ').trim();
  t = numerosEnCifras(t);
  t = horasHabladas(t);
  return t.replace(/^(?:, )+|(?: ,)+$/g, '').replace(/\s+/g, ' ').trim();
}

/** Distancia de edición (para nombres mal oídos: "Toño" ~ "Tono", "Memo" ~ "Nemo"). */
export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n]!;
}
