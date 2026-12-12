/**
 * BaseDatos real (Neon `deskathon-interno`, usuario app_interno). Una conexión por petición.
 * - consulta: driver HTTP (una sola sentencia, rápido).
 * - transaccion / ejecutar: cliente por WebSocket (necesario para transacciones interactivas: guardarAviso
 *   lee el RETURNING antes de decidir qué más escribir). Se abre y se cierra dentro de la misma llamada.
 * Sin DATABASE_URL_INTERNA no truena al arrancar: cada consulta falla con INTERNO y /salud dice base "falla".
 */
import { Client, neon } from '@neondatabase/serverless';
import { FalloApi } from './errores';
import type { BaseDatos, Consultor } from './puertos';

function exigirUrl(url: string | undefined): string {
  if (!url) throw new FalloApi('INTERNO', { causa: 'Falta DATABASE_URL_INTERNA' });
  return url;
}

async function conCliente<T>(url: string | undefined, fn: (cli: Client) => Promise<T>): Promise<T> {
  const cli = new Client(exigirUrl(url));
  await cli.connect();
  try {
    return await fn(cli);
  } finally {
    await cli.end();
  }
}

export function baseNeon(url: string | undefined): BaseDatos {
  return {
    async consulta<T>(sql: string, params?: unknown[]) {
      return (await neon(exigirUrl(url)).query(sql, params ?? [])) as T[];
    },
    ejecutar(sql: string) {
      return conCliente(url, async (cli) => {
        await cli.query(sql);
      });
    },
    transaccion<T>(fn: (tx: Consultor) => Promise<T>) {
      return conCliente(url, async (cli) => {
        await cli.query('BEGIN');
        try {
          const r = await fn({ consulta: async <R>(sql: string, params?: unknown[]) => (await cli.query(sql, params)).rows as R[] });
          await cli.query('COMMIT');
          return r;
        } catch (e) {
          await cli.query('ROLLBACK').catch(() => {});
          throw e;
        }
      });
    },
  };
}
