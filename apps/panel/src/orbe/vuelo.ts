/**
 * T-031 · El orbe vuela hasta algo de la pantalla, lo señala y regresa.
 *
 *   await senalar('barra-viernes');          // vuela, señala ~1.6 s y regresa
 *   await volarOrbeA(rect); …; regresarOrbe();
 *
 * El destino es el id de un elemento o su rectángulo (getBoundingClientRect()).
 * Con "reducir movimiento" no vuela: solo aparece el anillo de señal en el destino.
 */
export type DestinoVuelo = string | DOMRect;

export interface PedidoVuelo { rect: DOMRect | null; listo: () => void }
type Oyente = (p: PedidoVuelo) => void;

const oyentes = new Set<Oyente>();

/** El componente Orbe se registra aquí para obedecer los vuelos. */
export function alPedirVuelo(f: Oyente): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

function rectDe(d: DestinoVuelo): DOMRect | null {
  if (typeof d !== 'string') return d;
  const el = document.getElementById(d);
  if (!el) return null;
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return el.getBoundingClientRect();
}

function pedir(rect: DOMRect | null): Promise<void> {
  if (oyentes.size === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let n = oyentes.size;
    oyentes.forEach((f) => f({ rect, listo: () => { if (--n <= 0) resolve(); } }));
  });
}

/** Vuela al destino y se queda ahí señalando. Resuelve cuando llegó. */
export function volarOrbeA(destino: DestinoVuelo): Promise<void> {
  const rect = rectDe(destino);
  if (!rect) return Promise.resolve();
  return pedir(rect);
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
