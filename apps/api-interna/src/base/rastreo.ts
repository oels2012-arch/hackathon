/**
 * Rastreo: toda petición lleva `x-rastreo`. Se respeta el que llega (si tiene forma segura; así un aviso de
 * api-clientes conserva su rastreo) o se genera un UUID. Queda en c.var.rastreo, en la respuesta y en cada log (JSON).
 */
import { createMiddleware } from 'hono/factory';
import type { Entorno, Ctx } from './tipos';

export const HEADER_RASTREO = 'x-rastreo';
const FORMA_SEGURA = /^[A-Za-z0-9._:-]{8,128}$/;

export function rastreoDesde(entrante: string | null | undefined): string {
  return entrante && FORMA_SEGURA.test(entrante) ? entrante : crypto.randomUUID();
}

type Nivel = 'info' | 'aviso' | 'error';

/** Log estructurado en una línea JSON. Nunca pases aquí secretos ni datos de clientes. */
export function registrarSuelto(nivel: Nivel, evento: string, datos: Record<string, unknown> = {}): void {
  const linea = JSON.stringify({ nivel, evento, momento: new Date().toISOString(), ...datos });
  if (nivel === 'error') console.error(linea);
  else if (nivel === 'aviso') console.warn(linea);
  else console.log(linea);
}

/** Log con el rastreo de la petición. */
export function registrar(c: Ctx, nivel: Nivel, evento: string, datos: Record<string, unknown> = {}): void {
  registrarSuelto(nivel, evento, { rastreo: c.get('rastreo'), ...datos });
}

export const rastreo = createMiddleware<Entorno>(async (c, next) => {
  const id = rastreoDesde(c.req.header(HEADER_RASTREO));
  const inicio = Date.now();
  c.set('rastreo', id);
  c.header(HEADER_RASTREO, id);
  await next();
  // onError/notFound arman su propia respuesta: aseguramos el header también ahí.
  c.res.headers.set(HEADER_RASTREO, id);
  registrarSuelto('info', 'peticion', { rastreo: id, metodo: c.req.method, ruta: c.req.path, estado: c.res.status, ms: Date.now() - inicio });
});
