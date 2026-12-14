// Los cinco mini videos del carril, armados con piezas vivas de Three.js (videos-motor.ts).
// v10 (Eddy: "estilo motion graphics, con storytelling, más limpio"): cada video cuenta UNA cosa en dos actos.
//   Acto 1 (0–1.5 s): la PREGUNTA sola, grande y centrada, se arma en escalera palabra por palabra (sube, gira un poco
//     desde atrás y crece con rebote; un eco más grande que se apaga simula el desenfoque). A un lado late el micrófono:
//     le estás hablando al panel.
//   Transición (1.5–1.95 s): la pregunta sale en escalera hacia arriba (con una anticipación breve) y en el mismo
//     movimiento entra la respuesta.
//   Acto 2 (1.8–4.85 s): la RESPUESTA con lo mínimo: un dato protagonista grande, un gráfico simple, una frase corta.
//     Tarjetas blancas que entran con profundidad 3D (cámara con perspectiva), destellos ✦ de un solo color con rebote.
//   Salida (4.85–5.35 s): todo sale en escalera hacia arriba; el fondo queda solo y el bucle vuelve sin brinco.
// Fondo: UN color pleno de la paleta por pantalla. Sobre el color solo va texto blanco grande (≥ 90 u, título
// grueso: contraste de texto grande); el texto chico vive dentro de tarjetas blancas, en tinta. Un tono por texto.
// Escala: la pantalla del centro mide ~335 px en 390 → 76 u ≈ 16 px. Nada por debajo de 76 u.
import * as THREE from "three";
import {
  Caja, Etiqueta, Figura, capa, aplicarCapas, mezcla, nuevaEscena, rgb, lim, tramo, suave, TITULO,
  ANCHO, ALTO, type Rgb, type Video,
} from "./videos-motor";
import { DURACION, QUIETO } from "./videos-tiempo";

export { DURACION, QUIETO };

type Color = "verde" | "azul" | "uva" | "rosa" | "miel";
export interface Pantalla { id: string; pregunta: string; color: Color }

interface Tok {
  tinta: Rgb; suave: Rgb; blanco: Rgb; linea: Rgb; verde: Rgb; azul: Rgb; uva: Rgb; rosa: Rgb; miel: Rgb; ambar: Rgb;
  verdeTexto: Rgb; rosaTexto: Rgb;
}
function tokens(): Tok {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => rgb(/^#/.test(cs.getPropertyValue(n).trim()) ? cs.getPropertyValue(n) : d);
  const tinta = v("--tinta", "#092727");
  const blanco = v("--blanco", "#fcfefd");
  return {
    tinta, blanco,
    suave: mezcla(tinta, blanco, 0.34),
    linea: mezcla(tinta, blanco, 0.9),
    verde: v("--verde", "#01a66e"), azul: v("--azul", "#0e82b5"), uva: v("--uva", "#6558b2"),
    rosa: v("--rosa", "#d45b90"), miel: v("--miel", "#ab731d"), ambar: v("--ambar", "#f5b62e"),
    verdeTexto: v("--verde-texto", "#00774c"), rosaTexto: v("--rosa-texto", "#b03f73"),
  };
}

// ---------- curvas de motion ----------
const expo = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
/** back.out(s): pasa un poco y regresa */
const back = (x: number, s = 1.4) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2));
/** back.in(s): anticipación breve (se agacha) y sale */
const backIn = (x: number, s = 1.4) => (x <= 0 ? 0 : x >= 1 ? 1 : (s + 1) * x * x * x - s * x * x);

// ---------- tiempos (segundos) ----------
const Q_IN = 0.18; // entra la primera palabra
const Q_PASO = 0.075; // escalonado entre palabras
const Q_DUR = 0.62;
const Q_OUT = 1.5; // la pregunta empieza a salir
const Q_SAL = 0.3; // lo que tarda cada palabra en salir
const R = 1.8; // la respuesta empieza a entrar
const FIN = 4.85; // la respuesta empieza a salir

const ent = (s: number, a: number, d = 0.6) => tramo(s, a, a + d);
const sal = (s: number, i: number) => tramo(s, FIN + i * 0.07, FIN + i * 0.07 + 0.42);

