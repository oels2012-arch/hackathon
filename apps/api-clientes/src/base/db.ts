/**
 * Base de datos (Neon, driver HTTP). Un cliente por petición.
 *
 * REGLA: `porNegocio(c, …)` es la ÚNICA forma de consultar datos de un negocio.
 * Abre una transacción, primero fija `app.negocio_id` (RLS, segundo candado) y luego corre tus consultas.
 * Lo público sin sesión va SOLO por `publico(c, slug)` → función `negocio_publico(slug)`.
 */
import { neon, type NeonQueryFunction, type NeonQueryFunctionInTransaction, type NeonQueryInTransaction } from '@neondatabase/serverless';
import type { Context } from 'hono';
import { FalloApi } from './errores';
import type { Entorno } from './tipos';

export type Fila = Record<string, unknown>;
export type SqlTx = NeonQueryFunctionInTransaction<false, false>;
/** Construye las consultas de la transacción. Debe ser síncrona y devolver un arreglo (forma del driver). */
export type ConstruirConsultas = (sql: SqlTx) => NeonQueryInTransaction[];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clienteSql(url: string | undefined): NeonQueryFunction<false, false> {
  if (!url) throw new FalloApi('INTERNO', { causa: 'Falta DATABASE_URL' });
  return neon(url);
}

/** Núcleo de porNegocio (exportado para pruebas). Devuelve las filas de cada consulta, en orden. */
export async function consultarComoNegocio(url: string | undefined, negocioId: string, construir: ConstruirConsultas): Promise<Fila[][]> {
  if (!UUID.test(negocioId)) throw new FalloApi('NO_AUTORIZADO');
  const sql = clienteSql(url);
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
  return consultarComoNegocio(c.env.DATABASE_URL, negocioId, construir);
}

/** Lo público de un negocio por slug (o null si no existe). Forma = NegocioPublicoEsquema. */
export async function publico(c: Context<Entorno>, slug: string): Promise<unknown | null> {
  const sql = clienteSql(c.env.DATABASE_URL);
  const filas = (await sql`select negocio_publico(${slug}) as datos`) as Fila[];
  return filas[0]?.datos ?? null;
}

/** Ping a la base para /salud. */
export async function pingBase(c: Context<Entorno>): Promise<boolean> {
  try {
    const sql = clienteSql(c.env.DATABASE_URL);
    const filas = (await sql`select 1 as ok`) as Fila[];
    return filas[0]?.ok === 1;
  } catch {
    return false;
  }
}
