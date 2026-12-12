// migrar.mjs · Núcleo de aplicar.mjs, sin red ni driver: sirve igual para Neon (pg) y para PGlite (local y tests).
//
// `db` es cualquier cosa con `query(sql, params?) → { rows }` que acepte varias sentencias cuando no hay params
// (así se comportan pg.Client y el adaptador de PGlite de api-clientes).
// Cada archivo corre en su propia transacción y queda registrado en _migraciones.
// Una migración ya aplicada cuyo contenido cambió detiene todo (se hace una nueva, no se edita).
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ_DB = dirname(fileURLToPath(import.meta.url));

/** Archivos .sql de db/<base>/<carpeta> (clientes o interno), en orden por nombre (0001_, 0201_, …). */
export function archivos(carpeta, raiz = RAIZ_DB, base = 'clientes') {
  const ruta = join(raiz, base, carpeta);
  return readdirSync(ruta)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ nombre: `${carpeta}/${f}`, sql: readFileSync(join(ruta, f), 'utf8') }));
}

/** SQL de db/roles.sql con el rol puesto (para la base local; en Neon lo corre roles.mjs). */
export function sqlRoles(rol, raiz = RAIZ_DB) {
  return readFileSync(join(raiz, 'roles.sql'), 'utf8').replaceAll('{{ROL}}', rol);
}

/**
 * Aplica migraciones y semillas que falten.
 * @param {{ query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> }} db
 * @param {{ semillas?: boolean, incluirPrueba?: boolean, forzarSemillas?: boolean, log?: (linea: string) => void, raiz?: string, base?: 'clientes' | 'interno' }} [op]
 * @returns {Promise<string[]>} nombres aplicados en esta corrida
 */
export async function aplicarMigraciones(db, op = {}) {
  const { semillas: conSemillas = true, incluirPrueba = false, forzarSemillas = false, log = () => {}, raiz = RAIZ_DB, base = 'clientes' } = op;
  const migraciones = archivos('migraciones', raiz, base);
  const semillas = conSemillas ? archivos('semilla', raiz, base).filter((s) => incluirPrueba || !/\/9\d{3}_/.test(s.nombre)) : [];

  await db.query(`CREATE TABLE IF NOT EXISTS _migraciones (
    nombre    text PRIMARY KEY,
    checksum  text NOT NULL,
    aplicada  timestamptz NOT NULL DEFAULT now(),
    veces     integer NOT NULL DEFAULT 1
  )`);
  await db.query('REVOKE ALL ON _migraciones FROM PUBLIC');
  const hechas = new Map((await db.query('SELECT nombre, checksum FROM _migraciones')).rows.map((r) => [r.nombre, r.checksum]));

  const aplicadas = [];
  for (const { nombre, sql } of [...migraciones, ...semillas]) {
    const esSemilla = nombre.startsWith('semilla/');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const previa = hechas.get(nombre);
    if (previa && !esSemilla && previa !== checksum) {
      throw new Error(`${nombre} ya se aplicó y su contenido cambió. Crea una migración nueva.`);
    }
    if (previa && !(esSemilla && forzarSemillas)) {
      log(`  = ${nombre} (ya aplicada)`);
      continue;
    }
    await db.query('BEGIN');
    try {
      await db.query(sql);
      await db.query(
        `INSERT INTO _migraciones (nombre, checksum) VALUES ($1, $2)
         ON CONFLICT (nombre) DO UPDATE SET checksum = EXCLUDED.checksum, aplicada = now(), veces = _migraciones.veces + 1`,
        [nombre, checksum],
      );
      await db.query('COMMIT');
      log(`  + ${nombre}`);
      aplicadas.push(nombre);
    } catch (e) {
      await db.query('ROLLBACK');
      throw new Error(`${nombre}: ${e.message}`, { cause: e });
    }
  }
  return aplicadas;
}