interface Pose { dx?: number; dy?: number; z?: number; rx?: number; ry?: number; rz?: number; esc?: number; rebote?: number }
/** entrada (expo + back con profundidad) y salida (anticipación + sube) de un grupo; x, y = lugar final (diseño) */
function mover(g: THREE.Object3D, x: number, y: number, pe: number, ps: number, o: Pose = {}) {
  const e = expo(pe);
  const b = back(pe, o.rebote ?? 1.4);
  const q = backIn(ps, 1.2);
  const e0 = o.esc ?? 0.7;
  g.position.set(x + (o.dx ?? 0) * (1 - e), -(y + (o.dy ?? 70) * (1 - e) - 110 * q), (o.z ?? 0) * (1 - e));
  g.scale.setScalar(Math.max(0.001, (e0 + (1 - e0) * b) * (1 - 0.18 * lim(ps))));
  g.rotation.set((o.rx ?? 0) * (1 - e), (o.ry ?? 0) * (1 - e), (o.rz ?? 0) * (1 - e));
  capa(g, lim(pe * 2.2) * (1 - lim(ps) ** 2));
}

// ---------- piezas comunes ----------
function fondo(raiz: THREE.Object3D, k: Tok, c: Rgb, vecino: Rgb) {
  const g = new THREE.Group();
  raiz.add(g);
  new Caja(g, { w: ANCHO, h: ALTO, color: c, x: ANCHO / 2, y: ALTO / 2 });
  // manual de marca: fondo líquido. Manchas grandes y muy difuminadas (un tono vecino y luz) que derivan despacio,
  // sin competir con el texto.
  const a = new Caja(g, { w: 1100, h: 1100, r: 550, suave: 260, color: vecino, opacidad: 0.6 });
  const b = new Caja(g, { w: 760, h: 760, r: 380, suave: 220, color: mezcla(c, k.blanco, 0.42), opacidad: 0.55 });
  const d = new Caja(g, { w: 520, h: 520, r: 260, suave: 200, color: vecino, opacidad: 0.4 });
  return (t: number) => {
    const w = t * Math.PI * 2;
    a.en(1420 + Math.cos(w) * 60, 860 + Math.sin(w) * 44);
    b.en(140 + Math.sin(w) * 50, 70 + Math.cos(w) * 40);
    d.en(420 + Math.cos(w + 2) * 40, 900 + Math.sin(w + 2) * 30);
  };
}

/** la pregunta grande y centrada que se arma en escalera, con el micrófono que late a un lado */
function titular(raiz: THREE.Object3D, k: Tok, c: Rgb, lineas: string[]) {
  const g = new THREE.Group();
  raiz.add(g);
  const TAM = 150, ALTO_L = 172, ESC = 90;
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `760 ${TAM}px ${TITULO}`;
  const esp = ctx.measureText(" ").width;
  // una sola palabra ("Recuérdales."): la escalera va letra por letra
  const sueltas = lineas.length === 1 && !lineas[0]!.includes(" ");
  const filas = lineas.map((l) => (sueltas ? [...l] : l.split(" ")));
  const anchos = filas.map((f) => f.map((p) => ctx.measureText(p).width));
  const anchoFila = filas.map((f, i) => anchos[i]!.reduce((a, b) => a + b, 0) + (sueltas ? 0 : esp * (f.length - 1)));
  const n = lineas.length;
  // escalón: la primera línea un poco a la izquierda, la última un poco a la derecha
  const offs = lineas.map((_, i) => (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * ESC));
  const izq = Math.min(...anchoFila.map((w, i) => -w / 2 + offs[i]!));
  const der = Math.max(...anchoFila.map((w, i) => w / 2 + offs[i]!));
  const MIC = 128, HUECO = 46;
  const total = MIC + HUECO + (der - izq);
  const x0 = ANCHO / 2 - total / 2 + MIC + HUECO - izq;
  const y0 = ALTO / 2 - ((n - 1) * ALTO_L) / 2 + 4;
  const unidades: { g: THREE.Group; eco: Etiqueta; x: number; y: number }[] = [];
  filas.forEach((f, i) => {
    let x = x0 + offs[i]! - anchoFila[i]! / 2;
    const y = y0 + i * ALTO_L;
    f.forEach((p, j) => {
      const w = anchos[i]![j]!;
      const ug = new THREE.Group();
      g.add(ug);
      const o = { x: 0, y: 0, tam: TAM, peso: 760, color: k.blanco, alinea: "centro" as const, letra: TITULO };
      const eco = new Etiqueta(ug, p, o);
      new Etiqueta(ug, p, o);
      unidades.push({ g: ug, eco, x: x + w / 2, y });
      x += w + (sueltas ? 0 : esp);
    });
  });
  // micrófono: círculo blanco con el micro del color de la pantalla, ondas que laten mientras "hablas"
  const mx = ANCHO / 2 - total / 2 + MIC / 2;
  const my = y0;
  const ondas = [0, 1].map(() => new Caja(g, { w: MIC, h: MIC, r: 999, borde: 6, color: k.blanco, x: mx, y: my }));
  const mic = new THREE.Group();
  g.add(mic);
  new Caja(mic, { w: MIC, h: MIC, r: MIC / 2, color: k.blanco });
  new Caja(mic, { w: 38, h: 60, r: 19, color: c, y: -12 });
  new Caja(mic, { w: 9, h: 18, r: 4.5, color: c, y: 28 });
  new Caja(mic, { w: 42, h: 9, r: 4.5, color: c, y: 38 });
  const st = sueltas ? 0.05 : Q_PASO;
  // la salida es corta y apretada: todo se va antes de que la respuesta tome la pantalla
  const stSal = Math.min(0.045, 0.15 / unidades.length);
  return (s: number) => {
    unidades.forEach((u, i) => {
      const a = Q_IN + i * st;
      const p = ent(s, a, Q_DUR);
      const q = tramo(s, Q_OUT + i * stSal, Q_OUT + i * stSal + Q_SAL);
      mover(u.g, u.x, u.y, p, q, { dy: 90, rx: -1.0, z: -200, esc: 0.5, rebote: 1.5 });
      u.g.position.y += 110 * backIn(q, 1.2);
      capa(u.g, lim(p * 2.2) * (1 - lim(q * 1.4)));
      // eco: copia más grande y tenue que se encoge sobre la palabra (desenfoque simulado)
      const f = 1 + 0.5 * (1 - expo(p));
      u.eco.mesh.scale.set(u.eco.ancho * f, u.eco.alto * f, 1);
      u.eco.opacidad = p > 0 && p < 1 ? 0.32 * (1 - expo(p)) : 0;
    });
    const pm = ent(s, 0.02, 0.5);
    const qm = tramo(s, Q_OUT - 0.06, Q_OUT + 0.24);
    const late = 1 + 0.05 * Math.sin(s * 11) * (s < Q_OUT ? 1 : 0);
    mover(mic, mx, my, pm, qm, { dy: 0, esc: 0, rebote: 2.2 });
    mic.scale.multiplyScalar(late);
    ondas.forEach((o, i) => {
      const f = (s * 1.5 + i * 0.5) % 1;
      const vivo = s > 0.15 && s < Q_OUT;
      o.opacidad = vivo ? (1 - f) * 0.55 : 0;
      o.tam(MIC + f * 120, MIC + f * 120);
      o.en(mx, my);
    });
  };
}

