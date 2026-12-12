// Los cinco mini videos del carril, armados con piezas vivas de Three.js (videos-motor.ts). v8 (Eddy): más minimalistas,
// colores vivos de la paleta, entradas suaves y escalonadas, bucle continuo con salida limpia y regreso sin brinco.
// Letra: nada por debajo de 76 unidades (≈16 px con la pantalla del centro a 390 px de ancho).
// Bucle de cada video (t ∈ [0,1), DURACION s): 0–0.2 la pregunta se escribe · 0.22–0.75 el panel se arma ·
// 0.75–0.86 quieto · 0.86–0.97 todo sale hacia arriba, escalonado · 0.97–1 fondo solo → vuelve a empezar.
import * as THREE from "three";
import {
  Caja, Etiqueta, Figura, Rodillo, capa, aplicarCapas, mezcla, nuevaEscena, rgb, lim, tramo, sale, suave, rebota,
  ANCHO, ALTO, type Rgb, type Video,
} from "./videos-motor";

export const DURACION = 5.4;
/** cuadro quieto (reduced motion, sin animar): todo armado, antes de la salida */
export const QUIETO = 0.8;

type Color = "verde" | "azul" | "uva" | "rosa" | "miel";
export interface Pantalla { id: string; pregunta: string; color: Color }

interface Tok {
  tinta: Rgb; suave: Rgb; blanco: Rgb; verde: Rgb; azul: Rgb; uva: Rgb; rosa: Rgb; miel: Rgb; ambar: Rgb;
  verdeTexto: Rgb; azulTexto: Rgb; uvaTexto: Rgb; rosaTexto: Rgb; mielTexto: Rgb;
}
function tokens(): Tok {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, d: string) => rgb(/^#/.test(cs.getPropertyValue(n).trim()) ? cs.getPropertyValue(n) : d);
  const tinta = v("--tinta", "#092727");
  const blanco = v("--blanco", "#fcfefd");
  return {
    tinta, blanco,
    suave: mezcla(tinta, blanco, 0.42),
    verde: v("--verde", "#01a66e"), azul: v("--azul", "#0e82b5"), uva: v("--uva", "#6558b2"),
    rosa: v("--rosa", "#d45b90"), miel: v("--miel", "#ab731d"), ambar: v("--ambar", "#f5b62e"),
    verdeTexto: v("--verde-texto", "#00774c"), azulTexto: v("--azul-texto", "#0a6b96"), uvaTexto: v("--uva", "#6558b2"),
    rosaTexto: v("--rosa-texto", "#b03f73"), mielTexto: v("--miel-texto", "#8c5c14"),
  };
}

/** salida escalonada de capas: la capa i se va hacia arriba y se desvanece */
const salida = (t: number, i: number) => sale(tramo(t, 0.86 + i * 0.022, 0.94 + i * 0.022));
const salir = (g: THREE.Object3D, t: number, i: number) => {
  const s = salida(t, i);
  capa(g, 1 - s, 60 * s);
};

