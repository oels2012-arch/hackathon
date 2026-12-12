/**
 * Cómo habla la pantalla con api-clientes. Solo rutas que existen en apps/shared/src/rutas.ts:
 *   GET  /negocios/:slug                      (negocioPublico)
 *   GET  /negocios/:slug/disponibilidad       (disponibilidad)
 *   POST /negocios/:slug/citas                (crearCita)
 *   GET  /citas/cancelar/:token               (verCitaConLiga)
 *   POST /citas/cancelar/:token               (cancelarCitaConLiga)
 * Toda respuesta se valida con los esquemas zod de @deskathon/shared antes de pintarse.
 * En `npm run dev` (y solo ahí) se usan datos de ejemplo salvo VITE_DATOS=api. El build nunca los incluye.
 */
import {
  CitaCanceladaEsquema, CitaCreadaEsquema, CitaPublicaEsquema, DisponibilidadEsquema, ErrorApiEsquema, NegocioPublicoEsquema,
  type CitaCancelada, type CitaCreada, type CitaPublica, type CrearCitaEntrada, type Disponibilidad, type NegocioPublico,
} from '@deskathon/shared';
import type { z } from 'zod';

const API_PUBLICADA = 'https://deskathon-api-clientes.deskathon-clientes.workers.dev';
export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? API_PUBLICADA).replace(/\/$/, '');

/** Error que la pantalla sabe pintar. `estado` 0 = sin red. */
export class FalloReserva extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
    readonly campos: { campo: string; mensaje: string }[] = [],
  ) {
    super(mensaje);
  }
  get sinRed() { return this.estado === 0; }
}

/** Transporte: devuelve estado + JSON crudo. El de ejemplo imita al de verdad (mismas formas). */
export type Transporte = (metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown) => Promise<{ estado: number; json: unknown }>;

const transporteApi: Transporte = async (metodo, ruta, cuerpo) => {
  const r = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    // El candado CSRF exige JSON en todo POST (aunque no lleve datos).
    headers: metodo === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
    body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
  });
  let json: unknown = null;
  try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { estado: r.status, json };
};

let transporte: Promise<Transporte> | null = null;
function elegirTransporte(): Promise<Transporte> {
  if (!transporte) {
    transporte = import.meta.env.DEV && import.meta.env.VITE_DATOS !== 'api'
      ? import('./ejemplo').then((m) => m.transporteEjemplo)
      : Promise.resolve(transporteApi);
  }
  return transporte;
}
/** true cuando la pantalla corre con datos de ejemplo (solo en desarrollo). */
export const modoEjemplo = import.meta.env.DEV && import.meta.env.VITE_DATOS !== 'api';

async function pedir<T>(esquema: z.ZodType<T>, metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown): Promise<T> {
  const t = await elegirTransporte();
  let res: { estado: number; json: unknown };
  try {
    res = await t(metodo, ruta, cuerpo);
  } catch {
    throw new FalloReserva(0, 'SIN_RED', 'No hay conexión. Revisa tu internet e intenta de nuevo.');
  }
  if (res.estado >= 200 && res.estado < 300) {
    const ok = esquema.safeParse(res.json);
    if (ok.success) return ok.data;
    throw new FalloReserva(500, 'RESPUESTA_RARA', 'Algo salió mal de nuestro lado. Intenta en un momento.');
  }
  const err = ErrorApiEsquema.safeParse(res.json);
  if (err.success) throw new FalloReserva(res.estado, err.data.error.codigo, err.data.error.mensaje, err.data.error.campos);
  throw new FalloReserva(res.estado, 'INTERNO', 'Algo salió mal de nuestro lado. Intenta en un momento.');
}

const seg = encodeURIComponent;

export const api = {
  negocio: (slug: string): Promise<NegocioPublico> => pedir(NegocioPublicoEsquema, 'GET', `/negocios/${seg(slug)}`),
  disponibilidad: (slug: string, q: { servicio: string; fecha: string; persona: string }): Promise<Disponibilidad> =>
    pedir(DisponibilidadEsquema, 'GET', `/negocios/${seg(slug)}/disponibilidad?${new URLSearchParams(q)}`),
  crearCita: (slug: string, e: CrearCitaEntrada): Promise<CitaCreada> =>
    pedir(CitaCreadaEsquema, 'POST', `/negocios/${seg(slug)}/citas`, e),
  verCita: (token: string): Promise<CitaPublica> => pedir(CitaPublicaEsquema, 'GET', `/citas/cancelar/${seg(token)}`),
  cancelar: (token: string): Promise<CitaCancelada> => pedir(CitaCanceladaEsquema, 'POST', `/citas/cancelar/${seg(token)}`),
};
