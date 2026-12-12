// Pantallas de EJEMPLO para el carril curvo, dibujadas en código (canvas 2D). No son capturas reales (el panel va a cambiar).
// v4: cada pantalla = UNA acción del producto, con su color del logo:
// alta (rosa) · reserva en 3 toques (azul) · recordatorio (miel) · cancelación → reagendado solo (uva) · "¿cómo nos fue?" (verde, anillos).
// Colores y letra salen de los tokens CSS.

export const ANCHO = 1600;
export const ALTO = 900;

type Color = "verde" | "azul" | "uva" | "rosa" | "miel";
type Tok = Record<"tinta" | "suave" | "linea" | "sup" | "fondo" | Color | `${Color}Texto`, string>;

function tokens(): Tok {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  return {
    tinta: v("--tinta", "#092727"),
    suave: "rgba(9,39,39,0.6)",
    linea: "rgba(9,39,39,0.10)",
    sup: v("--blanco", "#fcfefd"),
    fondo: v("--fondo", "#f4f8f6"),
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

const LETRA = "'Geist Variable', 'Geist', sans-serif";
type C = CanvasRenderingContext2D;

/** #rrggbb + alfa → rgba() (para velos y sombras de color) */
function alfa(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function caja(ctx: C, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function texto(ctx: C, s: string, x: number, y: number, tam: number, peso: number, color: string, alinea: CanvasTextAlign = "left") {
  ctx.font = `${peso} ${tam}px ${LETRA}`;
  ctx.fillStyle = color;
  ctx.textAlign = alinea;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
}
function linea(ctx: C, x1: number, y1: number, x2: number, y2: number, color: string, g = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = g;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function circulo(ctx: C, x: number, y: number, r: number, relleno: string | CanvasGradient) {
  ctx.fillStyle = relleno;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function palomita(ctx: C, x: number, y: number, s: number, color: string, g = 6) {
  ctx.strokeStyle = color;
  ctx.lineWidth = g;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y);
  ctx.lineTo(x - s * 0.12, y + s * 0.38);
  ctx.lineTo(x + s * 0.55, y - s * 0.4);
  ctx.stroke();
}
function orbito(ctx: C, cx: number, cy: number, r: number, t: Tok) {
  const ga = Math.PI * (3 - Math.sqrt(5));
  const n = 260;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const a = ga * i;
    const z = Math.sin(a) * rr;
    const k = (r * 1.2) / (1.9 - z * 0.6);
    ctx.globalAlpha = 0.25 + ((z + 1) / 2) * 0.75;
    circulo(ctx, cx + Math.cos(a) * rr * k, cy + y * k, r / 55, y < -0.25 ? t.verde : y < 0.35 ? t.azul : t.uva);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = t.tinta;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.14, cy + r * 0.04, r * 0.065, r * 0.085, -0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + r * 0.12, cy - r * 0.04, r * 0.09, r * 0.105, -0.14, 0, Math.PI * 2);
  ctx.fill();
}

/** Fondo común: superficie blanca + un halo del color de la acción en una esquina (gráfico, nunca detrás de texto) + encabezado */
function base(ctx: C, t: Tok, color: Color, titulo: string) {
  ctx.fillStyle = t.sup;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  const g = ctx.createRadialGradient(ANCHO, ALTO, 0, ANCHO, ALTO, 900);
  g.addColorStop(0, alfa(t[color], 0.22));
  g.addColorStop(1, alfa(t[color], 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  circulo(ctx, 92, 92, 14, t[color]);
  texto(ctx, "El Güero Barbería", 124, 103, 30, 600, t.tinta);
  texto(ctx, titulo, 80, 200, 64, 640, t[`${color}Texto`]);
}

/* 1 · Alta: la foto de la lista de precios se vuelve servicios */
function alta(ctx: C, t: Tok) {
  base(ctx, t, "rosa", "Tu lista de precios, leída");
  // foto inclinada
  ctx.save();
  ctx.translate(380, 560);
  ctx.rotate(-0.07);
  ctx.shadowColor = alfa(t.tinta, 0.18);
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  caja(ctx, -230, -250, 460, 500, 18);
  ctx.fillStyle = "#fffdf7";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ["Corte ........ 150", "Barba ........ 100", "Corte+barba .. 220", "Niño ......... 120"].forEach((l, i) => {
    texto(ctx, l, -180, -130 + i * 92, 34, 400, alfa(t.tinta, 0.7));
  });
  // línea de lectura
  const g = ctx.createLinearGradient(0, 30, 0, 70);
  g.addColorStop(0, alfa(t.rosa, 0));
  g.addColorStop(1, alfa(t.rosa, 0.45));
  ctx.fillStyle = g;
  ctx.fillRect(-230, 20, 460, 50);
  linea(ctx, -230, 70, 230, 70, t.rosa, 5);
  ctx.restore();
  // flecha
  linea(ctx, 700, 560, 820, 560, t.rosa, 8);
  ctx.strokeStyle = t.rosa;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(792, 530);
  ctx.lineTo(824, 560);
  ctx.lineTo(792, 590);
  ctx.stroke();
  // servicios
  const serv: [string, string][] = [["Corte", "$150"], ["Barba", "$100"], ["Corte + barba", "$220"], ["Niño", "$120"]];
  serv.forEach(([n, p], i) => {
    const y = 380 + i * 110;
    circulo(ctx, 920, y - 12, 26, alfa(t.rosa, 0.16));
    palomita(ctx, 920, y - 12, 24, t.rosaTexto, 5);
    texto(ctx, n, 970, y, 40, 560, t.tinta);
    texto(ctx, p, 1500, y, 44, 680, t.rosaTexto, "right");
    linea(ctx, 900, y + 40, 1500, y + 40, t.linea);
  });
}

/* 2 · Reserva en 3 toques: servicio → hora → listo */
function reserva(ctx: C, t: Tok) {
  base(ctx, t, "azul", "Apartan en 3 toques");
  const xs = [110, 600, 1090];
  xs.forEach((x, i) => {
    // teléfono
    ctx.save();
    ctx.shadowColor = alfa(t.azul, 0.22);
    ctx.shadowBlur = 50;
    ctx.shadowOffsetY = 20;
    caja(ctx, x, 290, 400, 560, 44);
    ctx.fillStyle = t.sup;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = alfa(t.tinta, 0.12);
    ctx.lineWidth = 2;
    caja(ctx, x, 290, 400, 560, 44);
    ctx.stroke();
    // número del toque
    circulo(ctx, x + 200, 290, 40, t.azul);
    texto(ctx, String(i + 1), x + 200, 305, 40, 700, t.sup, "center");
  });
  // 1: servicio
  ["Corte", "Barba", "Corte + barba"].forEach((s, i) => {
    const y = 380 + i * 110;
    const sel = i === 0;
    ctx.strokeStyle = sel ? t.azul : alfa(t.tinta, 0.14);
    ctx.lineWidth = sel ? 5 : 2;
    caja(ctx, 150, y, 320, 84, 42);
    ctx.stroke();
    texto(ctx, s, 310, y + 54, 32, sel ? 640 : 480, sel ? t.azulTexto : t.tinta, "center");
  });
  // 2: hora
  texto(ctx, "Jueves 12", 800, 400, 32, 600, t.tinta, "center");
  ["12:00", "1:30", "4:00", "5:30"].forEach((h, i) => {
    const x = 640 + (i % 2) * 165;
    const y = 450 + Math.floor(i / 2) * 120;
    const sel = h === "4:00";
    if (sel) {
      caja(ctx, x, y, 150, 90, 45);
      ctx.fillStyle = t.azul;
      ctx.fill();
    } else {
      ctx.strokeStyle = alfa(t.tinta, 0.14);
      ctx.lineWidth = 2;
      caja(ctx, x, y, 150, 90, 45);
      ctx.stroke();
    }
    texto(ctx, h, x + 75, y + 58, 32, 600, sel ? t.sup : t.tinta, "center");
  });
  // 3: listo
  const g = ctx.createRadialGradient(1270, 470, 10, 1290, 490, 110);
  g.addColorStop(0, alfa(t.azul, 0.7));
  g.addColorStop(1, t.azul);
  circulo(ctx, 1290, 490, 100, g);
  palomita(ctx, 1290, 492, 90, t.sup, 14);
  texto(ctx, "¡Listo!", 1290, 680, 50, 700, t.azulTexto, "center");
  texto(ctx, "Jue 4:00 p. m.", 1290, 740, 32, 480, t.tinta, "center");
}

/* 3 · Recordatorio un día antes */
function recordatorio(ctx: C, t: Tok) {
  base(ctx, t, "miel", "Le recuerda un día antes");
  // teléfono con pantalla de bloqueo
  ctx.save();
  ctx.shadowColor = alfa(t.miel, 0.3);
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  caja(ctx, 160, 260, 520, 700, 60);
  const g = ctx.createLinearGradient(160, 260, 680, 960);
  g.addColorStop(0, t.tinta);
  g.addColorStop(1, "#14403d");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  texto(ctx, "9:41", 420, 420, 110, 600, t.sup, "center");
  // notificación
  caja(ctx, 195, 500, 450, 170, 30);
  ctx.fillStyle = alfa(t.sup, 0.95);
  ctx.fill();
  circulo(ctx, 250, 560, 30, t.miel);
  // campana
  ctx.strokeStyle = t.sup;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(236, 572);
  ctx.quadraticCurveTo(236, 542, 250, 542);
  ctx.quadraticCurveTo(264, 542, 264, 572);
  ctx.closePath();
  ctx.stroke();
  texto(ctx, "¡YAKéDO!", 296, 552, 24, 600, t.suave);
  texto(ctx, "Mañana 4:00 p. m.", 296, 598, 32, 680, t.tinta);
  texto(ctx, "Corte con Toño", 296, 640, 28, 480, t.tinta);
  // calendario con el día marcado
  const x0 = 860;
  const y0 = 360;
  texto(ctx, "Noviembre", x0, y0, 36, 600, t.tinta);
  const dias = ["L", "M", "M", "J", "V", "S", "D"];
  dias.forEach((d, i) => texto(ctx, d, x0 + 30 + i * 90, y0 + 70, 26, 500, t.suave, "center"));
  for (let k = 0; k < 21; k++) {
    const c = k % 7;
    const f = Math.floor(k / 7);
    const x = x0 + 30 + c * 90;
    const y = y0 + 150 + f * 100;
    const n = 2 + k;
    if (n === 11) circulo(ctx, x, y - 12, 38, alfa(t.miel, 0.18));
    if (n === 12) {
      circulo(ctx, x, y - 12, 38, t.miel);
      texto(ctx, String(n), x, y, 32, 700, t.sup, "center");
    } else texto(ctx, String(n), x, y, 32, n === 11 ? 680 : 420, n === 11 ? t.mielTexto : t.tinta, "center");
  }
  texto(ctx, "Aviso hoy · cita mañana", x0, y0 + 470, 30, 560, t.mielTexto);
}

/* 4 · Cancelación → se reagenda solo */
function reagenda(ctx: C, t: Tok) {
  base(ctx, t, "uva", "Canceló. Ya se llenó.");
  const filas: [string, string, number][] = [["2:00", "Ana", 0], ["3:00", "Pedro", 0], ["4:00", "Carlos", 1], ["5:00", "Memo", 0]];
  filas.forEach(([h, q, hueco], i) => {
    const y = 360 + i * 120;
    linea(ctx, 110, y + 50, 860, y + 50, t.linea);
    texto(ctx, h, 110, y + 10, 34, 480, t.suave);
    if (!hueco) texto(ctx, q, 280, y + 10, 38, 560, t.tinta);
    else {
      texto(ctx, q, 280, y + 10, 38, 480, t.rosaTexto);
      ctx.font = `480 38px ${LETRA}`;
      const w = ctx.measureText(q).width;
      linea(ctx, 272, y - 2, 288 + w, y - 2, t.rosa, 5);
      // Luis entra con su marca
      ctx.fillStyle = t.uva;
      caja(ctx, 92, y - 40, 8, 74, 4);
      ctx.fill();
      circulo(ctx, 560, y - 2, 26, t.uva);
      palomita(ctx, 560, y - 2, 22, t.sup, 5);
      texto(ctx, "Luis", 600, y + 10, 42, 700, t.uvaTexto);
    }
  });
  // lista de espera
  texto(ctx, "Lista de espera", 1020, 330, 32, 560, t.suave);
  const espera: [string, string, boolean][] = [["Luis", "Puede a las 4:00", true], ["Iván", "Prefiere la mañana", false], ["Raúl", "Solo sábados", false]];
  espera.forEach(([n, d, si], i) => {
    const y = 420 + i * 120;
    circulo(ctx, 1050, y - 12, 32, si ? t.uva : alfa(t.tinta, 0.08));
    texto(ctx, n[0]!, 1050, y, 30, 600, si ? t.sup : t.tinta, "center");
    texto(ctx, n, 1100, y - 6, 36, si ? 680 : 520, si ? t.uvaTexto : t.tinta);
    texto(ctx, d, 1100, y + 32, 26, 420, t.suave);
  });
  // curva de Luis hacia la agenda
  ctx.strokeStyle = t.uva;
  ctx.lineWidth = 5;
  ctx.setLineDash([2, 14]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(1010, 410);
  ctx.bezierCurveTo(900, 410, 900, 600, 760, 600);
  ctx.stroke();
  ctx.setLineDash([]);
}

/* 5 · "¿Cómo nos fue?": anillos de colores con profundidad */
function pregunta(ctx: C, t: Tok) {
  base(ctx, t, "verde", "¿Cómo nos fue esta semana?");
  orbito(ctx, 170, 330, 70, t);
  texto(ctx, "Toño vendió más: $8,400.", 280, 352, 44, 600, t.tinta);
  const cx = 520;
  const cy = 640;
  const anillos: [string, number, Color][] = [["Toño", 8400, "verde"], ["Memo", 6100, "azul"], ["Beto", 4700, "uva"]];
  const max = 8400;
  anillos.forEach(([, v, c], i) => {
    const r = 200 - i * 62;
    const grosor = 46;
    ctx.lineWidth = grosor;
    ctx.lineCap = "round";
    ctx.strokeStyle = alfa(t[c], 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    const fin = -Math.PI / 2 + (v / max) * 0.82 * Math.PI * 2;
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, alfa(t[c], 0.55));
    g.addColorStop(1, t[c]);
    ctx.save();
    ctx.shadowColor = alfa(t[c], 0.5);
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, fin);
    ctx.stroke();
    ctx.restore();
    // brillo en la punta
    circulo(ctx, cx + Math.cos(fin) * r, cy + Math.sin(fin) * r, grosor * 0.18, alfa(t.sup, 0.7));
  });
  texto(ctx, "$19,200", cx, cy + 16, 46, 700, t.tinta, "center");
  anillos.forEach(([q, v, c], i) => {
    const y = 560 + i * 100;
    circulo(ctx, 920, y - 12, 16, t[c]);
    texto(ctx, q, 960, y, 40, 560, t.tinta);
    texto(ctx, "$" + v.toLocaleString("es-MX"), 1480, y, 44, 700, t[`${c}Texto`], "right");
    linea(ctx, 900, y + 40, 1480, y + 40, t.linea);
  });
}

const DIBUJOS: Record<string, (c: C, t: Tok) => void> = { alta, reserva, recordatorio, reagenda, pregunta };

/** Dibuja cada pantalla en su lienzo (espera a que cargue Geist para que el texto salga con la letra correcta) */
export async function generarPantallas(ids: string[]): Promise<HTMLCanvasElement[]> {
  try {
    await Promise.all([document.fonts.load(`400 32px ${LETRA}`), document.fonts.load(`600 32px ${LETRA}`), document.fonts.load(`700 32px ${LETRA}`)]);
  } catch {
    /* si falla, se dibuja con la letra de respaldo */
  }
  const t = tokens();
  return ids.map((id) => {
    const c = document.createElement("canvas");
    c.width = ANCHO;
    c.height = ALTO;
    const ctx = c.getContext("2d")!;
    (DIBUJOS[id] ?? pregunta)(ctx, t);
    return c;
  });
}
