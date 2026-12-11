// roles.mjs · Crea app_clientes (deskathon-clientes, ramas dev y main) y app_interno
// (deskathon-interno) con roles.sql, les pone contraseña aleatoria y guarda sus cadenas
// en ~/.deskathon-secretos/ (600). Nunca imprime secretos.
//
// Uso: node roles.mjs            -> crea lo que falte (no cambia contraseñas existentes)
//      node roles.mjs --rotar    -> genera contraseñas nuevas para todos
//
// Requiere en ~/.deskathon-secretos/: clientes-owner-dev.env, clientes-owner-main.env, interno-owner.env
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARPETA_SECRETOS, leerUrl, conectar, describir } from './lib.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const plantilla = readFileSync(join(aqui, 'roles.sql'), 'utf8');
const rotar = process.argv.includes('--rotar');

const DESTINOS = [
  { dueno: 'clientes-owner-dev',  rol: 'app_clientes', salida: 'clientes-dev',  devVars: join(aqui, '..', 'apps', 'api-clientes', '.dev.vars') },
  { dueno: 'clientes-owner-main', rol: 'app_clientes', salida: 'clientes-main' },
  { dueno: 'interno-owner',       rol: 'app_interno',  salida: 'interno' },
];

// Cadena del rol de app: mismo endpoint que el dueño pero por el pooler de Neon.
function urlDeApp(urlDueno, rol, clave) {
  const u = new URL(urlDueno);
  u.username = rol;
  u.password = clave;
  const [endpoint, ...resto] = u.hostname.split('.');
  if (!endpoint.endsWith('-pooler')) u.hostname = [`${endpoint}-pooler`, ...resto].join('.');
  return u.toString();
}

function escribirSecreto(ruta, url) {
  writeFileSync(ruta, `DATABASE_URL=${url}\n`, { mode: 0o600 });
  chmodSync(ruta, 0o600);
}

// .dev.vars puede tener otras variables (las pone la API): solo se reemplaza DATABASE_URL.
function escribirDevVars(ruta, url) {
  if (!existsSync(dirname(ruta))) { console.log(`  (no existe ${dirname(ruta)}; .dev.vars omitido)`); return; }
  const lineas = existsSync(ruta) ? readFileSync(ruta, 'utf8').split('\n').filter((l) => l && !l.startsWith('DATABASE_URL=')) : [];
  writeFileSync(ruta, [`DATABASE_URL=${url}`, ...lineas].join('\n') + '\n', { mode: 0o600 });
  chmodSync(ruta, 0o600);
  console.log('  .dev.vars de api-clientes actualizado (DATABASE_URL)');
}

for (const d of DESTINOS) {
  const urlDueno = leerUrl(d.dueno);
  const rutaSalida = join(CARPETA_SECRETOS, `${d.salida}.env`);
  const db = await conectar(urlDueno);
  try {
    console.log(`→ ${d.rol} en ${describir(urlDueno)}`);
    await db.query(plantilla.replaceAll('{{ROL}}', d.rol));
    if (rotar || !existsSync(rutaSalida)) {
      const clave = randomBytes(32).toString('base64url'); // 256 bits, solo [A-Za-z0-9_-]
      await db.query(`ALTER ROLE ${d.rol} WITH PASSWORD '${clave}'`);
      const url = urlDeApp(urlDueno, d.rol, clave);
      escribirSecreto(rutaSalida, url);
      console.log(`  contraseña nueva → ${rutaSalida}`);
      if (d.devVars) escribirDevVars(d.devVars, url);
    } else {
      console.log(`  ya tenía contraseña (${rutaSalida}); usa --rotar para cambiarla`);
    }
  } finally {
    await db.end();
  }
}