/** destello ✦ (estrella de 4 puntas) que aparece con rebote, titila y sale con la respuesta */
let geoEstrella: THREE.BufferGeometry | null = null;
function estrella() {
  if (!geoEstrella) {
    const e = new THREE.Shape();
    const k = 0.16;
    e.moveTo(0, -1);
    e.quadraticCurveTo(k, -k, 1, 0);
    e.quadraticCurveTo(k, k, 0, 1);
    e.quadraticCurveTo(-k, k, -1, 0);
    e.quadraticCurveTo(-k, -k, 0, -1);
    geoEstrella = new THREE.ShapeGeometry(e, 10);
  }
  return geoEstrella;
}
function destello(padre: THREE.Object3D, x: number, y: number, tam: number, color: Rgb, a: number, i: number) {
  const g = new THREE.Group();
  padre.add(g);
  new Figura(g, estrella(), color);
  return (s: number) => {
    const p = tramo(s, a, a + 0.55);
    const q = sal(s, i);
    const tw = 1 + 0.12 * Math.sin((s - a) * 6);
    g.position.set(x, -y, 0);
    g.scale.setScalar(Math.max(0.001, tam * back(p, 2.6) * tw * (1 - lim(q))));
    g.rotation.z = 1.2 * (1 - expo(p)) + Math.max(0, s - a) * 0.2;
    capa(g, lim(p * 3) * (1 - lim(q)));
  };
}

/** tarjeta de vidrio (manual de marca): cuerpo translúcido, filo de luz y sombra muy suave;
 *  todo lo que se le agrega vive en sus coordenadas (centro = 0,0) */
function tarjeta(padre: THREE.Object3D, k: Tok, w: number, h: number, color: Rgb = k.blanco) {
  const g = new THREE.Group();
  padre.add(g);
  new Caja(g, { w, h, r: 52, suave: 36, color: k.tinta, opacidad: 0.13, y: 22 });
  new Caja(g, { w, h, r: 52, color, opacidad: 0.86 });
  new Caja(g, { w, h, r: 52, borde: 5, color: k.blanco, opacidad: 0.95 });
  return g;
}

