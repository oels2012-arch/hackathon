/**
 * Cliente de la pantalla. En `npm run dev` (y solo ahí) usa datos de ejemplo salvo VITE_DATOS=api:
 * el import dinámico queda detrás de `import.meta.env.DEV`, así el build de producción no los incluye.
 * La sesión es una cookie de api-interna: todo va con `credentials: 'include'`.
 */
import { crearCliente, type Transporte } from './cliente';

export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

const transporteApi: Transporte = async (metodo, ruta) => {
  if (!API_URL) throw new Error('Falta VITE_API_URL');
  const r = await fetch(`${API_URL}${ruta}`, {
    method: metodo,
    credentials: 'include',
    headers: metodo === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
    body: metodo === 'POST' ? '{}' : undefined,
  });
  let json: unknown = null;
  try { json = await r.json(); } catch { /* sin cuerpo */ }
  return { estado: r.status, json };
};

/** true cuando la pantalla corre con datos de ejemplo (solo en desarrollo). */
export const modoEjemplo = import.meta.env.DEV && import.meta.env.VITE_DATOS !== 'api';

let transporte: Promise<Transporte> | null = null;
function elegirTransporte(): Promise<Transporte> {
  if (!transporte) {
    transporte = import.meta.env.DEV && import.meta.env.VITE_DATOS !== 'api'
      ? import('./ejemplo').then((m) => m.transporteEjemplo)
      : Promise.resolve(transporteApi);
  }
  return transporte;
}

export const api = crearCliente(elegirTransporte);
