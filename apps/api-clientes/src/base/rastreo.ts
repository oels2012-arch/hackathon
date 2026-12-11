/**
 * Rastreo (R16): toda petición lleva `x-rastreo`. Se respeta el que llega (si tiene forma segura)
 * o se genera un UUID. Queda en `c.var.rastreo`, en la respuesta y en cada log (JSON).
 */
import { createMiddleware } from 'hono/factory';
import type { Context } from 'hono';
import type { Entorno } from './tipos';

export const HEADER_RASTREO = 'x-rastreo';
const FORMA_SEGURA = /^[A-Za-z0-9._:-]{8,128}$/;

/** Devuelve el rastreo entrante si es seguro; si no, uno nuevo. */
export function rastreoDesde(entrante: string | null | undefined): string {
  return entrante && FORMA_SEGURA.test(entrante) ? entrante : crypto.randomUUID();
}

type Nivel = 'info' | 'aviso' | 'error';

/** Log estructurado en una línea JSON. Nunca pases aquí secretos ni datos de clientes. */
export function registrar(nivel: Nivel, evento: string, datos: Record<string, unknown> = {}): void {
  const linea = JSON.stringify({ nivel, evento, momento: new Date().toISOString(), ...datos });
  if (nivel === 'error') console.error(linea);
  else if (nivel === 'aviso') console.warn(linea);
  else console.log(linea);
}

/** Atajo: log con el rastreo de la petición. */
export function registrarEn(c: Context<Entorno>, nivel: Nivel, evento: string, datos: Record<string, unknown> = {}): void {
  registrar(nivel, evento, { rastreo: c.get('rastreo'), ...datos });
}

export const rastreo = createMiddleware<Entorno>(async (c, next) => {
  const id = rastreoDesde(c.req.header(HEADER_RASTREO));
  const inicio = Date.now();
  c.set('rastreo', id);
  c.header(HEADER_RASTREO, id);
  await next();
  // onError/notFound arman su propia respuesta: aseguramos el header también ahí.
  c.res.headers.set(HEADER_RASTREO, id);
  registrar('info', 'peticion', {
    rastreo: id,
    metodo: c.req.method,
    ruta: c.req.path,
    estado: c.res.status,
    ms: Date.now() - inicio,
  });
});