/** fondo + micrófono + la pregunta que se escribe sola. Devuelve la capa de la cabeza y su animación. */
function cabeza(raiz: THREE.Object3D, k: Tok, c: Rgb, pregunta: string) {
  const fondo = new THREE.Group();
  raiz.add(fondo);
  new Caja(fondo, { w: ANCHO, h: ALTO, color: mezcla(c, k.blanco, 0.93), x: ANCHO / 2, y: ALTO / 2 });
  // un círculo grande del color que respira despacio (vida de fondo, nunca detrás del texto)
  const globo = new Caja(fondo, { w: 760, h: 760, r: 380, color: mezcla(c, k.blanco, 0.8), x: ANCHO - 60, y: ALTO + 120 });
  const g = new THREE.Group();
  raiz.add(g);
  const ondas = [0, 1].map(() => new Caja(g, { w: 120, h: 120, r: 999, borde: 7, color: c, x: 130, y: 130 }));
  const mic = new THREE.Group();
  g.add(mic);
  mic.position.set(130, -130, 0);
  new Caja(mic, { w: 120, h: 120, r: 60, color: c });
  new Caja(mic, { w: 34, h: 56, r: 17, color: k.blanco, y: -10 });
  new Caja(mic, { w: 8, h: 18, r: 4, color: k.blanco, y: 28 });
  new Caja(mic, { w: 38, h: 8, r: 4, color: k.blanco, y: 38 });
  const texto = new Etiqueta(g, pregunta, { x: 230, y: 134, tam: 84, peso: 720, color: k.tinta });
  const cursor = new Caja(g, { w: 7, h: 76, r: 3.5, color: c, y: 134 });
  return {
    g,
    poner(t: number) {
      const r = 1 + Math.sin(t * Math.PI * 2) * 0.04;
      globo.tam(760 * r, 760 * r);
      const pm = rebota(tramo(t, 0, 0.07));
      mic.scale.setScalar(Math.max(0.001, pm));
      const habla = t < 0.24;
      ondas.forEach((o, i) => {
        const f = (t * 7 + i * 0.5) % 1;
        o.opacidad = habla ? (1 - f) * 0.55 * lim(pm) : 0;
        const d = 120 + f * 90;
        o.tam(d, d);
      });
      const p = suave(tramo(t, 0.04, 0.2));
      const xc = texto.escribe(p);
      cursor.en(xc + 8, 134);
      cursor.opacidad = p > 0 && p < 1 ? 1 : 0;
      salir(g, t, 3);
    },
  };
}

/** palomita que se dibuja: dos trazos con punta redonda */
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

/* 1 · ¿Quién viene hoy? → la agenda del día: cada cita es una barra de color con el nombre adentro */
function hoy(raiz: THREE.Object3D, k: Tok) {
  const filas = [
    { h: "10:00", n: "Ana", c: k.azul, w: 0.68 },
    { h: "11:30", n: "Luis", c: k.verde, w: 0.46 },
    { h: "1:00", n: "Carlos", c: k.uva, w: 0.92 },
    { h: "4:00", n: "Memo", c: k.rosa, w: 0.58 },
  ];
  const capas = filas.map((f, i) => {
    const g = new THREE.Group();
    raiz.add(g);
    const y = 330 + i * 140;
    const hora = new Etiqueta(g, f.h, { x: 330, y, tam: 76, peso: 640, color: k.suave, alinea: "der" });
    const barra = new Caja(g, { w: 1, h: 96, r: 48, color: f.c, y });
    const nombre = new Etiqueta(g, f.n, { x: 430, y, tam: 76, peso: 720, color: k.blanco });
    const largo = 1120 * f.w;
    return {
      g,
      poner(t: number) {
        const a = 0.24 + i * 0.075;
        const p = sale(tramo(t, a, a + 0.2));
        hora.opacidad = p;
        hora.mesh.position.x = 330 - hora.ancho / 2 - 30 * (1 - p);
        const pb = suave(tramo(t, a + 0.02, a + 0.24));
        const w = 96 + (largo - 96) * pb;
        barra.tam(w * lim(p * 3), 96);
        barra.en(380 + (w * lim(p * 3)) / 2, y);
        nombre.opacidad = sale(tramo(t, a + 0.12, a + 0.26));
        nombre.mesh.position.x = 420 + nombre.ancho / 2 + 20 * (1 - nombre.u.uOpacidad!.value);
        salir(g, t, i * 0.5);
      },
    };
  });
  return (t: number) => capas.forEach((c) => c.poner(t));
}

