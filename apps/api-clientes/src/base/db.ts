/**
 * Base de datos (Neon, driver HTTP). Un cliente por petición.
 *
 * REGLA: `porNegocio(c, …)` es la ÚNICA forma de consultar datos de un negocio.
 * Abre una transacción, primero fija `app.negocio_id` (RLS, segundo candado) y luego corre tus consultas.
 * Lo público sin sesión va SOLO por `publico(c, slug)` → función `negocio_publico(slug)`, o por
 * `sinSesion(c, …)` para llamar OTRAS funciones públicas SECURITY DEFINER (p. ej. reservar_publico de 0201):
 * corre sin app.negocio_id, así que el RLS no deja ver ni escribir tablas directamente.
 *
 * Fuente de la base: en producción `DATABASE_URL` (Neon HTTP). En local y pruebas se inyecta `c.var.sql`
 * (PGlite con la misma forma que el driver de Neon; ver `simulados/bd-pglite.ts`). Si no se inyecta nada,
 * el comportamiento es exactamente el de siempre.
 */
import { neon, type NeonQueryFunctionInTransaction, type NeonQueryInTransaction } from '@neondatabase/serverless';
import type { Context } from 'hono';
import { FalloApi } from './errores';
import type { SqlNeon } from './puertos';
import type { Entorno } from './tipos';

export type { SqlNeon };

export type Fila = Record<string, unknown>;
export type SqlTx = NeonQueryFunctionInTransaction<false, false>;
/** Cadena de conexión (Neon) o una función SQL ya armada (PGlite local). */
export type FuenteSql = string | undefined | SqlNeon;
/** Construye las consultas de la transacción. Debe ser síncrona y devolver un arreglo (forma del driver). */
export type ConstruirConsultas = (sql: SqlTx) => NeonQueryInTransaction[];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clienteSql(fuente: FuenteSql): SqlNeon {
  if (typeof fuente === 'function') return fuente;
  if (!fuente) throw new FalloApi('INTERNO', { causa: 'Falta DATABASE_URL' });
  return neon(fuente);
}

/** La base de esta petición: la inyectada (local/pruebas) o la de DATABASE_URL. */
export function fuenteDe(c: Context<Entorno>): FuenteSql {
  return c.get('sql') ?? c.env.DATABASE_URL;
}

/** Núcleo de porNegocio (exportado para pruebas). Devuelve las filas de cada consulta, en orden. */
export async function consultarComoNegocio(fuente: FuenteSql, negocioId: string, construir: ConstruirConsultas): Promise<Fila[][]> {
  if (!UUID.test(negocioId)) throw new FalloApi('NO_AUTORIZADO');
  const sql = clienteSql(fuente);
  const resultados = await sql.transaction((tx) => [
    tx`select set_config('app.negocio_id', ${negocioId}, true)`,
    ...construir(tx),
  ]);
  return resultados.slice(1) as Fila[][];
}

/**
 * Consulta datos del negocio de la sesión. Requiere `requiereSesion` antes.
 * @example
 *   const [clientes] = await porNegocio(c, (sql) => [sql`select id, nombre from cliente order by nombre`]);
 */
export async function porNegocio(c: Context<Entorno>, construir: ConstruirConsultas): Promise<Fila[][]> {
  const negocioId = c.get('negocioId');
  if (!negocioId) throw new FalloApi('NO_AUTORIZADO');
  return consultarComoNegocio(fuenteDe(c), negocioId, construir);
}

/**
 * Consultas públicas SIN negocio fijado, en una sola transacción (devuelve las filas de cada una, en orden).
 * Úsalo solo para llamar funciones públicas SECURITY DEFINER; las tablas se ven vacías (RLS).
 * Si una falla, se deshace todo y el error sale con su `code` de Postgres (p. ej. 'RS409').
 * @example
 *   const [[cita]] = await sinSesion(c, (sql) => [sql`select * from reservar_publico(${slug}, …)`]);
 */
export async function sinSesion(c: Context<Entorno>, construir: ConstruirConsultas): Promise<Fila[][]> {
  const sql = clienteSql(fuenteDe(c));
  return (await sql.transaction((tx) => construir(tx))) as Fila[][];
}

/** Lo público de un negocio por slug (o null si no existe). Forma = NegocioPublicoEsquema. */
export async function publico(c: Context<Entorno>, slug: string): Promise<unknown | null> {
  const sql = clienteSql(fuenteDe(c));
  const filas = (await sql`select negocio_publico(${slug}) as datos`) as Fila[];
  return filas[0]?.datos ?? null;
}

/** Ping a la base para /salud. */
export async function pingBase(c: Context<Entorno>): Promise<boolean> {
  try {
    const sql = clienteSql(fuenteDe(c));
    const filas = (await sql`select 1 as ok`) as Fila[];
    return filas[0]?.ok === 1;
  } catch {
    return false;
  }
}
