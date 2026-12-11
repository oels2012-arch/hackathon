/**
 * Sesión del dueño (R20): cookie firmada con HMAC-SHA256 (SESSION_SECRET) que guarda negocio_id y expiración.
 * HttpOnly, Secure, SameSite=None (las apps viven en subdominios workers.dev distintos; CORS con lista cerrada). Sin cookie válida → 401 NO_AUTORIZADO.
 */
import { createMiddleware } from 'hono/factory';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import type { Context } from 'hono';
import { FalloApi } from './errores';
import type { Entorno } from './tipos';

export const COOKIE_SESION = 'yakedo_sesion';
export const DURACION_SESION_S = 60 * 60 * 12; // 12 horas

function secreto(c: Context<Entorno>): string {
  const s = c.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new FalloApi('INTERNO', { causa: 'SESSION_SECRET falta o es muy corto' });
  return s;
}

/** Valor firmado: "<negocio_id>.<expira_ms>". */
export async function abrirSesion(c: Context<Entorno>, negocioId: string, ahora = Date.now()): Promise<void> {
  const expira = ahora + DURACION_SESION_S * 1000;
  await setSignedCookie(c, COOKIE_SESION, `${negocioId}.${expira}`, secreto(c), {
    httpOnly: true,
    secure: true,
    sameSite: 'None',
    path: '/',
    maxAge: DURACION_SESION_S,
  });
}

export function cerrarSesion(c: Context<Entorno>): void {
  deleteCookie(c, COOKIE_SESION, { path: '/', secure: true });
}

/** Lee y verifica la cookie. Devuelve el negocio_id o null. */
export async function leerSesion(c: Context<Entorno>, ahora = Date.now()): Promise<string | null> {
  const valor = await getSignedCookie(c, secreto(c), COOKIE_SESION);
  if (!valor) return null; // falta o firma inválida (false)
  const punto = valor.lastIndexOf('.');
  if (punto <= 0) return null;
  const negocioId = valor.slice(0, punto);
  const expira = Number(valor.slice(punto + 1));
  if (!Number.isFinite(expira) || expira <= ahora) return null;
  return negocioId;
}

export const requiereSesion = createMiddleware<Entorno>(async (c, next) => {
  const negocioId = await leerSesion(c);
  if (!negocioId) throw new FalloApi('NO_AUTORIZADO');
  c.set('negocioId', negocioId);
  await next();
});
