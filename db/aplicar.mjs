// aplicar.mjs · Aplica migraciones y semillas de la base de clientes (o la interna con --base interno), en orden.
//
// Conexión (como DUEÑO, para migrar):
//   DATABASE_URL=...  node aplicar.mjs        -> usa esa cadena
//   node aplicar.mjs                          -> rama dev (~/.deskathon-secretos/clientes-owner-dev.env)
//   node aplicar.mjs --rama main              -> ~/.deskathon-secretos/clientes-owner-main.env
//   node aplicar.mjs --base interno           -> base deskathon-interno (db/interno, ~/.deskathon-secretos/interno-owner.env)
//
// Opciones:
//   --prueba            incluye semillas 9xxx (solo para dev: segundo negocio para probar aislamiento)
//   --forzar-semillas   vuelve a correr semillas ya aplicadas (son idempotentes)
//
// Cada archivo corre en su propia transacción y queda registrado en _migraciones.
// Una migración ya aplicada cuyo contenido cambió detiene todo (se hace una nueva, no se edita).
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerUrl, conectar, describir } from './lib.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opcion = (n) => args.includes(n);
const rama = args.includes('--rama') ? args[args.indexOf('--rama') + 1] : 'dev';
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'clientes';
if (!['clientes', 'interno'].includes(base)) {
  console.error('--base debe ser "clientes" o "interno".');
  process.exit(1);
}
const incluirPrueba = opcion('--prueba');
const forzarSemillas = opcion('--forzar-semillas');

if (incluirPrueba && rama === 'main' && !process.env.DATABASE_URL) {
  console.error('Las semillas de prueba (9xxx) no van en main.');
  process.exit(1);
}

const url = process.env.DATABASE_URL || leerUrl(base === 'interno' ? 'interno-owner' : `clientes-owner-${rama}`);

function archivos(carpeta) {
  const ruta = join(aqui, base, carpeta);
  return readdirSync(ruta)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ nombre: `${carpeta}/${f}`, sql: readFileSync(join(ruta, f), 'utf8') }));
}

const migraciones = archivos('migraciones');
const semillas = archivos('semilla').filter((s) => incluirPrueba || !/\/9\d{3}_/.test(s.nombre));

const db = await conectar(url);
console.log(`Base: ${describir(url)}${process.env.DATABASE_URL ? '' : ` (${base === 'interno' ? 'interno' : `rama ${rama}`})`}`);
try {
  await db.query(`CREATE TABLE IF NOT EXISTS _migraciones (
    nombre    text PRIMARY KEY,
    checksum  text NOT NULL,
    aplicada  timestamptz NOT NULL DEFAULT now(),
    veces     integer NOT NULL DEFAULT 1
  )`);
  await db.query('REVOKE ALL ON _migraciones FROM PUBLIC');
  const hechas = new Map((await db.query('SELECT nombre, checksum FROM _migraciones')).rows.map((r) => [r.nombre, r.checksum]));

  for (const { nombre, sql } of [...migraciones, ...semillas]) {
    const esSemilla = nombre.startsWith('semilla/');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const previa = hechas.get(nombre);
    if (previa && !esSemilla && previa !== checksum) {
      throw new Error(`${nombre} ya se aplicó y su contenido cambió. Crea una migración nueva.`);
    }
    if (previa && !(esSemilla && forzarSemillas)) {
      console.log(`  = ${nombre} (ya aplicada)`);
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
      console.log(`  + ${nombre}`);
    } catch (e) {
      await db.query('ROLLBACK');
      throw new Error(`${nombre}: ${e.message}`);
    }
  }
  console.log('Listo.');
} catch (e) {
  console.error(`ERROR ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
