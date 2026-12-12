/**
 * R11 (T-012): cuando el dueño confirma o corrige lo que leyó el Lector, se marca `aceptado` en su fila de `ia_ejecucion`.
 *   true  = confirmó tal cual;  false = corrigió o descartó algo de esa lectura.
 * Una lectura propone varios datos y el dueño los decide de a poco: la marca se acumula con AND
 * (null → true → false; un false ya no vuelve a true). Así "corregir" gana sobre "confirmar".
 * Solo filas del Lector (`producto = 'lector'`, `resultado = 'ok'`) y de SU negocio (RLS + sesión del negocio).
 * La base solo deja a la app cambiar la columna `aceptado` (0701). Sin texto: solo ids.
 *
 * Quien tiene el alta (src/alta/index.ts, POST de decidir) lo llama después de `alta_decidir`. Falta el enlace
 * archivo → fila de bitácora (ver OBJECIÓN en progress): hoy hay que pasarle los ids de `ia_ejecucion`.
 */
import type { Context } from 'hono';
import { consultarComoNegocio, fuenteDe, type FuenteSql } from '../base/db';
import type { Entorno } from '../base';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marca las lecturas del Lector del negocio. Devuelve cuántas filas cambió. Ids que no son uuid se ignoran. */
export async function marcarAceptado(fuente: FuenteSql, negocioId: string, ejecucionIds: readonly string[], aceptado: boolean): Promise<number> {
  const ids = [...new Set(ejecucionIds.filter((x) => UUID.test(x)))];
  if (!ids.length) return 0;
  const [filas] = await consultarComoNegocio(fuente, negocioId, (tx) => [
    tx`update ia_ejecucion set aceptado = coalesce(aceptado, true) and ${aceptado}::boolean
        where id = any(${ids}::uuid[]) and producto = 'lector' and resultado = 'ok'
        returning id`,
  ]);
  return filas?.length ?? 0;
}

/** Igual, con la base y el negocio de la sesión de esta petición (después de `requiereSesion`). */
export function marcarAceptadoEn(c: Context<Entorno>, ejecucionIds: readonly string[], aceptado: boolean): Promise<number> {
  return marcarAceptado(fuenteDe(c), c.get('negocioId'), ejecucionIds, aceptado);
}
