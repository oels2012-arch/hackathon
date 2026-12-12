// Lecturas y escrituras del alta, como LOTES (transacción no interactiva, driver HTTP de Neon; specs/backend.md §2).
// Patrón de cada escritura: leer el avance (un lote) → decidir con lógica pura → mandar UN lote que empieza con
// `alta_tomar_version(v)`. Si otro canal cambió algo entre la lectura y la escritura, el candado falla (409) y el lote
// entero se deshace: nunca se escribe sobre una decisión vieja. Lo que necesita leer y escribir a la vez vive en SQL
// (alta_guardar, alta_decidir, alta_registrar_archivo, publicar_alta; ver 0301).
// Todo corre por porNegocio: el RLS limita cada consulta al negocio de la sesión (R29).
import type { Context } from 'hono';
import type { NeonQueryInTransaction } from '@neondatabase/serverless';
import { AvanceAltaEsquema, VocabularioEsquema, ligaDe, type ArchivoAlta, type AvanceAlta, type DatoAlta, type Vocabulario } from '@deskathon/shared';
import { FalloApi, porNegocio, validarSalida, type Entorno, type Fila, type SqlTx } from '../base';
import { faltantes, faltantesParaPublicar } from './faltantes';
import type { PasoAlta } from './tipos';
import { VOCABULARIO_GENERICO } from './vocabulario';

type Ctx = Context<Entorno>;

/** Las 4 consultas del avance. Van al FINAL de cada lote: así cada respuesta trae el avance ya escrito. */
export function consultasAvance(sql: SqlTx): NeonQueryInTransaction[] {
  return [
    sql`select id, paso, version, clientes_saltado from alta`,
    sql`select id, slug, nombre, vocabulario from negocio`,
    sql`select id, tipo, datos, estado, origen, confianza::float8 as confianza, archivo_id, reemplaza_id
          from alta_dato where estado <> 'descartado' order by orden`,
    sql`select id, nombre, tipo, bytes, estado, motivo_fallo, filas_omitidas, motivo_omitidas
          from archivo order by creado, id`,
  ];
}

/** En revisión falta todo lo necesario para publicar; en los demás pasos, lo del paso. */
export function faltantesDe(paso: PasoAlta, datos: DatoAlta[]) {
  if (paso === 'publicado') return [];
  return paso === 'revision' ? faltantesParaPublicar(datos) : faltantes(paso, datos);
}

/** Vocabulario vigente: el del borrador (el último, confirmado o propuesto) o el del negocio. */
function vocabularioDe(datos: DatoAlta[], delNegocio: unknown): Vocabulario {
  const v = [...datos].reverse().find((d) => d.tipo === 'vocabulario');
  for (const candidato of [v?.datos, delNegocio]) {
    const r = VocabularioEsquema.safeParse(candidato);
    if (r.success) return r.data;
  }
  return structuredClone(VOCABULARIO_GENERICO);
}

function mensajeArchivo(f: Fila): string | null {
  if (f.estado === 'fallo') return (f.motivo_fallo as string | null) ?? 'No pude leer este archivo.';
  const n = Number(f.filas_omitidas ?? 0);
  return n > 0 ? `No entraron ${n} filas: ${String(f.motivo_omitidas ?? '')}`.trim() : (f.motivo_omitidas as string | null) ?? null;
}

/** Arma el avance con las 4 últimas listas de filas de un lote. */
export function armarAvance(filas: Fila[][]): AvanceAlta {
  const [altas = [], negocios = [], datos = [], archivos = []] = filas.slice(-4);
  const a = altas[0];
  const n = negocios[0];
  if (!a || !n) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Este negocio no tiene un alta en curso.' });
  const vivos = datos as unknown as DatoAlta[];
  const paso = a.paso as PasoAlta;
  return validarSalida(AvanceAltaEsquema, {
    alta_id: a.id,
    negocio: { id: n.id, slug: n.slug, nombre: n.nombre },
    paso,
    version: Number(a.version),
    clientes_saltado: a.clientes_saltado,
    vocabulario: vocabularioDe(vivos, n.vocabulario),
    datos: vivos,
    archivos: archivos.map((f): ArchivoAlta => ({
      id: f.id as string, nombre: f.nombre as string, tipo: f.tipo as ArchivoAlta['tipo'], bytes: Number(f.bytes),
      estado: f.estado as ArchivoAlta['estado'], mensaje: mensajeArchivo(f), filas_omitidas: Number(f.filas_omitidas ?? 0),
    })),
    faltantes: faltantesDe(paso, vivos),
    liga: ligaDe(n.slug as string),
  });
}

/** SQLSTATE propios de 0301 (y de crear_negocio_alta) → error de la API en español. Otro error pasa tal cual. */
export function errorDeAlta(e: unknown): unknown {
  const err = e as { code?: unknown; message?: unknown } | null;
  switch (err?.code) {
    case 'AL409': return new FalloApi('CONFLICTO', { mensaje: 'El avance cambió; vuelve a leerlo.' });
    case 'AL423': return new FalloApi('CONFLICTO', { mensaje: 'Este negocio ya está publicado.' });
    case 'AL404': return new FalloApi('NO_ENCONTRADO', { mensaje: 'Este negocio no tiene un alta en curso.' });
    case 'AL400': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese dato ya no está por confirmar.' });
    case 'AL413': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ya subiste 10 archivos; es el máximo por alta.' });
    // T-039 (0805): el equipo se pasa del límite del plan. Mensaje de la base (plan y tope, sin datos internos);
    // `campos` le dice a la pantalla que abra el cambio de plan.
    case 'AL402': return new FalloApi('PROHIBIDO', {
      mensaje: String(err.message ?? 'Tu plan no permite más personas en el equipo.'),
      campos: [{ campo: 'plan', mensaje: 'limite_personas' }],
    });
    // Mensaje escrito por nosotros en 0301 (sin SQL ni datos internos).
    case 'AL422': return new FalloApi('DATOS_INVALIDOS', { mensaje: String(err.message ?? 'Todavía falta algo antes de publicar.') });
    case '22023': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Revisa el nombre del negocio.' });
    default: return e;
  }
}

/** Un lote propio (lectura) con el avance al final. */
export async function leerAvance(c: Ctx): Promise<AvanceAlta> {
  try {
    return armarAvance(await porNegocio(c, consultasAvance));
  } catch (e) {
    throw errorDeAlta(e);
  }
}

/**
 * Escritura con candado de versión: [alta_tomar_version(v), ...escrituras, ...avance] en UN lote.
 * Devuelve las filas de cada escritura (en orden) y el avance ya actualizado.
 */
export async function escribir(
  c: Ctx, version: number, escrituras: (sql: SqlTx) => NeonQueryInTransaction[],
): Promise<{ filas: Fila[][]; avance: AvanceAlta }> {
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [sql`select alta_tomar_version(${version}) as version`, ...escrituras(sql), ...consultasAvance(sql)]);
  } catch (e) {
    throw errorDeAlta(e);
  }
  return { filas: filas.slice(1, -4), avance: armarAvance(filas) };
}

/** Si el alta ya terminó, no se escribe nada más. */
export function exigirEnAlta(a: AvanceAlta): void {
  if (a.paso === 'publicado') throw new FalloApi('CONFLICTO', { mensaje: 'Este negocio ya está publicado.' });
}