/** palomita que se dibuja: dos trazos con punta redonda (coordenadas del padre) */
function palomita(padre: THREE.Object3D, x: number, y: number, s: number, color: Rgb) {
  const a = new Caja(padre, { w: 1, h: 1, color });
  const b = new Caja(padre, { w: 1, h: 1, color });
  const g = s * 0.17;
  const p0 = [x - s * 0.42, y + s * 0.02], p1 = [x - s * 0.12, y + s * 0.32], p2 = [x + s * 0.42, y - s * 0.28];
  return (p: number) => {
    const pa = lim(p * 2), pb = lim(p * 2 - 1);
    a.opacidad = pa > 0 ? 1 : 0;
    b.opacidad = pb > 0 ? 1 : 0;
    a.segmento(p0[0]!, p0[1]!, p0[0]! + (p1[0]! - p0[0]!) * pa, p0[1]! + (p1[1]! - p0[1]!) * pa, g);
    b.segmento(p1[0]!, p1[1]!, p1[0]! + (p2[0]! - p1[0]!) * pb, p1[1]! + (p2[1]! - p1[1]!) * pb, g);
  };
}

/** texto blanco grande sobre el color (letra de título), centrado en su grupo */
function grande(padre: THREE.Object3D, k: Tok, texto: string, tam: number) {
  const g = new THREE.Group();
  padre.add(g);
  const e = new Etiqueta(g, texto, { x: 0, y: 0, tam, peso: 760, color: k.blanco, alinea: "centro", letra: TITULO });
  return { g, e };
}

/** número protagonista que se arma en escalera de dígitos (cada carácter sube, gira desde atrás y rebota),
 *  centrado en su grupo */
function cifra(padre: THREE.Object3D, k: Tok, texto: string, tam: number) {
  const g = new THREE.Group();
  padre.add(g);
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `780 ${tam}px ${TITULO}`;
  const chars = [...texto];
  const ancho = ctx.measureText(texto).width;
  const piezas = chars.map((ch, i) => {
    const cg = new THREE.Group();
    g.add(cg);
    new Etiqueta(cg, ch, { x: 0, y: 0, tam, peso: 780, color: k.blanco, alinea: "centro", letra: TITULO });
    // centro del carácter = ancho de lo anterior + medio ancho propio (respeta el espaciado real de la letra)
    const x = -ancho / 2 + ctx.measureText(chars.slice(0, i).join("")).width + ctx.measureText(ch).width / 2;
    return { cg, x };
  });
  return {
    g,
    ancho,
    /** a = cuándo entra el primer dígito (s) */
    poner(s: number, a: number) {
      piezas.forEach((p, i) => mover(p.cg, p.x, 0, ent(s, a + i * 0.065, 0.55), 0, { dy: 90, rx: -1.1, z: -200, esc: 0.4, rebote: 1.8 }));
    },
  };
}

type Escena = (raiz: THREE.Object3D, k: Tok, acento: Rgb) => (s: number) => void;

/* 1 · ¿Quién viene hoy? → "4 citas hoy" grande + la lista del día que cae en escalera */
const hoy: Escena = (raiz, k, acento) => {
  const num = cifra(raiz, k, "4", 300);
  const lbl = grande(raiz, k, "citas hoy", 100);
  const card = tarjeta(raiz, k, 860, 620);
  const datos = [
    { h: "10:00", n: "Ana", c: k.azul },
    { h: "11:30", n: "Luis", c: k.verde },
    { h: "1:00", n: "Carlos", c: k.uva },
    { h: "4:00", n: "Memo", c: k.rosa },
  ];
  const filas = datos.map((f, i) => {
    const g = new THREE.Group();
    card.add(g);
    new Caja(g, { w: 58, h: 58, r: 29, color: f.c, x: -345 });
    new Etiqueta(g, f.n, { x: -290, y: 0, tam: 84, peso: 700, color: k.tinta });
    new Etiqueta(g, f.h, { x: 370, y: 0, tam: 84, peso: 620, color: k.suave, alinea: "der" });
    if (i < 3) new Caja(card, { w: 740, h: 4, r: 2, color: k.linea, y: -225 + i * 150 + 75 });
    return { g, y: -225 + i * 150 };
  });
  const brillos = [destello(raiz, 150, 220, 46, acento, R + 0.3, 0), destello(raiz, 500, 270, 30, acento, R + 0.42, 0)];
  return (s) => {
    mover(num.g, 330, 370, ent(s, R, 0.5), sal(s, 0), { dy: 0, esc: 1 });
    num.poner(s, R);
    mover(lbl.g, 330, 590, ent(s, R + 0.12), sal(s, 1), { dy: 60 });
    mover(card, 1060, 450, ent(s, R + 0.06, 0.8), sal(s, 2), { dx: 160, dy: 40, z: -500, ry: -0.8, rx: 0.2, esc: 0.85 });
    filas.forEach((f, i) => mover(f.g, 0, f.y, ent(s, R + 0.38 + i * 0.085, 0.55), 0, { dy: -70, rx: 0.7, esc: 0.8 }));
    brillos.forEach((b) => b(s));
  };
};

