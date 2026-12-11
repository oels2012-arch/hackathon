// Utilidades compartidas de db/. Nunca imprime cadenas de conexión ni contraseñas.
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import pg from 'pg';

// Node prueba cada IP del host solo 250 ms por defecto; en redes lentas (wifi de evento) eso
// tira la conexión aunque Neon esté bien. Le damos más margen.
net.setDefaultAutoSelectFamilyAttemptTimeout(5000);

export const CARPETA_SECRETOS = join(homedir(), '.deskathon-secretos');

// Lee DATABASE_URL de ~/.deskathon-secretos/<nombre>.env (ej. "clientes-owner-dev").
export function leerUrl(nombre) {
  const ruta = join(CARPETA_SECRETOS, `${nombre}.env`);
  if (!existsSync(ruta)) throw new Error(`No existe ${ruta}`);
  const linea = readFileSync(ruta, 'utf8').split('\n').find((l) => l.startsWith('DATABASE_URL='));
  if (!linea) throw new Error(`${ruta} no tiene DATABASE_URL`);
  return linea.slice('DATABASE_URL='.length).trim();
}

// Describe una URL sin secretos: usuario@endpoint (sin contraseña ni dominio completo).
export function describir(url) {
  const u = new URL(url);
  return `${decodeURIComponent(u.username)}@${u.hostname.split('.')[0]}/${u.pathname.slice(1)}`;
}

export async function conectar(url) {
  // Neon exige TLS; verify-full es lo que pg ya hace hoy con "require" (evita el aviso de pg).
  const u = new URL(url);
  u.searchParams.set('sslmode', 'verify-full');
  const cliente = new pg.Client({ connectionString: u.toString(), connectionTimeoutMillis: 30000 });
  cliente.on('error', (e) => console.error(`conexión perdida: ${e.code ?? e.message}`));
  await cliente.connect();
  return cliente;
}
