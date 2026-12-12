/**
 * ¿La sesión es la de demostración? `POST /sesion/demo` (solo con DEMO="1") la abre a cualquiera sobre el negocio
 * de ejemplo, así que esas respuestas NUNCA llevan teléfono ni correo de clientes, ni dejan buscar por teléfono.
 * Requiere `requiereSesion` antes. Se pregunta una vez por petición (se guarda junto al contexto).
 */
import type { Context } from 'hono';
import { porNegocio } from './db';
import { SLUG_DEMO } from './rutas';
import type { Entorno } from './tipos';

const vistas = new WeakMap<object, Promise<boolean>>();

export function esSesionDemo(c: Context<Entorno>): Promise<boolean> {
  if (c.env.DEMO !== '1') return Promise.resolve(false);
  let r = vistas.get(c);
  if (!r) {
    r = porNegocio(c, (sql) => [sql`select slug from negocio where id = ${c.get('negocioId')}`])
      .then(([filas = []]) => filas[0]?.slug === SLUG_DEMO);
    vistas.set(c, r);
  }
  return r;
}

/** El dato de contacto, o null si es la sesión de demostración. */
export const contactoDemo = <T>(demo: boolean, valor: T | null | undefined): T | null => (demo ? null : valor ?? null);