/* 2 · ¿Cómo nos fue? → "$8,450" cuenta en rodillos + barras de la semana; el sábado (el mejor) a color pleno */
const SEMANA = [
  { d: "Lun", v: 900 }, { d: "Mar", v: 1100 }, { d: "Mié", v: 950 }, { d: "Jue", v: 1300 },
  { d: "Vie", v: 1500 }, { d: "Sáb", v: 1900 }, { d: "Dom", v: 800 },
];
const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-MX");
const fue: Escena = (raiz, k, acento) => {
  const total = SEMANA.reduce((a, x) => a + x.v, 0);
  const max = Math.max(...SEMANA.map((x) => x.v));
  const mejor = SEMANA.findIndex((x) => x.v === max);
  const num = cifra(raiz, k, pesos(total), 200);
  const lbl = grande(raiz, k, "esta semana", 92);
  const card = tarjeta(raiz, k, 1340, 440);
  const paso = 178, w = 108, base = 120, altoMax = 200, x0 = -3 * paso;
  const claro = mezcla(k.verde, k.blanco, 0.62);
  const barras = SEMANA.map((x, i) => {
    const m = i === mejor;
    const cx = x0 + i * paso;
    return {
      cx, v: x.v,
      barra: new Caja(card, { w, h: 1, r: 26, color: m ? k.verde : claro, x: cx }),
      dia: new Etiqueta(card, x.d, { x: cx, y: base + 50, tam: 76, peso: m ? 760 : 600, color: m ? k.verdeTexto : k.suave, alinea: "centro" }),
    };
  });
  const montoG = new THREE.Group();
  card.add(montoG);
  new Etiqueta(montoG, pesos(max), { x: 0, y: 0, tam: 80, peso: 760, color: k.verdeTexto, alinea: "centro" });
  const yMonto = base - altoMax - 50;
  const brillos = [
    destello(raiz, 800 - num.ancho / 2 - 70, 110, 44, acento, R + 0.45, 0),
    destello(raiz, 800 + num.ancho / 2 + 60, 215, 30, acento, R + 0.55, 0),
    destello(card, barras[mejor]!.cx + 120, yMonto - 30, 30, acento, R + 1.35, 2),
  ];
  return (s) => {
    mover(num.g, 800, 170, ent(s, R, 0.4), sal(s, 0), { dy: 0, esc: 1 });
    num.poner(s, R);
    mover(lbl.g, 800, 318, ent(s, R + 0.12), sal(s, 1), { dy: 50 });
    mover(card, 800, 648, ent(s, R + 0.2, 0.8), sal(s, 2), { dy: 120, z: -400, rx: 0.6, esc: 0.9 });
    barras.forEach((b, i) => {
      const p = back(tramo(s, R + 0.5 + i * 0.07, R + 0.95 + i * 0.07), 1.6);
      const h = Math.max(0, (b.v / max) * altoMax * p);
      b.barra.tam(w, h);
      b.barra.en(b.cx, base - h / 2);
      b.barra.opacidad = h > 1 ? 1 : 0;
      b.dia.opacidad = expo(tramo(s, R + 0.45 + i * 0.07, R + 0.8 + i * 0.07));
    });
    mover(montoG, barras[mejor]!.cx, yMonto, ent(s, R + 1.25, 0.55), 0, { dy: 40, esc: 0.4, rebote: 2 });
    brillos.forEach((b) => b(s));
  };
};