/* 2 · ¿Cómo nos fue? → el total cuenta con rodillos y abajo una barra por día; el sábado (el mejor) a color pleno */
const SEMANA = [
  { d: "Lun", v: 900 }, { d: "Mar", v: 1100 }, { d: "Mié", v: 950 }, { d: "Jue", v: 1300 },
  { d: "Vie", v: 1500 }, { d: "Sáb", v: 1900 }, { d: "Dom", v: 800 },
];
const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-MX");
function fue(raiz: THREE.Object3D, k: Tok) {
  const total = SEMANA.reduce((a, x) => a + x.v, 0);
  const max = Math.max(...SEMANA.map((x) => x.v));
  const mejor = SEMANA.findIndex((x) => x.v === max);
  const arriba = new THREE.Group();
  raiz.add(arriba);
  const cifra = new Rodillo(arriba, pesos(total), { x: 150, y: 330, tam: 168, peso: 760, color: k.tinta });
  const semana = new Etiqueta(arriba, "esta semana", { x: 150 + cifra.ancho + 34, y: 350, tam: 76, peso: 600, color: k.suave });
  const abajo = new THREE.Group();
  raiz.add(abajo);
  const base = 780, altoMax = 260, paso = 186, w = 120, x0 = 150 + (1300 - paso * 6 - w) / 2 + w / 2;
  const claro = mezcla(k.verde, k.blanco, 0.6);
  const barras = SEMANA.map((x, i) => {
    const esMejor = i === mejor;
    const cx = x0 + i * paso;
    return {
      cx, esMejor, v: x.v,
      barra: new Caja(abajo, { w, h: 1, r: 28, color: esMejor ? k.verde : claro, x: cx }),
      dia: new Etiqueta(abajo, x.d, { x: cx, y: base + 58, tam: 76, peso: esMejor ? 760 : 600, color: esMejor ? k.verdeTexto : k.suave, alinea: "centro" }),
    };
  });
  const monto = new Etiqueta(abajo, pesos(max), { x: barras[mejor]!.cx, y: base - altoMax - 56, tam: 76, peso: 760, color: k.verdeTexto, alinea: "centro" });
  return (t: number) => {
    const pc = tramo(t, 0.22, 0.66);
    cifra.gira(pc);
    capa(cifra.grupo, sale(lim(pc * 5)));
    semana.opacidad = sale(tramo(t, 0.5, 0.64));
    barras.forEach((b, i) => {
      const p = rebota(tramo(t, 0.3 + i * 0.045, 0.56 + i * 0.045));
      const h = Math.max(0, (b.v / max) * altoMax * p);
      b.barra.tam(w, h);
      b.barra.en(b.cx, base - h / 2);
      b.barra.opacidad = h > 1 ? 1 : 0;
      b.dia.opacidad = sale(tramo(t, 0.28 + i * 0.045, 0.4 + i * 0.045));
    });
    const pm = rebota(tramo(t, 0.68, 0.8));
    monto.opacidad = lim(pm * 2);
    monto.mesh.scale.set(monto.ancho * (0.7 + 0.3 * pm), monto.alto * (0.7 + 0.3 * pm), 1);
    monto.mesh.position.y = -(base - altoMax - 56 + 20 * (1 - pm));
    salir(abajo, t, 0);
    salir(arriba, t, 1);
  };
}

