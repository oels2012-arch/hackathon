// BaseDatos simulada de la base INTERNA: PGlite en memoria con db/interno aplicado (el mismo SQL que va a Neon).
// La base interna no tiene RLS ni roles por negocio. Solo se crea app_interno (en Neon lo crea db/roles.mjs) para que
// los GRANT de las migraciones (0602, 0603) corran igual que allá; luego migraciones y semillas, en orden.
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BaseDatos, Consultor } from '../puertos';

const RAIZ_INTERNO = join(fileURLToPath(new URL('../../../../../db/interno', import.meta.url)));

export function basePGlite(pg: PGlite): BaseDatos {
  return {
    async consulta<T>(sql: string, params?: unknown[]) {
      return (await pg.query<T>(sql, params as unknown[] | undefined)).rows;
    },
    async ejecutar(sql: string) {
      await pg.exec(sql);
    },
    transaccion<T>(fn: (tx: Consultor) => Promise<T>) {
      return pg.transaction((tx) =>
        fn({ consulta: async <R>(sql: string, params?: unknown[]) => (await tx.query<R>(sql, params as unknown[] | undefined)).rows }),
      );
    },
  };
}

function sqlEn(carpeta: string): string[] {
  return readdirSync(join(RAIZ_INTERNO, carpeta)).filter((n) => n.endsWith('.sql')).sort();
}

/** Aplica db/interno (migraciones y, si se pide, semillas) en orden. Todo el SQL es idempotente. Devuelve los archivos corridos. */
export async function aplicarInterno(bd: Pick<BaseDatos, 'ejecutar'>, op: { semillas?: boolean } = {}): Promise<string[]> {
  const hechos: string[] = [];
  await bd.ejecutar(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_interno') THEN CREATE ROLE app_interno NOLOGIN; END IF; END $$`);
  const carpetas = op.semillas === false ? ['migraciones'] : ['migraciones', 'semilla'];
  for (const carpeta of carpetas) {
    for (const nombre of sqlEn(carpeta)) {
      try {
        await bd.ejecutar(readFileSync(join(RAIZ_INTERNO, carpeta, nombre), 'utf8'));
      } catch (e) {
        throw new Error(`falló interno/${carpeta}/${nombre}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
      }
      hechos.push(`interno/${carpeta}/${nombre}`);
    }
  }
  return hechos;
}

export interface BaseLocal {
  bd: BaseDatos;
  pg: PGlite;
  cerrar(): Promise<void>;
}

export async function crearBaseLocal(op: { semillas?: boolean } = {}): Promise<BaseLocal> {
  const pg = await PGlite.create();
  const bd = basePGlite(pg);
  await aplicarInterno(bd, { semillas: op.semillas ?? true });
  return { bd, pg, cerrar: () => pg.close() };
}