/* 3 · Mueve a Carlos al jueves → la tarjeta de Carlos se levanta del miércoles, vuela en arco (con profundidad)
 * al jueves, aterriza con rebote y abajo: "Listo: jueves 4:00" con su palomita */
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie"];
const mueve: Escena = (raiz, k, acento) => {
  const card = tarjeta(raiz, k, 1420, 470);
  const paso = 270, cx = (i: number) => (i - 2) * paso;
  const DE = 2, A = 3, YP = 55;
  const pistaClara = mezcla(k.uva, k.blanco, 0.9);
  DIAS.forEach((d, i) => {
    new Caja(card, { w: 244, h: 270, r: 30, color: pistaClara, x: cx(i), y: YP });
    if (i !== A) new Etiqueta(card, d, { x: cx(i), y: -160, tam: 80, peso: 640, color: k.suave, alinea: "centro" });
  });
  const jueFuerte = new Caja(card, { w: 244, h: 270, r: 30, color: mezcla(k.uva, k.blanco, 0.66), x: cx(A), y: YP });
  const jueSuave = new Etiqueta(card, "Jue", { x: cx(A), y: -160, tam: 80, peso: 640, color: k.suave, alinea: "centro" });
  const jueFirme = new Etiqueta(card, "Jue", { x: cx(A), y: -160, tam: 80, peso: 780, color: k.uva, alinea: "centro" });
  const hueco = new Caja(card, { w: 262, h: 112, r: 30, borde: 5, color: mezcla(k.uva, k.blanco, 0.45), x: cx(DE), y: YP });
  const ficha = new THREE.Group();
  card.add(ficha);
  const sombra = new Caja(ficha, { w: 262, h: 112, r: 34, suave: 16, color: k.tinta, opacidad: 0.2 });
  new Caja(ficha, { w: 262, h: 112, r: 30, color: k.uva });
  new Etiqueta(ficha, "Carlos", { x: 0, y: 0, tam: 76, peso: 720, color: k.blanco, alinea: "centro" });
  // cierre: palomita + "Listo: jueves 4:00"
  const ok = new THREE.Group();
  raiz.add(ok);
  const texto = new Etiqueta(ok, "Listo: jueves 4:00", { x: 0, y: 0, tam: 104, peso: 760, color: k.blanco, letra: TITULO });
  const D = 104, G = 34, anchoOk = D + G + texto.ancho;
  const circ = new THREE.Group();
  ok.add(circ);
  new Caja(circ, { w: D, h: D, r: D / 2, color: k.blanco });
  const check = palomita(circ, 0, 0, 62, k.uva);
  texto.mesh.position.x = -anchoOk / 2 + D + G + texto.ancho / 2;
  const cxCirc = -anchoOk / 2 + D / 2;
  const brillos = [destello(raiz, 800 + cx(A) + 165, 118, 38, acento, R + 1.4, 0), destello(raiz, 800 + cx(A) - 140, 100, 26, acento, R + 1.5, 0)];
  return (s) => {
    mover(card, 800, 370, ent(s, R, 0.8), sal(s, 0), { dy: 120, z: -500, rx: 0.7, esc: 0.9 });
    const sube = expo(tramo(s, R + 0.55, R + 0.8));
    const via = suave(tramo(s, R + 0.75, R + 1.25));
    const llega = tramo(s, R + 1.22, R + 1.5);
    const x = cx(DE) + (cx(A) - cx(DE)) * via;
    const y = YP - 20 * sube * (1 - llega) - Math.sin(Math.PI * via) * 120;
    const alza = sube * (1 - expo(llega));
    const aplasta = llega > 0 && llega < 1 ? Math.sin(Math.PI * llega) * 0.1 : 0;
    ficha.position.set(x, -y, 160 * alza);
    ficha.rotation.set(-0.25 * Math.sin(Math.PI * via), 0.45 * Math.sin(Math.PI * via), -0.12 * Math.sin(Math.PI * via));
    ficha.scale.set(1 + aplasta, 1 - aplasta, 1);
    sombra.en(0, 10 + 34 * alza);
    sombra.opacidad = 0.14 + 0.16 * alza;
    hueco.opacidad = lim(sube * 2) * (1 - expo(tramo(s, R + 1.35, R + 1.6)));
    const brillo = expo(tramo(s, R + 1.3, R + 1.6));
    jueFuerte.opacidad = brillo;
    jueFirme.opacidad = brillo;
    jueSuave.opacidad = 1 - brillo;
    const po = ent(s, R + 1.5, 0.6);
    mover(ok, 800, 768, po, sal(s, 1), { dy: 60, z: -300, esc: 0.6 });
    circ.position.set(cxCirc, 0, 0);
    circ.scale.setScalar(Math.max(0.001, back(po, 2.4)));
    check(expo(tramo(s, R + 1.7, R + 2.05)));
    texto.mesh.position.x = -anchoOk / 2 + D + G + texto.ancho / 2 + 30 * (1 - expo(po));
    brillos.forEach((b) => b(s));
  };
};

