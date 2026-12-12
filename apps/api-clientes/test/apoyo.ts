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

/**
 * ¿Este evento del puerto AvisoInterno lo dejaría pasar el emisor REAL hacia api-interna? (contrato `.strict()` de
 * shared/avisos.ts: un campo de más —un teléfono, un rastreo— y el aviso no se manda). El simulado en memoria no valida.
 */
export async function pasaContrato(e: import('../src/base').EventoInterno): Promise<boolean> {
  const { EmisorAviso } = await import('../src/base/aviso');
  let enviado = false;
  const emisor = new EmisorAviso({
    secreto: 'secreto-de-prueba-solo-para-el-contrato-0123', reloj: { ahora: () => new Date() }, registrar: () => {},
    transporte: async () => { enviado = true; return { status: 200 }; },
  });
  await emisor.avisar(e);
  return enviado;
}
