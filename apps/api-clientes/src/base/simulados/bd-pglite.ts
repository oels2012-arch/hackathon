/**
 * Base local SIN RED: PGlite (Postgres en WebAssembly, en memoria) con btree_gist y el MISMO SQL que va a Neon
 * (db/roles.sql + db/clientes/migraciones + semillas, por db/migrar.mjs).
 *
 * `sqlLocal(pg)` imita la forma del driver de Neon (`sql\`…\``, `sql.query`, `sql.transaction`), así que
 * porNegocio / sinSesion / publico de `db.ts` corren tal cual, sin una rama de código aparte.
 * Cada consulta corre en una transacción con `SET LOCAL ROLE app_clientes`: el RLS aplica de verdad, como en
 * Neon. Las migraciones corren como el superusuario de PGlite, que (igual que neondb_owner en Neon) se salta
 * el RLS: las funciones SECURITY DEFINER se comportan igual en los dos lados.
 *
 * Solo para local y pruebas: index.ts no lo importa, así que nunca entra al Worker.
 */
import { PGlite, types, type Transaction } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { aplicarMigraciones, sqlRoles } from '../../../../../db/migrar.mjs';
import type { SqlNeon } from '../puertos';

type Params = unknown[];
interface Texto {
  texto: string;
  params: Params;
}

/** Fragmento crudo (`sql.unsafe`). */
class Crudo {
  constructor(readonly texto: string) {}
}

/** Una consulta perezosa: se ejecuta al hacer `await`, o en lote dentro de `transaction`. */
class ConsultaLocal implements PromiseLike<Record<string, unknown>[]> {
  constructor(
    readonly queryData: Texto,
    private readonly correr: (q: Texto) => Promise<Record<string, unknown>[]>,
  ) {}
  then<A = Record<string, unknown>[], B = never>(
    ok?: ((v: Record<string, unknown>[]) => A | PromiseLike<A>) | null,
    mal?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.correr(this.queryData).then(ok, mal);
  }
  catch<B = never>(mal?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.then(undefined, mal);
  }
  finally(f?: (() => void) | null) {
    return this.correr(this.queryData).finally(f);
  }
}

/** `sql\`a ${x} b\`` → { texto: 'a $1 b', params: [x] }. Admite fragmentos anidados y `unsafe`. */
function armar(partes: TemplateStringsArray, valores: unknown[]): Texto {
  let texto = partes[0] ?? '';
  const params: Params = [];
  valores.forEach((v, i) => {
    if (v instanceof Crudo) {
      texto += v.texto;
    } else if (v instanceof ConsultaLocal) {
      const desfase = params.length;
      texto += v.queryData.texto.replace(/\$(\d+)/g, (_, n: string) => `$${Number(n) + desfase}`);
      params.push(...v.queryData.params);
    } else {
      params.push(v);
      texto += `$${params.length}`;
    }
    texto += partes[i + 1] ?? '';
  });
  return { texto, params };
}

export interface OpcionesSqlLocal {
  /** Rol con el que corre la app (sin BYPASSRLS). Por defecto app_clientes. */
  rol?: string;
}