/* 4 · Sube tu lista de precios → la foto entra girando, una línea la lee y la lista se llena en escalera */
const precios: Escena = (raiz, k, acento) => {
  const hoja = tarjeta(raiz, k, 320, 420);
  const renglones = [0, 1, 2, 3, 4].map((i) => {
    const w = i % 2 ? 170 : 230;
    return new Caja(hoja, { w, h: 20, r: 10, color: k.linea, x: -120 + w / 2, y: -140 + i * 70 });
  });
  void renglones;
  const lector = new Caja(hoja, { w: 360, h: 10, r: 5, color: k.rosa });
  const card = tarjeta(raiz, k, 980, 470);
  const filas = [["Corte", "$150"], ["Barba", "$100"], ["Corte + barba", "$220"]].map(([n, pr], i) => {
    const g = new THREE.Group();
    card.add(g);
    const circ = new THREE.Group();
    g.add(circ);
    circ.position.set(-410, 0, 0);
    new Caja(circ, { w: 68, h: 68, r: 34, color: k.rosa });
    const check = palomita(circ, 0, 0, 40, k.blanco);
    new Etiqueta(g, n!, { x: -356, y: 0, tam: 80, peso: 660, color: k.tinta });
    new Etiqueta(g, pr!, { x: 445, y: 0, tam: 84, peso: 760, color: k.rosaTexto, alinea: "der" });
    if (i < 2) new Caja(card, { w: 880, h: 4, r: 2, color: k.linea, y: -150 + i * 150 + 75 });
    return { g, circ, check, y: -150 + i * 150 };
  });
  const frase = grande(raiz, k, "3 servicios listos", 100);
  const brillos = [destello(raiz, 1530, 135, 40, acento, R + 1.2, 1), destello(raiz, 150, 220, 30, acento, R + 0.5, 0)];
  return (s) => {
    mover(hoja, 310, 420, ent(s, R, 0.8), sal(s, 0), { dx: -120, dy: 30, z: -500, ry: 1.0, rz: 0.35, esc: 0.8 });
    hoja.rotation.z -= 0.06;
    const lee = tramo(s, R + 0.45, R + 1.05);
    lector.en(0, -195 + 390 * suave(lee));
    lector.opacidad = lee > 0 && lee < 1 ? 1 : 0;
    mover(card, 1070, 375, ent(s, R + 0.2, 0.8), sal(s, 1), { dx: 160, z: -500, ry: -0.7, esc: 0.9 });
    filas.forEach((f, i) => {
      const a = R + 0.8 + i * 0.14;
      mover(f.g, 0, f.y, ent(s, a, 0.55), 0, { dx: -140, dy: 0, esc: 0.85 });
      f.circ.scale.setScalar(Math.max(0.001, back(ent(s, a + 0.1, 0.45), 2.4)));
      f.check(expo(tramo(s, a + 0.2, a + 0.5)));
    });
    mover(frase.g, 800, 772, ent(s, R + 1.45, 0.6), sal(s, 2), { dy: 60, z: -300, esc: 0.6 });
    brillos.forEach((b) => b(s));
  };
};