/* 3 · Mueve a Carlos al jueves → la tarjeta de Carlos se levanta del miércoles, viaja en arco al jueves y aterriza */
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie"];
function mueve(raiz: THREE.Object3D, k: Tok) {
  const paso = 260, x0 = 150 + paso / 2;
  const cx = (i: number) => x0 + i * paso;
  const DE = 2, A = 3;
  const sem = new THREE.Group();
  raiz.add(sem);
  const claro = mezcla(k.uva, k.blanco, 0.88);
  const cols = DIAS.map((d, i) => ({
    pista: new Caja(sem, { w: 210, h: 330, r: 34, color: claro, x: cx(i), y: 560 }),
    dia: new Etiqueta(sem, d, { x: cx(i), y: 300, tam: 80, peso: 640, color: k.suave, alinea: "centro" }),
  }));
  const jueFuerte = new Caja(sem, { w: 210, h: 330, r: 34, color: mezcla(k.uva, k.blanco, 0.62), x: cx(A), y: 560 });
  const jueTexto = new Etiqueta(sem, "Jue", { x: cx(A), y: 300, tam: 80, peso: 760, color: k.uvaTexto, alinea: "centro" });
  const hueco = new Caja(sem, { w: 270, h: 124, r: 34, borde: 5, color: mezcla(k.uva, k.blanco, 0.45), x: cx(DE), y: 560 });
  // la tarjeta (sombra suave + tarjeta + nombre) en su propio grupo para levantarla, girarla y aplastarla
  const tarjeta = new THREE.Group();
  sem.add(tarjeta);
  const sombra = new Caja(tarjeta, { w: 270, h: 124, r: 40, suave: 18, color: k.tinta, opacidad: 0.18 });
  new Caja(tarjeta, { w: 270, h: 124, r: 34, color: k.uva });
  new Etiqueta(tarjeta, "Carlos", { x: 0, y: 0, tam: 76, peso: 720, color: k.blanco, alinea: "centro" });
  const ok = new THREE.Group();
  raiz.add(ok);
  const okC = new Caja(ok, { w: 84, h: 84, r: 42, color: k.uva, x: 0, y: 0 });
  const okP = palomita(ok, 0, 0, 52, k.blanco);
  const okT = new Etiqueta(ok, "Listo: jueves 4:00", { x: 70, y: 0, tam: 78, peso: 720, color: k.tinta });
  ok.position.set(800 - (70 + okT.ancho) / 2 + 0, -812, 0);
  return (t: number) => {
    cols.forEach((c, i) => {
      const p = sale(tramo(t, 0.2 + i * 0.03, 0.36 + i * 0.03));
      c.pista.opacidad = p;
      c.pista.tam(210, 330 * (0.6 + 0.4 * p));
      c.dia.opacidad = p;
    });
    const sube = sale(tramo(t, 0.3, 0.38));
    const via = suave(tramo(t, 0.38, 0.6));
    const llega = tramo(t, 0.6, 0.7);
    const brillo = sale(tramo(t, 0.62, 0.74));
    jueFuerte.opacidad = brillo;
    jueTexto.opacidad = brillo;
    cols[A]!.dia.opacidad = Math.min(cols[A]!.dia.u.uOpacidad!.value, 1 - brillo);
    hueco.opacidad = lim(sube * 2) * (1 - sale(tramo(t, 0.66, 0.76)));
    const pt = sale(tramo(t, 0.22, 0.3));
    const x = cx(DE) + (cx(A) - cx(DE)) * via;
    const y = 560 - 26 * sube * (1 - llega) - Math.sin(Math.PI * via) * 150;
    const alza = sube * (1 - sale(llega));
    const aplasta = llega > 0 && llega < 1 ? Math.sin(Math.PI * llega) * 0.08 : 0;
    tarjeta.position.set(x, -y, 0);
    tarjeta.rotation.z = Math.sin(Math.PI * via) * 0.09;
    const e = (0.6 + 0.4 * rebota(pt)) * (1 + 0.08 * alza);
    tarjeta.scale.set(e * (1 + aplasta), e * (1 - aplasta), 1);
    capa(tarjeta, lim(pt * 3));
    sombra.en(0, 10 + 30 * alza);
    sombra.opacidad = 0.12 + 0.16 * alza;
    const po = tramo(t, 0.72, 0.84);
    const so = 1 - salida(t, 1);
    capa(ok, lim(po * 3) * so);
    ok.position.y = -812 + 60 * (1 - so);
    okC.mesh.scale.setScalar(Math.max(0.001, rebota(po)) * 90);
    okP(sale(tramo(t, 0.75, 0.86)));
    okT.mesh.position.x = 70 + okT.ancho / 2 + 24 * (1 - sale(po));
    salir(sem, t, 0);
  };
}

