// R14, R23, R24: sin datos personales, sin imports cruzados, dos bases separadas.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { aplicarInterno, basePGlite } from '../src/base/simulados/bd-pglite';

const APPS = join(import.meta.dirname, '..', '..');
const RAIZ = join(APPS, '..');

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === 'node_modules') return [];
    return statSync(p).isDirectory() ? archivos(p) : /\.(ts|mjs|json|jsonc|sql)$/.test(n) ? [p] : [];
  });
}
const leer = (p: string) => readFileSync(p, 'utf8');
// Se revisan imports, dependencias y secretos, no los comentarios que explican la regla.
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('aislamiento de código (R23)', () => {
  it('api-clientes (src) no menciona api-interna, db/interno ni la conexión interna', () => {
    const malos = archivos(join(APPS, 'api-clientes', 'src')).filter((f) => /api-interna|db\/interno|DATABASE_URL_INTERNA|SESSION_SECRET_INTERNO/.test(sinComentarios(leer(f))));
    expect(malos).toEqual([]);
  });
  it('api-clientes (package.json, tsconfig) no depende de api-interna', () => {
    for (const f of ['package.json', 'tsconfig.json']) expect(leer(join(APPS, 'api-clientes', f))).not.toMatch(/api-interna/);
  });
  it('api-interna (src y package.json) no importa ni menciona api-clientes ni db/clientes', () => {
    const fuentes = [...archivos(join(APPS, 'api-interna', 'src')), join(APPS, 'api-interna', 'package.json'), join(APPS, 'api-interna', 'wrangler.jsonc')];
    const malos = fuentes.filter((f) => /api-clientes|db\/clientes|DATABASE_URL_CLIENTES|app_clientes/.test(sinComentarios(leer(f))));
    expect(malos).toEqual([]);
  });
  it('lo común entre las dos solo viene de @deskathon/shared', () => {
    for (const app of ['api-clientes', 'api-interna']) {
      for (const f of archivos(join(APPS, app, 'src'))) {
        for (const m of leer(f).matchAll(/from\s+'(\.\.?\/[^']*)'/g)) {
          // un import relativo no puede salir de la propia app; excepción: las herramientas de db/ (migrar.mjs)
          // que usa la base local de pruebas, siempre que no sean de la otra base.
          const destino = join(dirname(f), m[1]!);
          if (destino.startsWith(join(APPS, '..', 'db') + '/') && !destino.includes(app === 'api-clientes' ? 'db/interno' : 'db/clientes')) continue;
          const salida = m[1]!.match(/\.\.\//g)?.length ?? 0;
          const profundidad = f.slice(join(APPS, app, 'src').length).split('/').length - 2;
          expect(salida <= profundidad || false, `${f} → ${m[1]}`).toBe(true);
        }
      }
    }
  });
});

describe('privacidad del esquema (R14)', () => {
  const PERSONAL = /(telefono|tel[eé]fono|celular|whatsapp|correo|email|mail|nota|direccion|apellido|cliente|persona|paciente|dueno)/i;
  it('ninguna tabla interna tiene columnas de datos personales', async () => {
    const pg = await PGlite.create();
    await aplicarInterno(basePGlite(pg), { semillas: false });
    const cols = (await pg.query<{ t: string; c: string }>(
      `SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = 'public'`)).rows;
    expect(cols.length).toBeGreaterThan(10);
    expect(cols.filter((x) => PERSONAL.test(x.c))).toEqual([]);
    // "nombre" solo existe en negocio_registrado (la empresa cliente, R15), nunca en evento ni metrica_dia
    expect(cols.filter((x) => /^nombre/.test(x.c) && x.t !== 'negocio_registrado')).toEqual([]);
    // interno no tiene las tablas del lado clientes
    const tablas = [...new Set(cols.map((x) => x.t))].sort();
    expect(tablas).toEqual(['evento', 'metrica_dia', 'negocio_registrado']);
    await pg.close();
  });
});

describe('dos bases separadas (R24)', () => {
  const tablasDe = (carpeta: string) =>
    archivos(join(RAIZ, 'db', carpeta, 'migraciones'))
      .flatMap((f) => [...sinComentarios(leer(f)).matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+(?:public\.)?"?([a-z_]+)"?/gi)].map((m) => m[1]!.toLowerCase()))
      .sort();

  it('las migraciones de clientes e interno no comparten ninguna tabla', () => {
    const cli = tablasDe('clientes');
    const int = tablasDe('interno');
    expect(cli).toContain('negocio');
    expect(int).toEqual(['evento', 'metrica_dia', 'negocio_registrado']);
    for (const prohibida of ['cliente', 'cita', 'lista_espera']) expect(int).not.toContain(prohibida);
    expect(int.filter((t) => cli.includes(t))).toEqual([]);
  });
  it('la semilla interna solo guarda al negocio como empresa y su base no ve lo de clientes', async () => {
    const int = await PGlite.create();
    await aplicarInterno(basePGlite(int));
    const n = async (t: string) => ((await int.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`)).rows[0]!.n);
    expect(await n('negocio_registrado')).toBe(1);
    await expect(int.query('SELECT 1 FROM negocio')).rejects.toThrow();
    await int.close();
  });
});
