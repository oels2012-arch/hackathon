/**
 * T-031 · El orbe vuela hasta algo de la pantalla, lo señala y regresa.
 *
 *   await senalar('barra-viernes');          // vuela, señala ~1.6 s y regresa
 *   await volarOrbeA(rect); …; regresarOrbe();
 *   acompanar(elemento, { tinte });          // 12 dic · se pone AL LADO del dato que explica (sin anillo)
 *
 * El destino es el id de un elemento, el elemento o su rectángulo (getBoundingClientRect()).
 * Con "reducir movimiento" no vuela: solo aparece el anillo de señal en el destino (o nada, si va "junto").
 */
export type DestinoVuelo = string | DOMRect | Element;

export interface OpcionesVuelo {
  /** 12 dic · Se coloca al lado del destino (izquierda, derecha o arriba, donde quepa) y no dibuja anillo. */
  junto?: boolean;
  /** Color con el que el orbe "selecciona" lo que explica (el tono de la sección). */
  tinte?: string;
  /** Ponerse arriba del destino (columnas: arriba de su cifra) en vez de a un lado. */
  arriba?: boolean;
  /**
   * 14 dic · Presenta: se hace GRANDE y se para junto a lo que explica, sin tapar la columna de contenido
   * (presentador.ts). `el` = lo que explica (para mirarlo y, si hace falta, recorrer la pantalla).
   */
  presenta?: { columna: DOMRect; el?: Element };
  /** 14 dic · Termina la presentación y regresa al pie (mientras presenta, los demás vuelos se ignoran). */
  suelta?: boolean;
}
export interface PedidoVuelo { rect: DOMRect | null; listo: () => void; opciones?: OpcionesVuelo }
type Oyente = (p: PedidoVuelo) => void;

const oyentes = new Set<Oyente>();

/** El componente Orbe se registra aquí para obedecer los vuelos. */
export function alPedirVuelo(f: Oyente): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

function rectDe(d: DestinoVuelo): DOMRect | null {
  if (d instanceof DOMRect) return d;
  const el = typeof d === 'string' ? document.getElementById(d) : d;
  if (!el) return null;
  if (typeof d === 'string') el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return el.getBoundingClientRect();
}

function pedir(rect: DOMRect | null, opciones?: OpcionesVuelo): Promise<void> {
  if (oyentes.size === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let n = oyentes.size;
    oyentes.forEach((f) => f({ rect, opciones, listo: () => { if (--n <= 0) resolve(); } }));
  });
}

/** Vuela al destino y se queda ahí señalando. Resuelve cuando llegó. */
export function volarOrbeA(destino: DestinoVuelo, opciones?: OpcionesVuelo): Promise<void> {
  const rect = rectDe(destino);
  if (!rect) return Promise.resolve();
  return pedir(rect, opciones);
}

/** 12 dic · Se pone al lado de lo que explica y lo "selecciona" con el color de la sección. */
export function acompanar(destino: DestinoVuelo, tinte?: string, arriba = false): Promise<void> {
  return volarOrbeA(destino, { junto: true, tinte, arriba });
}

/** 14 dic · Presenta `destino` (grande, a un lado de la columna o en la tarima del celular) y lo mira. */
export function presentar(destino: DOMRect, columna: DOMRect, tinte?: string, el?: Element): Promise<void> {
  // Solo para medir en desarrollo: window.__sinPresentar = true apaga al presentador (comparar cuadros).
  if (import.meta.env.DEV && (globalThis as { __sinPresentar?: boolean }).__sinPresentar) return Promise.resolve();
  return pedir(destino, { junto: true, tinte, presenta: { columna, el } });
}

/** 14 dic · Termina de presentar: regresa al pie y vuelve a obedecer los demás vuelos. */
export function dejarDePresentar(): Promise<void> {
  return pedir(null, { suelta: true });
}

/** Regresa a su lugar. */
export function regresarOrbe(): Promise<void> {
  return pedir(null);
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Vuela, señala un rato y regresa. */
export async function senalar(destino: DestinoVuelo, ms = 1600): Promise<void> {
  await volarOrbeA(destino);
  await espera(ms);
  await regresarOrbe();
}

/**
 * Dónde se para el orbe (centro, en px de la pantalla) para quedar AL LADO de `r` sin taparlo.
 * Prefiere la izquierda; si no cabe, la derecha; si tampoco, arriba (pegado a la esquina de inicio).
 * Pura: la prueba test/orbe-junto.test.ts.
 */
export function puntoJunto(r: { left: number; top: number; width: number; height: number }, lado: number, pantalla: { w: number; h: number }, hueco = 10, arriba = false): { x: number; y: number; lado?: number } {
  const medio = lado / 2;
  const cy = r.top + r.height / 2;
  const dentroY = (y: number) => Math.min(pantalla.h - medio, Math.max(medio, y));
  const dentroX = (x: number) => Math.min(pantalla.w - medio, Math.max(medio, x));
  // Elementos angostos (una columna): arriba de ellos, centrado.
  if (arriba || r.width < lado * 1.2) return { x: dentroX(r.left + r.width / 2), y: dentroY(r.top - hueco - medio) };
  // A la izquierda (en celular el hueco se achica hasta 4 px para que quepa sin tapar).
  if (r.left - 4 - lado >= 0) return { x: r.left - Math.min(hueco, r.left - lado) - medio, y: dentroY(cy) };
  if (r.left + r.width + hueco + lado <= pantalla.w) return { x: r.left + r.width + hueco + medio, y: dentroY(cy) };
  // Celular con el dato a todo lo ancho: se hace más chico y se mete en el margen izquierdo, a la altura del dato.
  const chico = r.left - 4;
  if (chico >= 24) return { x: chico / 2, y: dentroY(cy), lado: chico };
  return { x: dentroX(r.left + medio * 0.6), y: dentroY(r.top - hueco - medio) };
}
