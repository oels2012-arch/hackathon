/**
 * Sesión del equipo interno: cookie firmada con HMAC (SESSION_SECRET_INTERNO), nombre propio y valor `interno.<expira>`.
 * Una sesión de dueño de negocio (`<uuid>.<expira>`, otro secreto y otro nombre) nunca sirve aquí.
 */
import { createMiddleware } from 'hono/factory';
import { getSignedCookie, setSignedCookie } from 'hono/cookie';
import { FalloApi } from './errores';
import type { Ctx, Entorno } from './tipos';

export const NOMBRE_COOKIE = 'dk_interno';
export const ROL_INTERNO = 'interno';
export const DURACION_SESION_MS = 12 * 60 * 60 * 1000;

function secreto(c: Ctx): string {
  const s = c.env?.SESSION_SECRET_INTERNO;
  if (!s || s.length < 32) throw new FalloApi('INTERNO', { causa: 'SESSION_SECRET_INTERNO falta o es corto (mínimo 32)' });
  return s;
}

export async function crearSesionInterna(c: Ctx): Promise<void> {
  const expira = c.var.reloj.ahora().getTime() + DURACION_SESION_MS;
  const local = c.env?.ENTORNO === 'local';
  await setSignedCookie(c, NOMBRE_COOKIE, `${ROL_INTERNO}.${expira}`, secreto(c), {
    httpOnly: true,
    path: '/',
    maxAge: DURACION_SESION_MS / 1000,
    // Las apps viven en subdominios workers.dev distintos: SameSite=None + Secure. En local, Lax.
    ...(local ? { sameSite: 'Lax' as const } : { sameSite: 'None' as const, secure: true }),
  });
}

/** true si hay sesión interna vigente y sin alterar. */
export async function hayRolInterno(c: Ctx): Promise<boolean> {
  const valor = await getSignedCookie(c, secreto(c), NOMBRE_COOKIE);
  if (!valor) return false;
  const punto = valor.lastIndexOf('.');
  if (valor.slice(0, punto) !== ROL_INTERNO) return false;
  const expira = Number(valor.slice(punto + 1));
  return Number.isFinite(expira) && c.var.reloj.ahora().getTime() < expira;
}

export const requiereInterno = createMiddleware<Entorno>(async (c, next) => {
  if (!(await hayRolInterno(c))) throw new FalloApi('NO_AUTORIZADO');
  await next();
});