/* 4 · Sube tu lista de precios → la foto se lee (una línea la recorre) y la lista se llena con su precio */
function precios(raiz: THREE.Object3D, k: Tok) {
  const foto = new THREE.Group();
  raiz.add(foto);
  const hoja = new THREE.Group();
  foto.add(hoja);
  new Caja(hoja, { w: 340, h: 440, r: 30, suave: 22, color: k.tinta, opacidad: 0.16, y: 16 });
  new Caja(hoja, { w: 340, h: 440, r: 26, color: k.blanco });
  const renglones = [0, 1, 2, 3, 4].map((i) => new Caja(hoja, { w: 1, h: 20, r: 10, color: mezcla(k.tinta, k.blanco, 0.86) , y: -150 + i * 74 }));
  const lector = new Caja(hoja, { w: 380, h: 10, r: 5, color: k.rosa });
  const lista = new THREE.Group();
  raiz.add(lista);
  const filas = [["Corte", "$150"], ["Barba", "$100"], ["Corte + barba", "$220"]].map(([n, pr], i) => {
    const y = 390 + i * 150;
    const circ = new Caja(lista, { w: 76, h: 76, r: 38, color: k.rosa, x: 640, y });
    return {
      circ,
      check: palomita(lista, 640, y, 46, k.blanco),
      nombre: new Etiqueta(lista, n!, { x: 706, y, tam: 76, peso: 640, color: k.tinta }),
      precio: new Etiqueta(lista, pr!, { x: 1490, y, tam: 82, peso: 760, color: k.rosaTexto, alinea: "der" }),
      y,
    };
  });
  return (t: number) => {
    const pf = sale(tramo(t, 0.2, 0.36));
    hoja.position.set(330 - 140 * (1 - pf), -560, 0);
    hoja.rotation.z = 0.08 + 0.12 * (1 - pf);
    capa(hoja, pf);
    renglones.forEach((r, i) => {
      const w = i % 2 ? 190 : 250;
      r.tam(w, 20);
      r.en(-125 + w / 2, -150 + i * 74);
    });
    const lee = tramo(t, 0.3, 0.52);
    lector.en(0, -230 + 460 * suave(lee));
    lector.opacidad = lee > 0 && lee < 1 ? 1 : 0;
    filas.forEach((f, i) => {
      const a = 0.4 + i * 0.09;
      const p = tramo(t, a, a + 0.18);
      f.circ.mesh.scale.setScalar(Math.max(0.001, rebota(p)) * 82);
      f.check(sale(tramo(t, a + 0.05, a + 0.17)));
      f.nombre.opacidad = sale(p);
      f.nombre.mesh.position.x = 706 + f.nombre.ancho / 2 + 40 * (1 - sale(p));
      const pp = rebota(tramo(t, a + 0.08, a + 0.24));
      f.precio.opacidad = lim(pp * 2);
      f.precio.mesh.position.y = -(f.y + 26 * (1 - lim(pp)));
    });
    salir(lista, t, 0);
    salir(foto, t, 1);
  };
}