/* 5 · Recuérdales → el teléfono entra girando, los avisos caen en escalera, la campana suena: "3 avisos enviados" */
function campana(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-82, 60);
  s.quadraticCurveTo(-62, 40, -62, -10);
  s.quadraticCurveTo(-62, -92, 0, -92);
  s.quadraticCurveTo(62, -92, 62, -10);
  s.quadraticCurveTo(62, 40, 82, 60);
  s.lineTo(-82, 60);
  const g = new THREE.ShapeGeometry(s, 24);
  g.scale(1, -1, 1); // diseño con y hacia abajo
  return g;
}
const recuerda: Escena = (raiz, k, acento) => {
  const tel = tarjeta(raiz, k, 700, 900, k.tinta);
  new Caja(tel, { w: 150, h: 34, r: 17, color: mezcla(k.tinta, k.blanco, 0.16), y: -405 });
  new Etiqueta(tel, "9:41", { x: 0, y: -330, tam: 76, peso: 680, color: k.blanco, alinea: "centro" });
  const avisos = ["Ana · 10:00", "Carlos · 4:00", "Memo · 5:00"].map((a, i) => {
    const g = new THREE.Group();
    tel.add(g);
    new Caja(g, { w: 630, h: 116, r: 36, color: k.blanco });
    new Caja(g, { w: 68, h: 68, r: 34, color: k.ambar, x: -255 });
    new Caja(g, { w: 22, h: 26, r: 10, color: k.blanco, x: -255, y: -3 });
    new Caja(g, { w: 8, h: 8, r: 4, color: k.blanco, x: -255, y: 15 });
    new Etiqueta(g, a, { x: -200, y: 0, tam: 76, peso: 680, color: k.tinta });
    return { g, y: -210 + i * 140 };
  });
  const bell = new THREE.Group();
  raiz.add(bell);
  const cuerpo = new THREE.Group();
  bell.add(cuerpo);
  new Figura(cuerpo, campana(), k.blanco);
  new Caja(cuerpo, { w: 44, h: 44, r: 22, color: k.blanco, y: 86 });
  new Caja(cuerpo, { w: 22, h: 30, r: 11, color: k.blanco, y: -100 });
  const ondas = [0, 1].map(() => new Caja(bell, { w: 200, h: 200, r: 999, borde: 8, color: k.blanco }));
  const l1 = grande(raiz, k, "3 avisos", 128);
  const l2 = grande(raiz, k, "enviados", 112);
  const brillos = [destello(raiz, 1440, 170, 36, acento, R + 0.7, 1), destello(raiz, 1050, 230, 26, acento, R + 0.8, 1)];
  return (s) => {
    mover(tel, 540, 590, ent(s, R, 0.85), sal(s, 0), { dy: 300, z: -400, rx: -0.7, rz: -0.12, esc: 0.9 });
    avisos.forEach((a, i) => mover(a.g, 0, a.y, ent(s, R + 0.45 + i * 0.2, 0.55), 0, { dy: -90, rx: -0.6, esc: 0.7, rebote: 1.8 }));
    mover(bell, 1250, 330, ent(s, R + 0.25, 0.6), sal(s, 1), { dy: 40, esc: 0, rebote: 2 });
    bell.scale.multiplyScalar(0.85);
    const sb = tramo(s, R + 0.45, R + 1.8);
    cuerpo.rotation.z = Math.sin(sb * Math.PI * 9) * 0.32 * (1 - sb) * (sb > 0 ? 1 : 0);
    ondas.forEach((o, i) => {
      const f = (sb * 4 + i * 0.5) % 1;
      o.opacidad = sb > 0 && sb < 1 ? (1 - f) * 0.6 * (1 - sb * 0.5) : 0;
      o.tam(200 + f * 160, 200 + f * 160);
    });
    mover(l1.g, 1250, 575, ent(s, R + 1.05, 0.6), sal(s, 2), { dy: 60, z: -300, esc: 0.6 });
    mover(l2.g, 1250, 705, ent(s, R + 1.15, 0.6), sal(s, 3), { dy: 60, z: -300, esc: 0.6 });
    brillos.forEach((b) => b(s));
  };
};

const ESCENAS: Record<string, Escena> = { hoy, fue, mueve, precios, recuerda };
/** la pregunta partida en líneas para la escalera (si no está aquí, va en una sola línea) */
const LINEAS: Record<string, string[]> = {
  hoy: ["¿Quién viene", "hoy?"],
  fue: ["¿Cómo", "nos fue?"],
  mueve: ["Mueve a Carlos", "al jueves."],
  precios: ["Sube tu lista", "de precios."],
  recuerda: ["Recuérdales."],
};

/** arma un video por pantalla (espera la letra de la marca para que el texto salga con su forma real) */
export async function crearVideos(datos: Pantalla[]): Promise<Video[]> {
  try {
    await Promise.all([
      document.fonts.load(`700 150px "Dosis Variable"`, "¿Quién? $8,450"),
      document.fonts.load(`700 84px "Figtree Variable"`),
      document.fonts.load(`600 76px "Figtree Variable"`),
    ]);
  } catch { /* sin la letra: usa la de respaldo */ }
  const k = tokens();
  const VECINO: Record<Color, keyof Tok> = { verde: "azul", azul: "uva", uva: "rosa", rosa: "uva", miel: "ambar" };
  const videos: Video[] = [];
  for (const d of datos) {
    // una escena por turno: armar las cinco de golpe trababa el scroll (~110 ms seguidos)
    await new Promise((r) => setTimeout(r, 0));
    const { escena, camara } = nuevaEscena();
    const c = k[d.color];
    // destellos de un solo color: ámbar sobre todos los fondos menos el miel (ahí, blanco)
    const acento = d.color === "miel" ? k.blanco : k.ambar;
    const fon = fondo(escena, k, c, k[VECINO[d.color]]);
    const respuesta = new THREE.Group();
    escena.add(respuesta);
    const animar = (ESCENAS[d.id] ?? (() => () => {}))(respuesta, k, acento);
    const pregunta = titular(escena, k, c, LINEAS[d.id] ?? [d.pregunta]);
    videos.push({
      escena,
      camara,
      poner(t: number) {
        const s = t * DURACION;
        fon(t);
        pregunta(s);
        animar(s);
        aplicarCapas(escena);
      },
    });
  }
  return videos;
}
