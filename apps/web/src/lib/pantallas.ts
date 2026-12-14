// v8: ahora es SOLO el respaldo sin WebGL (los videos de verdad son escenas Three.js: videos-escenas.ts).
// Pantallas de EJEMPLO para el carril curvo, dibujadas en código (canvas 2D). No son capturas reales (el panel va a cambiar).
// v5 (Eddy): cada pantalla es un mini "video" en bucle: arriba la pregunta dicha en voz alta (se escribe sola)
// y abajo el panel se arma como respuesta. Gráficos simples, casi sin texto, que se leen de un vistazo.
//   hoy (azul): la agenda se arma · fue (verde): total de la semana + barras por día · mueve (uva): Carlos brinca al jueves ·
//   precios (rosa): la lista se llena · recuerda (miel): los avisos aparecen en el teléfono.
// v7 (Eddy: "súbele la calidad visual"): fondo con degradado del color (más rico), sombras suaves y letra más grande
// (nada chico en 390: los días de "Mueve a Carlos", las horas, los avisos del teléfono).
// dibujar(ctx, t): t ∈ [0,1) es el momento del bucle. Cuadro quieto = QUIETO. Colores y letra salen de los tokens CSS.

export const ANCHO = 1600;
export const ALTO = 900;
export const QUIETO = 0.8;
export const DURACION = 4.6; // segundos por vuelta del bucle

type Color = "verde" | "azul" | "uva" | "rosa" | "miel";
type Tok = Record<"tinta" | "suave" | "sup" | Color | `${Color}Texto`, string>;
type C = CanvasRenderingContext2D;
export interface Pantalla { id: string; pregunta: string; color: Color }
export type Dibujo = (ctx: C, t: number) => void;

function tokens(): Tok {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  return {
    tinta: v("--tinta", "#092727"),
    suave: "rgba(9,39,39,0.55)",
    sup: v("--blanco", "#fcfefd"),
    verde: v("--verde", "#01a66e"),
    azul: v("--azul", "#0e82b5"),
    uva: v("--uva", "#6558b2"),
    rosa: v("--rosa", "#d45b90"),
    miel: v("--miel", "#ab731d"),
    verdeTexto: v("--verde-texto", "#00774c"),
    azulTexto: v("--azul-texto", "#0a6b96"),
    uvaTexto: v("--uva", "#6558b2"),
    rosaTexto: v("--rosa-texto", "#b03f73"),
    mielTexto: v("--miel-texto", "#8c5c14"),
  };
}

