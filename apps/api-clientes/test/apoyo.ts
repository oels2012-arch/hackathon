/** Apoyo para pruebas: entorno falso, cookies y lectura de .dev.vars (sin imprimir secretos). */
import { readFileSync, existsSync } from 'node:fs';
import { crearApp } from '../src/index';

export const SECRETO_PRUEBA = 'x'.repeat(64);

export function entorno(extra: Partial<Env> = {}): Env {
  return { DATABASE_URL: '', SESSION_SECRET: SECRETO_PRUEBA, DEMO: '0', ORIGENES: '', ...extra };
}

export const app = crearApp();

/** Cookie "nombre=valor" desde Set-Cookie para reenviarla. */
export function cookieDe(res: Response): string {
  const sc = res.headers.get('set-cookie') ?? '';
  return sc.split(';')[0] ?? '';
}

/** DATABASE_URL de apps/api-clientes/.dev.vars (rama dev). null si no hay. */
export function urlDev(): string | null {
  const ruta = new URL('../.dev.vars', import.meta.url);
  if (!existsSync(ruta)) return null;
  const linea = readFileSync(ruta, 'utf8').split('\n').find((l) => l.startsWith('DATABASE_URL='));
  const v = linea?.slice('DATABASE_URL='.length).trim().replace(/^["']|["']$/g, '');
  return v ? v : null;
}

export const GUERO = '10000000-0000-4000-8000-000000000001';
export const LUPITA = '10000000-0000-4000-8000-000000000002';