/** Función SQL con la forma de `neon(url)` encima de una instancia de PGlite. */
export function sqlLocal(pg: PGlite, op: OpcionesSqlLocal = {}): SqlNeon {
  const rol = op.rol ?? 'app_clientes';
  if (!/^[a-z_][a-z0-9_]*$/.test(rol)) throw new Error(`rol inválido: ${rol}`);

  const comoApp = async (tx: Transaction, lote: Texto[]) => {
    await tx.exec(`SET LOCAL ROLE ${rol}`);
    const salida: Record<string, unknown>[][] = [];
    for (const q of lote) salida.push((await tx.query<Record<string, unknown>>(q.texto, q.params)).rows);
    return salida;
  };
  const una = async (q: Texto) => (await pg.transaction((tx) => comoApp(tx, [q])))[0] ?? [];
  const consulta = (partes: TemplateStringsArray, ...valores: unknown[]) => new ConsultaLocal(armar(partes, valores), una);

  const enTx = Object.assign((partes: TemplateStringsArray, ...valores: unknown[]) => new ConsultaLocal(armar(partes, valores), una), {
    query: (texto: string, params: Params = []) => new ConsultaLocal({ texto, params }, una),
    unsafe: (texto: string) => new Crudo(texto),
  });

  const sql = Object.assign(consulta, {
    query: (texto: string, params: Params = []) => new ConsultaLocal({ texto, params }, una),
    unsafe: (texto: string) => new Crudo(texto),
    transaction: async (lote: ConsultaLocal[] | ((tx: typeof enTx) => ConsultaLocal[])) => {
      const consultas = typeof lote === 'function' ? lote(enTx) : lote;
      return pg.transaction((tx) => comoApp(tx, consultas.map((q) => q.queryData)));
    },
  });
  return sql as unknown as SqlNeon;
}

/** Adaptador para db/migrar.mjs (varias sentencias sin params → exec). Corre como superusuario. */
function ejecutor(pg: PGlite) {
  return {
    async query(texto: string, params?: unknown[]) {
      if (params && params.length > 0) return { rows: (await pg.query<Record<string, unknown>>(texto, params)).rows };
      const resultados = await pg.exec(texto);
      return { rows: (resultados.at(-1)?.rows ?? []) as Record<string, unknown>[] };
    },
  };
}

export interface BaseLocal {
  /** Pásalo a crearApp({ sql }) o a consultarComoNegocio(sql, …). */
  sql: SqlNeon;
  /** Como el rol app_stripe (lo que usa el webhook de Stripe): pásalo a crearApp({ sqlStripe }). */
  sqlStripe: SqlNeon;
  /** Acceso crudo como superusuario (preparar datos en pruebas; se salta el RLS). */
  pg: PGlite;
  /** Archivos aplicados al crearla. */
  aplicadas: string[];
  cerrar(): Promise<void>;
}

export interface OpcionesBaseLocal {
  /** Semillas 9xxx (segundo negocio "Uñas Lupita" para probar aislamiento). Por defecto sí. */
  prueba?: boolean;
  /** false = base vacía: solo roles y migraciones, sin semillas (la demo T-090 hace nacer a El Güero desde el alta). Por defecto sí. */
  semillas?: boolean;
}

/**
 * Crea una base en memoria lista para la API: roles (app_clientes), migraciones y semillas, en ese orden.
 * Tarda ~1–3 s; créala una vez por archivo de pruebas (beforeAll).
 */
export async function crearBaseLocal(op: OpcionesBaseLocal = {}): Promise<BaseLocal> {
  // int8 y numeric como texto: así los entrega el driver de Neon (pg-types).
  const pg = await PGlite.create({
    extensions: { btree_gist },
    parsers: { [types.INT8]: (v: string) => v, [types.NUMERIC]: (v: string) => v },
  });
  const db = ejecutor(pg);
  await db.query(sqlRoles('app_clientes'));
  await db.query(sqlRoles('app_stripe'));
  const aplicadas = await aplicarMigraciones(db, { incluirPrueba: op.prueba ?? true, semillas: op.semillas ?? true });
  return { sql: sqlLocal(pg), sqlStripe: sqlLocal(pg, { rol: 'app_stripe' }), pg, aplicadas, cerrar: () => pg.close() };
}

/** Aplica otra vez lo que falte (o fuerza semillas) sobre una base local ya creada. */
export function reaplicar(pg: PGlite, op: { forzarSemillas?: boolean; prueba?: boolean } = {}): Promise<string[]> {
  return aplicarMigraciones(ejecutor(pg), { incluirPrueba: op.prueba ?? true, forzarSemillas: op.forzarSemillas ?? false });
}
