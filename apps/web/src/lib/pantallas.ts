// Pantallas de EJEMPLO del panel, dibujadas en código (canvas 2D) para el carril curvo.
// No son capturas reales (el panel va a cambiar): interfaz minimalista, monocroma, con UN acento del logo por pantalla.
// Colores y letra salen de los tokens CSS.

export const ANCHO = 1600;
export const ALTO = 900;

type Tok = Record<"tinta" | "suave" | "linea" | "sup" | "fondo" | "verde" | "azul" | "uva" | "rosa" | "miel", string>;

function tokens(): Tok {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
  const tinta = v("--tinta", "#092727");
  return {
    tinta,
    suave: "rgba(9,39,39,0.55)",
    linea: "rgba(9,39,39,0.10)",
    sup: v("--blanco", "#fcfefd"),
    fondo: v("--fondo", "#f4f8f6"),
    verde: v("--verde", "#01a66e"),
    azul: v("--azul", "#0e82b5"),
    uva: v("--uva", "#6558b2"),
    rosa: v("--rosa", "#d45b90"),
    miel: v("--miel", "#ab731d"),
  };
}

const LETRA = "'Geist Variable', 'Geist', sans-serif";

function caja(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function texto(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, tam: number, peso: number, color: string, alinea: CanvasTextAlign = "left") {
  ctx.font = `${peso} ${tam}px ${LETRA}`;
  ctx.fillStyle = color;
  ctx.textAlign = alinea;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
}
function linea(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, g = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = g;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function orbito(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, t: Tok) {
  const ga = Math.PI * (3 - Math.sqrt(5));
  const n = 260;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rr = Math.sqrt(1 - y * y);
    const a = ga * i;
    const z = Math.sin(a) * rr;
    const k = (r * 1.2) / (1.9 - z * 0.6);
    ctx.globalAlpha = 0.25 + ((z + 1) / 2) * 0.75;
    ctx.fillStyle = y < -0.25 ? t.verde : y < 0.35 ? t.azul : t.uva;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rr * k, cy + y * k, r / 55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = t.tinta;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.14, cy + r * 0.04, r * 0.065, r * 0.085, -0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + r * 0.12, cy - r * 0.04, r * 0.09, r * 0.105, -0.14, 0, Math.PI * 2);
  ctx.fill();
}

/** Marco común: menú izquierdo finito + encabezado con el nombre de la sección */
function base(ctx: CanvasRenderingContext2D, t: Tok, titulo: string, acento: string, activo: number) {
  ctx.fillStyle = t.sup;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  // menú
  linea(ctx, 260, 0, 260, ALTO, t.linea);
  texto(ctx, "El Güero", 56, 96, 34, 600, t.tinta);
  const secciones = ["Inicio", "Agenda", "Clientes", "Espera", "Ventas"];
  secciones.forEach((s, i) => {
    const y = 190 + i * 64;
    if (i === activo) {
      ctx.fillStyle = acento;
      caja(ctx, 40, y - 34, 6, 44, 3);
      ctx.fill();
    }
    texto(ctx, s, 64, y, 26, i === activo ? 600 : 400, i === activo ? t.tinta : t.suave);
  });
  orbito(ctx, 130, ALTO - 110, 48, t);
  // encabezado
  texto(ctx, titulo, 330, 120, 54, 600, t.tinta);
}

function agenda(ctx: CanvasRenderingContext2D, t: Tok) {
  base(ctx, t, "Agenda de hoy", t.azul, 1);
  const cols = ["Toño", "Memo", "Beto"];
  const x0 = 420;
  const cw = 360;
  cols.forEach((c, i) => texto(ctx, c, x0 + i * cw + 20, 210, 28, 600, t.tinta));
  const horas = ["10:00", "11:00", "12:00", "1:00", "2:00", "3:00", "4:00", "5:00"];
  horas.forEach((h, j) => {
    const y = 250 + j * 78;
    linea(ctx, 330, y, ANCHO - 60, y, t.linea);
    texto(ctx, h, 330, y + 46, 22, 400, t.suave);
  });
  const citas: [number, number, number, string][] = [
    [0, 0, 1, "Ana · Corte"], [0, 2, 1, "Pepe · Barba"], [0, 4, 2, "Luis · Corte + barba"], [1, 1, 1, "Mario · Corte"],
    [1, 3, 1, "Raúl · Corte"], [1, 5, 1, "Iván · Barba"], [2, 0, 2, "Toño · Corte"], [2, 3, 1, "Leo · Corte"], [2, 6, 1, "Memo · Barba"],
  ];
  for (const [c, f, l, s] of citas) {
    const x = x0 + c * cw;
    const y = 254 + f * 78;
    ctx.fillStyle = "rgba(14,130,181,0.08)";
    caja(ctx, x, y, cw - 30, l * 78 - 8, 12);
    ctx.fill();
    ctx.fillStyle = t.azul;
    caja(ctx, x, y, 5, l * 78 - 8, 3);
    ctx.fill();
    texto(ctx, s, x + 24, y + 44, 23, 500, t.tinta);
  }
  // hueco libre
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = t.azul;
  ctx.lineWidth = 2;
  caja(ctx, x0 + cw, 254 + 6 * 78, cw - 30, 70, 12);
  ctx.stroke();
  ctx.setLineDash([]);
  texto(ctx, "Libre · 4:00", x0 + cw + 24, 254 + 6 * 78 + 44, 23, 600, t.azul);
}

function clientes(ctx: CanvasRenderingContext2D, t: Tok) {
  base(ctx, t, "Clientes", t.miel, 2);
  texto(ctx, "Los que más vienen", 330, 210, 26, 500, t.suave);
  const filas: [string, string, string, boolean][] = [
    ["Carlos Ruiz", "14 visitas", "hace 6 días", false],
    ["Luis Ortega", "11 visitas", "hace 9 días", false],
    ["Pepe Lara", "9 visitas", "hace 41 días", true],
    ["Ana Gómez", "8 visitas", "hace 12 días", false],
    ["Mario Díaz", "6 visitas", "hace 52 días", true],
  ];
  filas.forEach(([n, v, u, no], i) => {
    const y = 290 + i * 104;
    linea(ctx, 330, y + 40, ANCHO - 60, y + 40, t.linea);
    ctx.fillStyle = "rgba(9,39,39,0.06)";
    ctx.beginPath();
    ctx.arc(362, y, 30, 0, Math.PI * 2);
    ctx.fill();
    texto(ctx, n.split(" ").map((p) => p[0]).join(""), 362, y + 9, 22, 600, t.tinta, "center");
    texto(ctx, n, 420, y + 10, 28, 600, t.tinta);
    texto(ctx, v, 820, y + 10, 26, 400, t.suave);
    texto(ctx, u, 1100, y + 10, 26, 400, no ? t.miel : t.suave);
    if (no) texto(ctx, "No ha vuelto", ANCHO - 80, y + 10, 24, 600, t.miel, "right");
  });
}

function reagenda(ctx: CanvasRenderingContext2D, t: Tok) {
  base(ctx, t, "Reagendamiento", t.uva, 3);
  texto(ctx, "Se liberó un lugar", 330, 240, 30, 500, t.suave);
  texto(ctx, "Jueves · 4:00 p. m.", 330, 330, 76, 600, t.tinta);
  texto(ctx, "En lista de espera", 330, 450, 26, 500, t.suave);
  const lista: [string, string, boolean][] = [
    ["Luis Ortega", "Puede a las 4:00", true],
    ["Iván Sosa", "Prefiere la mañana", false],
    ["Raúl Peña", "Solo sábados", false],
  ];
  lista.forEach(([n, d, si], i) => {
    const y = 520 + i * 96;
    linea(ctx, 330, y + 44, 1200, y + 44, t.linea);
    if (si) {
      ctx.fillStyle = t.uva;
      caja(ctx, 330, y - 30, 5, 56, 3);
      ctx.fill();
    }
    texto(ctx, n, 360, y + 8, 30, si ? 600 : 500, t.tinta);
    texto(ctx, d, 760, y + 8, 26, 400, si ? t.uva : t.suave);
  });
  ctx.fillStyle = t.uva;
  caja(ctx, 1240, 480, 300, 76, 38);
  ctx.fill();
  texto(ctx, "Avisar a Luis", 1390, 528, 28, 600, t.sup, "center");
}

function ventas(ctx: CanvasRenderingContext2D, t: Tok) {
  base(ctx, t, "Ventas", t.verde, 4);
  texto(ctx, "Esta semana", 330, 210, 26, 500, t.suave);
  texto(ctx, "$19,200", 330, 320, 100, 600, t.tinta);
  texto(ctx, "+12% que la semana pasada", 760, 312, 28, 500, "#008556");
  const dias = ["L", "M", "M", "J", "V", "S", "D"];
  const val = [0.42, 0.55, 0.48, 0.66, 0.82, 1, 0.3];
  const y0 = 820;
  const alto = 380;
  linea(ctx, 330, y0, ANCHO - 60, y0, t.linea);
  dias.forEach((d, i) => {
    const x = 380 + i * 165;
    ctx.fillStyle = i === 5 ? t.verde : "rgba(9,39,39,0.82)";
    caja(ctx, x, y0 - alto * val[i]!, 70, alto * val[i]!, 10);
    ctx.fill();
    texto(ctx, d, x + 35, y0 + 44, 24, 500, t.suave, "center");
  });
}

function respuesta(ctx: CanvasRenderingContext2D, t: Tok) {
  base(ctx, t, "Inicio", t.verde, 0);
  orbito(ctx, 480, 330, 110, t);
  texto(ctx, "“¿Cómo nos fue esta semana?”", 640, 300, 40, 500, t.suave);
  texto(ctx, "Toño vendió más: $8,400.", 640, 370, 52, 600, t.tinta);
  const barras: [string, number, string][] = [["Toño", 1, t.verde], ["Memo", 0.73, t.tinta], ["Beto", 0.56, t.tinta]];
  barras.forEach(([q, v, c], i) => {
    const y = 560 + i * 92;
    texto(ctx, q, 400, y + 14, 28, 500, t.tinta);
    ctx.fillStyle = c;
    caja(ctx, 540, y - 14, 820 * v, 36, 10);
    ctx.fill();
  });
}

function inicio(ctx: CanvasRenderingContext2D, t: Tok) {
  base(ctx, t, "Buenas tardes, Beto", t.verde, 0);
  const datos: [string, string][] = [["18", "citas hoy"], ["2", "huecos libres"], ["$3,450", "vendido hoy"]];
  datos.forEach(([n, d], i) => {
    const x = 330 + i * 400;
    texto(ctx, n, x, 330, 96, 600, i === 1 ? "#008556" : t.tinta);
    texto(ctx, d, x, 380, 28, 400, t.suave);
    if (i) linea(ctx, x - 40, 240, x - 40, 400, t.linea);
  });
  ctx.strokeStyle = t.linea;
  ctx.lineWidth = 2;
  caja(ctx, 330, 600, 1150, 110, 55);
  ctx.stroke();
  orbito(ctx, 400, 655, 34, t);
  texto(ctx, "Pregúntale algo a tu negocio…", 460, 666, 32, 400, t.suave);
  ctx.fillStyle = t.verde;
  ctx.beginPath();
  ctx.arc(1420, 655, 34, 0, Math.PI * 2);
  ctx.fill();
}

const DIBUJOS: Record<string, (c: CanvasRenderingContext2D, t: Tok) => void> = { agenda, clientes, reagenda, ventas, respuesta, inicio };

/** Dibuja cada pantalla en su lienzo (espera a que cargue Geist para que el texto salga con la letra correcta) */
export async function generarPantallas(ids: string[]): Promise<HTMLCanvasElement[]> {
  try {
    await Promise.all([document.fonts.load(`400 32px ${LETRA}`), document.fonts.load(`600 32px ${LETRA}`)]);
  } catch {
    /* si falla, se dibuja con la letra de respaldo */
  }
  const t = tokens();
  return ids.map((id) => {
    const c = document.createElement("canvas");
    c.width = ANCHO;
    c.height = ALTO;
    const ctx = c.getContext("2d")!;
    (DIBUJOS[id] ?? inicio)(ctx, t);
    return c;
  });
}