const LETRA = "'Figtree Variable', 'Figtree', sans-serif";
const lim = (x: number) => Math.min(1, Math.max(0, x));
const tramo = (t: number, a: number, b: number) => lim((t - a) / (b - a));
const sale = (x: number) => 1 - Math.pow(1 - x, 3); // ease-out
const rebota = (x: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return x <= 0 ? 0 : 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function alfa(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function texto(ctx: C, s: string, x: number, y: number, tam: number, peso: number, color: string, alinea: CanvasTextAlign = "left") {
  ctx.font = `${peso} ${tam}px ${LETRA}`;
  ctx.fillStyle = color;
  ctx.textAlign = alinea;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}
function circulo(ctx: C, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  ctx.fill();
}
function trazo(ctx: C, color: string, g: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = g;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}
function palomita(ctx: C, x: number, y: number, s: number, color: string, p = 1) {
  if (p <= 0) return;
  trazo(ctx, color, s * 0.2);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y);
  const a = lim(p * 2);
  ctx.lineTo(x - s * 0.5 + s * 0.38 * a, y + s * 0.38 * a);
  if (p > 0.5) {
    const b = lim(p * 2 - 1);
    ctx.lineTo(x - s * 0.12 + s * 0.67 * b, y + s * 0.38 - s * 0.78 * b);
  }
  ctx.stroke();
}

/** Fondo: blanco + degradado diagonal del color (más intenso abajo a la derecha) + dos círculos grandes (gráfico,
 *  nunca detrás del texto). También es el "telón" del fundido al final del bucle, así vuelve a empezar sin brinco. */
function fondo(ctx: C, k: Tok, c: Color) {
  ctx.fillStyle = k.sup;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  const g = ctx.createLinearGradient(0, 0, ANCHO, ALTO);
  g.addColorStop(0, alfa(k[c], 0.05));
  g.addColorStop(0.55, alfa(k[c], 0.11));
  g.addColorStop(1, alfa(k[c], 0.22));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  const r = ctx.createRadialGradient(ANCHO - 120, ALTO + 80, 120, ANCHO - 120, ALTO + 80, 560);
  r.addColorStop(0, alfa(k[c], 0.24));
  r.addColorStop(1, alfa(k[c], 0.08));
  circulo(ctx, ANCHO - 120, ALTO + 80, 540, "transparent");
  ctx.fillStyle = r;
  ctx.fill();
  circulo(ctx, -60, -120, 300, alfa(k[c], 0.1));
}

/** Fondo de color + la pregunta dicha (micrófono + texto que se escribe solo). */
function base(ctx: C, k: Tok, c: Color, pregunta: string, t: number) {
  ctx.globalAlpha = 1;
  fondo(ctx, k, c);
  // micrófono con ondas que laten mientras "habla"
  const habla = t < 0.24 ? 1 : 0;
  const mx = 130, my = 130;
  ctx.save();
  ctx.shadowColor = alfa(k[c], 0.35);
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  circulo(ctx, mx, my, 58, k[c]);
  ctx.restore();
  trazo(ctx, k.sup, 9);
  ctx.beginPath();
  ctx.roundRect(mx - 14, my - 32, 28, 44, 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, my - 2, 26, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.moveTo(mx, my + 24);
  ctx.lineTo(mx, my + 34);
  ctx.stroke();
  if (habla) {
    for (let i = 1; i <= 2; i++) {
      const f = (t * 9 + i * 0.5) % 1;
      ctx.globalAlpha = (1 - f) * 0.5;
      trazo(ctx, k[c], 6);
      ctx.beginPath();
      ctx.arc(mx, my, 62 + f * 40, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // la pregunta se escribe letra por letra
  const n = Math.round(pregunta.length * sale(tramo(t, 0.02, 0.2)));
  texto(ctx, pregunta.slice(0, n), 230, 134, 78, 680, k.tinta);
  if (n < pregunta.length && n > 0) {
    ctx.font = `680 78px ${LETRA}`;
    const w = ctx.measureText(pregunta.slice(0, n)).width;
    ctx.fillStyle = k[c];
    ctx.fillRect(238 + w, 100, 6, 68);
  }
}

/* 1 · ¿Quién viene hoy? → la agenda del día se arma */
function hoy(ctx: C, k: Tok, t: number) {
  const filas = [
    { h: "10:00", c: k.azul, w: 0.62 },
    { h: "11:30", c: k.verde, w: 0.42 },
    { h: "1:00", c: k.uva, w: 0.74 },
    { h: "4:00", c: k.rosa, w: 0.52 },
  ];
  filas.forEach((f, i) => {
    const p = sale(tramo(t, 0.24 + i * 0.09, 0.5 + i * 0.09));
    const y = 330 + i * 140;
    ctx.globalAlpha = p;
    texto(ctx, f.h, 150, y, 66, 620, k.suave);
    circulo(ctx, 390, y, 38 * rebota(p), f.c);
    trazo(ctx, f.c, 46);
    ctx.beginPath();
    ctx.moveTo(470, y);
    ctx.lineTo(470 + Math.max(1, 900 * f.w * p), y);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

/* 2 · ¿Cómo nos fue? → v6 (Eddy: "los anillos no se entienden"): el total de la semana cuenta hacia arriba, grande,
   y abajo una barra por día; el mejor día (sábado) se pinta de color pleno con su monto encima. Se entiende de un vistazo. */
const SEMANA = [
  { d: "Lun", v: 900 }, { d: "Mar", v: 1100 }, { d: "Mié", v: 950 }, { d: "Jue", v: 1300 },
  { d: "Vie", v: 1500 }, { d: "Sáb", v: 1900 }, { d: "Dom", v: 800 },
];
const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-MX");
function fue(ctx: C, k: Tok, t: number) {
  const total = SEMANA.reduce((a, x) => a + x.v, 0);
  const max = Math.max(...SEMANA.map((x) => x.v));
  const mejor = SEMANA.findIndex((x) => x.v === max);
  // el total
  const pc = sale(tramo(t, 0.22, 0.62));
  ctx.globalAlpha = lim(pc * 4);
  ctx.font = `760 150px ${LETRA}`;
  const cifra = pesos(total * pc);
  texto(ctx, cifra, 150, 330, 150, 760, k.tinta);
  const ancho = ctx.measureText(pesos(total)).width;
  texto(ctx, "esta semana", 150 + ancho + 36, 345, 62, 580, k.suave);
  ctx.globalAlpha = 1;
  // barras por día
  const base = 790, altoMax = 330, paso = 186, w = 118, x0 = 150 + (1300 - paso * 6 - w) / 2;
  SEMANA.forEach((x, i) => {
    const p = rebota(tramo(t, 0.3 + i * 0.045, 0.58 + i * 0.045));
    const cx = x0 + i * paso + w / 2;
    const h = Math.max(0, (x.v / max) * altoMax * p);
    const esMejor = i === mejor;
    if (h > 2) {
      // barra con degradado (más color arriba); la del mejor día, plena y con sombrita
      const g = ctx.createLinearGradient(0, base - h, 0, base);
      g.addColorStop(0, esMejor ? k.verde : alfa(k.verde, 0.42));
      g.addColorStop(1, esMejor ? alfa(k.verde, 0.82) : alfa(k.verde, 0.22));
      ctx.save();
      if (esMejor) {
        ctx.shadowColor = alfa(k.verde, 0.35);
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 10;
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, base - h, w, h, [26, 26, 10, 10]);
      ctx.fill();
      ctx.restore();
    }
    texto(ctx, x.d, cx, base + 54, 58, esMejor ? 740 : 600, esMejor ? k.verdeTexto : k.suave, "center");
  });
  // el mejor día se presenta
  const pm = sale(tramo(t, 0.66, 0.78));
  if (pm > 0) {
    const cx = x0 + mejor * paso + w / 2;
    ctx.globalAlpha = pm;
    texto(ctx, pesos(max), cx, base - altoMax - 46 - 14 * (1 - pm), 50, 720, k.verdeTexto, "center");
    ctx.globalAlpha = 1;
  }
}

/* 3 · Mueve a Carlos al jueves → v6: la semana completa (Lun–Sáb) con letra nítida; la tarjeta de Carlos se LEVANTA del
   miércoles, viaja en curva hasta el jueves, aterriza con un rebote, el jueves se ilumina y sale "Listo: jueves 4:00". */
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
function mueve(ctx: C, k: Tok, t: number) {
  const paso = 216, x0 = 150 + paso / 2;
  const cx = (i: number) => x0 + i * paso;
  const DE = 2, A = 3;
  const llega = tramo(t, 0.62, 0.74);
  const brillo = sale(tramo(t, 0.64, 0.8));
  DIAS.forEach((d, i) => {
    const x = cx(i);
    const esJue = i === A;
    texto(ctx, d, x, 296, 74, esJue && brillo > 0.5 ? 760 : 640, esJue && brillo > 0.5 ? k.uvaTexto : k.suave, "center");
    // citas de relleno (barras suaves), lejos de la tarjeta y de la confirmación
    trazo(ctx, alfa(k.tinta, 0.08), 30);
    ctx.beginPath();
    ctx.moveTo(x - 80, 400 + (i % 2) * 20);
    ctx.lineTo(x + 40 - (i % 3) * 20, 400 + (i % 2) * 20);
    if (i !== DE && i !== A) {
      ctx.moveTo(x - 80, 560);
      ctx.lineTo(x + 60 - (i % 2) * 40, 560);
    }
    ctx.moveTo(x - 80, 690);
    ctx.lineTo(x + 20 + (i % 2) * 30, 690);
    ctx.stroke();
  });
  // el jueves se ilumina: contorno de color que se dibuja alrededor de su columna
  if (brillo > 0) {
    trazo(ctx, k.uva, 6);
    ctx.globalAlpha = brillo;
    ctx.beginPath();
    ctx.roundRect(cx(A) - paso / 2 + 8, 240, paso - 16, 510, 30);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // el hueco que deja en el miércoles
  const sube = tramo(t, 0.24, 0.34);
  if (sube > 0) {
    ctx.setLineDash([14, 12]);
    trazo(ctx, alfa(k.uva, 0.5 * lim(sube * 2)), 4);
    ctx.beginPath();
    ctx.roundRect(cx(DE) - 104, 490, 208, 140, 28);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // la tarjeta: se levanta → viaja en curva → aterriza con rebote
  const via = tramo(t, 0.34, 0.62);
  const e = via < 0.5 ? 4 * via * via * via : 1 - Math.pow(-2 * via + 2, 3) / 2;
  const x = cx(DE) + (cx(A) - cx(DE)) * e;
  const y = 560 - 22 * sale(sube) * (1 - llega) - Math.sin(Math.PI * e) * 150;
  const esc = 1 + 0.09 * sale(sube) * (1 - rebota(llega));
  const aplasta = llega > 0 && llega < 1 ? Math.sin(Math.PI * llega) * 0.06 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(Math.PI * e) * -0.08);
  ctx.scale(esc * (1 + aplasta), esc * (1 - aplasta));
  ctx.shadowColor = alfa(k.uva, 0.4);
  ctx.shadowBlur = 10 + 40 * sale(sube) * (1 - llega);
  ctx.shadowOffsetY = 6 + 18 * sale(sube) * (1 - llega);
  ctx.fillStyle = k.sup;
  ctx.beginPath();
  ctx.roundRect(-104, -70, 208, 140, 28);
  ctx.fill();
  ctx.shadowColor = "transparent";
  trazo(ctx, k.uva, 6);
  ctx.stroke();
  texto(ctx, "Carlos", -80, -22, 50, 720, k.tinta);
  texto(ctx, "4:00", -80, 34, 44, 660, k.uvaTexto);
  ctx.restore();
  // confirmación
  const ok = tramo(t, 0.72, 0.84);
  if (ok > 0) {
    const yc = 820;
    ctx.globalAlpha = lim(ok * 2);
    circulo(ctx, 640, yc, 34 * rebota(ok), k.uva);
    palomita(ctx, 640, yc, 34, k.sup, ok);
    texto(ctx, "Listo: jueves 4:00", 694, yc, 56, 700, k.tinta);
    ctx.globalAlpha = 1;
  }
}

/* 4 · Sube tu lista de precios → la foto se lee y la lista se llena */
function precios(ctx: C, k: Tok, t: number) {
  // foto inclinada con línea que la lee
  const pf = sale(tramo(t, 0.2, 0.36));
  ctx.save();
  ctx.translate(360, 560);
  ctx.rotate(-0.08);
  ctx.globalAlpha = pf;
  ctx.translate(-120 * (1 - pf), 0);
  ctx.fillStyle = k.sup;
  ctx.shadowColor = alfa(k.tinta, 0.18);
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 14;
  ctx.beginPath();
  ctx.roundRect(-180, -230, 360, 460, 22);
  ctx.fill();
  ctx.shadowColor = "transparent";
  for (let i = 0; i < 5; i++) {
    trazo(ctx, alfa(k.tinta, 0.16), 16);
    ctx.beginPath();
    ctx.moveTo(-130, -150 + i * 72);
    ctx.lineTo(60 - (i % 2) * 50, -150 + i * 72);
    ctx.stroke();
  }
  const lee = tramo(t, 0.3, 0.5);
  if (lee > 0 && lee < 1) {
    trazo(ctx, k.rosa, 8);
    ctx.beginPath();
    ctx.moveTo(-190, -230 + 460 * lee);
    ctx.lineTo(190, -230 + 460 * lee);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  const filas = [["Corte", "$150"], ["Barba", "$100"], ["Corte + barba", "$220"]];
  filas.forEach(([n, pr], i) => {
    const p = sale(tramo(t, 0.42 + i * 0.09, 0.62 + i * 0.09));
    if (p <= 0) return;
    const y = 400 + i * 150;
    ctx.globalAlpha = p;
    circulo(ctx, 700, y, 30 * rebota(p), k.rosa);
    palomita(ctx, 700, y, 30, k.sup, p);
    texto(ctx, n!, 760 + 30 * (1 - p), y, 58, 600, k.tinta);
    ctx.setLineDash([4, 18]);
    trazo(ctx, alfa(k.rosa, 0.6), 7);
    ctx.beginPath();
    ctx.moveTo(1180, y);
    ctx.lineTo(1180 + 120 * p, y);
    ctx.stroke();
    ctx.setLineDash([]);
    texto(ctx, pr!, 1460, y, 64, 720, k.rosaTexto, "right");
  });
  ctx.globalAlpha = 1;
}

/* 5 · Recuérdales → los avisos aparecen en el teléfono */
function recuerda(ctx: C, k: Tok, t: number) {
  const px = 800, py = 600;
  // teléfono
  ctx.save();
  ctx.shadowColor = alfa(k.tinta, 0.3);
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = k.tinta;
  ctx.beginPath();
  ctx.roundRect(px - 320, py - 330, 640, 760, 70);
  ctx.fill();
  ctx.restore();
  texto(ctx, "9:41", px, py - 220, 72, 640, k.sup, "center");
  const avisos = ["Ana · mañana 10:00", "Carlos · jue 4:00", "Memo · vie 5:00"];
  avisos.forEach((a, i) => {
    const p = tramo(t, 0.28 + i * 0.12, 0.42 + i * 0.12);
    if (p <= 0) return;
    const s = rebota(p);
    const y = py - 90 + i * 140;
    ctx.save();
    ctx.translate(px, y);
    ctx.scale(0.6 + 0.4 * s, 0.6 + 0.4 * s);
    ctx.globalAlpha = lim(p * 2);
    ctx.fillStyle = k.sup;
    ctx.beginPath();
    ctx.roundRect(-290, -58, 580, 116, 30);
    ctx.fill();
    circulo(ctx, -232, 0, 34, k.miel);
    // campana
    ctx.fillStyle = k.sup;
    ctx.beginPath();
    ctx.moveTo(-250, 10);
    ctx.quadraticCurveTo(-250, -20, -232, -20);
    ctx.quadraticCurveTo(-214, -20, -214, 10);
    ctx.closePath();
    ctx.fill();
    circulo(ctx, -232, 15, 5, k.sup);
    texto(ctx, a, -180, 0, 44, 620, k.tinta);
    ctx.restore();
  });
  ctx.globalAlpha = 1;
  // campana grande que suena a un lado
  const sb = tramo(t, 0.26, 0.9);
  const bx = 1340, by = 420;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(Math.sin(sb * Math.PI * 8) * 0.25 * (1 - sb));
  trazo(ctx, k.miel, 16);
  ctx.beginPath();
  ctx.moveTo(-70, 50);
  ctx.quadraticCurveTo(-70, -80, 0, -80);
  ctx.quadraticCurveTo(70, -80, 70, 50);
  ctx.lineTo(90, 70);
  ctx.lineTo(-90, 70);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 100, 18, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

const DIBUJOS: Record<string, (ctx: C, k: Tok, t: number) => void> = { hoy, fue, mueve, precios, recuerda };

/** Devuelve, por pantalla, una función que dibuja su cuadro en el momento t del bucle.
 *  v6: el lienzo puede NO ser 16:9 (texturas 2048×1024 para que la GPU haga mipmaps): se estira en x/y y el plano 16:9
 *  del carril lo devuelve a su proporción, sin deformar. */
export function crearDibujos(datos: Pantalla[]): Dibujo[] {
  const k = tokens();
  return datos.map((d) => (ctx: C, t: number) => {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.save();
    ctx.setTransform(w / ANCHO, 0, 0, h / ALTO, 0, 0);
    base(ctx, k, d.color, d.pregunta, t);
    (DIBUJOS[d.id] ?? (() => {}))(ctx, k, t);
    // fundido al final del bucle para que vuelva a empezar sin brinco
    const f = tramo(t, 0.93, 1);
    if (f > 0) {
      ctx.globalAlpha = f;
      fondo(ctx, k, d.color);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  });
}
