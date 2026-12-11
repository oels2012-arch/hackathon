// aplicar.mjs · Aplica migraciones y semillas de la base de clientes, en orden.
//
// Conexión (como DUEÑO, para migrar):
//   DATABASE_URL=...  node aplicar.mjs        -> usa esa cadena
//   node aplicar.mjs                          -> rama dev (~/.deskathon-secretos/clientes-owner-dev.env)
//   node aplicar.mjs --rama main              -> ~/.deskathon-secretos/clientes-owner-main.env
//
// Opciones:
//   --prueba            incluye semillas 9xxx (solo para dev: segundo negocio para probar aislamiento)
//   --forzar-semillas   vuelve a correr semillas ya aplicadas (son idempotentes)
//
// Cada archivo corre en su propia transacción y queda registrado en _migraciones (núcleo en migrar.mjs,
// el mismo que usa la base local PGlite de las pruebas). Una migración aplicada que cambió detiene todo.
import { leerUrl, conectar, describir } from './lib.mjs';
import { aplicarMigraciones } from './migrar.mjs';

const args = process.argv.slice(2);
const opcion = (n) => args.includes(n);
const rama = args.includes('--rama') ? args[args.indexOf('--rama') + 1] : 'dev';
const incluirPrueba = opcion('--prueba');
const forzarSemillas = opcion('--forzar-semillas');

if (incluirPrueba && rama === 'main' && !process.env.DATABASE_URL) {
  console.error('Las semillas de prueba (9xxx) no van en main.');
  process.exit(1);
}

const url = process.env.DATABASE_URL || leerUrl(`clientes-owner-${rama}`);

const db = await conectar(url);
console.log(`Base: ${describir(url)}${process.env.DATABASE_URL ? '' : ` (rama ${rama})`}`);
try {
  await aplicarMigraciones(db, { incluirPrueba, forzarSemillas, log: (l) => console.log(l) });
  console.log('Listo.');
} catch (e) {
  console.error(`ERROR ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