/* 5 · Recuérdales → los avisos caen en el teléfono, uno tras otro, y la campana suena */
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
function recuerda(raiz: THREE.Object3D, k: Tok) {
  const telRaiz = new THREE.Group();
  raiz.add(telRaiz);
  const tel = new THREE.Group();
  telRaiz.add(tel);
  new Caja(tel, { w: 780, h: 800, r: 84, suave: 26, color: k.tinta, opacidad: 0.2, x: 760, y: 690 });
  new Caja(tel, { w: 780, h: 800, r: 80, color: k.tinta, x: 760, y: 680 });
  new Etiqueta(tel, "9:41", { x: 760, y: 360, tam: 80, peso: 680, color: k.blanco, alinea: "centro" });
  const avisos = ["Ana · 10:00", "Carlos · 4:00", "Memo · 5:00"].map((a, i) => {
    const g = new THREE.Group();
    tel.add(g);
    const y = 490 + i * 132;
    g.position.set(760, -y, 0);
    new Caja(g, { w: 690, h: 112, r: 40, color: k.blanco });
    new Caja(g, { w: 72, h: 72, r: 36, color: k.ambar, x: -345 + 64 });
    new Caja(g, { w: 22, h: 26, r: 10, color: k.blanco, x: -281, y: -2 });
    new Caja(g, { w: 8, h: 8, r: 4, color: k.blanco, x: -281, y: 16 });
    new Etiqueta(g, a, { x: -345 + 120, y: 0, tam: 76, peso: 640, color: k.tinta });
    return { g, y };
  });
  const bellRaiz = new THREE.Group();
  raiz.add(bellRaiz);
  const bell = new THREE.Group();
  bellRaiz.add(bell);
  bell.position.set(1360, -440, 0);
  const cuerpo = new THREE.Group();
  bell.add(cuerpo);
  new Figura(cuerpo, campana(), k.ambar);
  new Caja(cuerpo, { w: 44, h: 44, r: 22, color: k.ambar, y: 86 });
  new Caja(cuerpo, { w: 22, h: 30, r: 11, color: k.ambar, y: -100 });
  const ondas = [0, 1].map(() => new Caja(bell, { w: 200, h: 200, r: 999, borde: 8, color: k.ambar }));
  return (t: number) => {
    const pt = sale(tramo(t, 0.18, 0.34));
    tel.position.y = -140 * (1 - pt);
    capa(tel, pt);
    avisos.forEach((a, i) => {
      const s0 = 0.32 + i * 0.12;
      const p = tramo(t, s0, s0 + 0.16);
      const e = rebota(p);
      a.g.scale.setScalar(Math.max(0.001, 0.7 + 0.3 * e));
      a.g.position.y = -(a.y - 50 * (1 - sale(p)));
      capa(a.g, lim(p * 2.5));
    });
    const sb = tramo(t, 0.32, 0.8);
    cuerpo.rotation.z = Math.sin(sb * Math.PI * 9) * 0.32 * (1 - sb) * (sb > 0 ? 1 : 0);
    const pb = rebota(tramo(t, 0.24, 0.36));
    bell.scale.setScalar(Math.max(0.001, pb));
    ondas.forEach((o, i) => {
      const f = (sb * 4 + i * 0.5) % 1;
      o.opacidad = sb > 0 && sb < 1 ? (1 - f) * 0.6 * (1 - sb * 0.5) : 0;
      o.tam(200 + f * 160, 200 + f * 160);
    });
    salir(telRaiz, t, 0);
    salir(bellRaiz, t, 1);
  };
}

const ESCENAS: Record<string, (raiz: THREE.Object3D, k: Tok) => (t: number) => void> = { hoy, fue, mueve, precios, recuerda };

/** arma un video por pantalla (espera la letra de la marca para que el texto salga con su forma real) */
export async function crearVideos(datos: Pantalla[]): Promise<Video[]> {
  try {
    await Promise.all([
      document.fonts.load(`720 84px "Geist Variable"`),
      document.fonts.load(`600 76px "Geist Variable"`),
    ]);
  } catch { /* sin la letra: usa la de respaldo */ }
  const k = tokens();
  return datos.map((d) => {
    const { escena, camara } = nuevaEscena();
    const c = k[d.color];
    const cab = cabeza(escena, k, c, d.pregunta);
    const cuerpo = new THREE.Group();
    escena.add(cuerpo);
    const animar = (ESCENAS[d.id] ?? (() => () => {}))(cuerpo, k);
    return {
      escena,
      camara,
      poner(t: number) {
        cab.poner(t);
        animar(t);
        aplicarCapas(escena);
      },
    };
  });
}
