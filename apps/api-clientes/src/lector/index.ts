/**
 * Cajón `lector/` — dueño: Diego (T-021, R16–R22, R30–R32). Lee lo que el dueño ya tiene y solo PROPONE.
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'lector'); formas en apps/shared/src/alta.ts.
 *
 * POST /alta/archivos: revisar (tamaño, tipo por bytes, 10 por alta) → guardar en el puerto Archivos → leer:
 *   - foto o PDF: IA dentro de `llamarIA` (20 s, 1 reintento solo si no pudo cobrar: `reintentableIA`, corte propio).
 *     El puerto es el inyectado (local/pruebas) o, en el Worker, OpenRouter con la llave propia del Lector
 *     (`OPENROUTER_LLAVE_LECTOR`, tarea `lector_foto`, tope y bitácora de T-012). Sin llave, sin saldo, con tope o
 *     con el proveedor caído: el archivo queda "no se pudo leer" con FRASES_SIN_IA.lector (sube Excel o escríbelo);
 *   - Excel o CSV: SIN IA (SheetJS + columnas por encabezado).
 * → un lote: alta_registrar_archivo + propuestos (origen lector) + avance. Nunca escribe en las tablas finales (R20).
 * Si la lectura falla, el archivo queda "no se pudo leer" y el alta sigue con preguntas (R21).
 * Registros: solo conteos, tipos y rastreo; nunca nombres, teléfonos ni contenido (R32).
 * El cuerpo es JSON con base64: el candado CSRF de la API solo deja pasar JSON.
 *
 * Seguridad (docs/seguridad-plataforma.md S34, S35, S43 → A36, A45):
 *   - lo que trae el archivo es DATO: viaja como imagen/archivo en el mensaje del usuario, nunca en las instrucciones;
 *   - la salida del modelo pasa por la forma fija `ExtraccionIAEsquema` (zod, quita campos de más) antes de usarse;
 *   - tope de tamaño (10 MB), tipo por bytes y máximo de páginas del PDF (tipos.ts);
 *   - nada se guarda en las tablas finales: todo entra PROPUESTO y el dueño lo confirma.
 */
import { Hono, type Context } from 'hono';
import { ArchivoSubidoEsquema, ExtraccionIAEsquema, SubirArchivoEntradaEsquema, type AvanceAlta, type ExtraccionIA } from '@deskathon/shared';
import {
  FalloApi, FalloOpenRouter, FRASES_SIN_IA, iaOpenRouterDe, interruptor, llamarIA, porNegocio, puertosDe, reintentableIA, registrarEn,
  requiereSesion, validarCuerpo, validarSalida, type Entorno, type IA,
} from '../base';
import { iaSinConectar } from '../base/puertos';
import { armarAvance, consultasAvance, errorDeAlta, exigirEnAlta, leerAvance } from '../alta/avance';
import { LIMITE_ARCHIVOS } from '../alta/herramientas';
import { propuestasDeExtraccion, resumenOmitidas, type NuevoDato } from '../alta/propuestas';
import { csvATexto, xlsxACsv } from './excel';
import { tablaAExtraccion } from './tabla';
import { aBase64, deBase64, revisarArchivo, LIMITE_BYTES, type TipoArchivo } from './tipos';

export { marcarAceptado, marcarAceptadoEn } from './aceptado';

export const TIEMPO_LECTURA_MS = 20_000;
export const MENSAJE_FALLO = 'No pude leer este archivo. Seguimos con preguntas.';
/** R17 (T-012): sin IA, ofrece subir Excel o escribirlo. */
export const MENSAJE_SIN_IA = FRASES_SIN_IA.lector;
export const MENSAJE_SIN_COLUMNAS = 'No encontré columnas que entienda (nombre y teléfono, o servicio y precio). Seguimos con preguntas.';
/** Corte propio: si la IA del Lector falla seguido, no tumba la de otros agentes. */
const corteLector = interruptor('lector');

export const lector = new Hono<Entorno>();

type Lectura = { ok: true; extraccion: ExtraccionIA; cortado: boolean } | { ok: false; motivo: string; causa: string };

/**
 * IA del Lector: la inyectada (local y pruebas) o OpenRouter con la llave propia del Lector. Sin llave: sin IA.
 * El negocio de la sesión (tope diario y bitácora) lo pone `requiereSesion`.
 */
export function iaDelLector(c: Context<Entorno>): IA {
  const inyectada = c.get('ia');
  if (inyectada) return inyectada;
  const llave = c.env?.OPENROUTER_LLAVE_LECTOR;
  return llave ? iaOpenRouterDe(c, { lector: llave }) : iaSinConectar;
}

/** Por qué no hubo IA, como código fijo para el log (sin texto del archivo ni de la respuesta). */
export function causaSinIA(e: unknown): string {
  let x: unknown = e;
  for (let i = 0; i < 4 && x; i++) {
    if (x instanceof FalloOpenRouter) return `proveedor_${x.resultado}`;
    if (typeof x === 'string') {
      if (x === 'IA sin conectar') return 'sin_llave';
      if (x === 'corte abierto') return 'corte';
      if (/^(tope:[a-z_]+|sin_saldo|sin_base)$/.test(x)) return x;
      return 'otro';
    }
    if (x instanceof Error && x.name === 'TiempoAgotado') return 'tiempo';
    x = x instanceof Error ? x.cause : undefined;
  }
  return 'otro';
}

async function leer(c: Context<Entorno>, tipo: TipoArchivo, bytes: Uint8Array, a: AvanceAlta, archivoId: string): Promise<Lectura> {
  try {
    if (tipo === 'excel' || tipo === 'csv') {
      const t = tipo === 'excel' ? await xlsxACsv(bytes) : csvATexto(bytes);
      const r = tablaAExtraccion(t.texto);
      return r.reconocida ? { ok: true, extraccion: r.extraccion, cortado: t.cortado } : { ok: false, motivo: MENSAJE_SIN_COLUMNAS, causa: 'sin_columnas' };
    }
    const ia = iaDelLector(c);
    const crudo = await llamarIA(
      (senal) => ia.extraer({ tipo, contenido: aBase64(bytes), vocabulario: a.vocabulario, archivoId }, senal),
      { timeoutMs: TIEMPO_LECTURA_MS, reintentos: 1, baseMs: 200, corte: corteLector, reintentable: reintentableIA },
    );
    // A45: forma fija. Lo que el modelo agregue de más (órdenes, estados, "publicar") se descarta aquí.
    const r = ExtraccionIAEsquema.safeParse(crudo);
    return r.success ? { ok: true, extraccion: r.data, cortado: false } : { ok: false, motivo: MENSAJE_FALLO, causa: 'forma_invalida' };
  } catch (e) {
    if (e instanceof FalloApi && e.codigo === 'IA_NO_DISPONIBLE') return { ok: false, motivo: MENSAJE_SIN_IA, causa: `sin_ia:${causaSinIA(e.cause)}` };
    return { ok: false, motivo: MENSAJE_FALLO, causa: e instanceof FalloApi ? e.codigo : 'no_se_pudo_preparar' };
  }
}

lector.post('/alta/archivos', requiereSesion, async (c) => {
  // R17: el tamaño se revisa ANTES de leer el cuerpo (base64 ≈ 4/3 del archivo) y otra vez ya decodificado.
  if (Number(c.req.header('content-length') ?? '0') > Math.ceil((LIMITE_BYTES * 4) / 3) + 64 * 1024) {
    throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'El archivo pesa más de 10 MB.' });
  }
  const e = await validarCuerpo(c, SubirArchivoEntradaEsquema);
  const bytes = deBase64(e.contenido_base64);
  const t = revisarArchivo(bytes);
  const a = await leerAvance(c);
  exigirEnAlta(a);
  if (a.archivos.length >= LIMITE_ARCHIVOS) {
    throw new FalloApi('DATOS_INVALIDOS', { mensaje: `Ya subiste ${LIMITE_ARCHIVOS} archivos; es el máximo por alta.` });
  }

  // R16: guardado ligado a su negocio y su alta.
  const id = crypto.randomUUID();
  const llave = `${a.negocio.id}/${a.alta_id}/${id}`;
  await puertosDe(c).archivos.guardar(llave, bytes, t.mime);

  const lectura = await leer(c, t.tipo, bytes, a, id); // R11: la bitácora de IA lleva este id
  const nombre = e.nombre.replace(/[\\/\u0000-\u001f]/g, '_');
  let nuevos: NuevoDato[] = [];
  let omitidas: { total: number; motivo: string | null } = { total: 0, motivo: null };
  if (lectura.ok) {
    const p = propuestasDeExtraccion(lectura.extraccion, a.datos);
    nuevos = p.nuevos;
    omitidas = resumenOmitidas(p.omitidas);
    if (lectura.cortado) omitidas.motivo = [omitidas.motivo, 'el archivo traía más de 2,000 filas y solo leí las primeras'].filter(Boolean).join('; ');
  }

  let filas;
  try {
    filas = await porNegocio(c, (sql) => [
      sql`select alta_registrar_archivo(${id}, ${nombre}, ${t.tipo}, ${bytes.length}, ${llave}, ${lectura.ok ? 'leido' : 'fallo'},
            ${lectura.ok ? null : lectura.motivo}, ${omitidas.total}, ${omitidas.motivo}) as id`,
      // R20: todo lo extraído entra PROPUESTO, con su confianza y de qué archivo salió.
      sql`insert into alta_dato (negocio_id, alta_id, tipo, datos, estado, origen, archivo_id, confianza, reemplaza_id)
          select a.negocio_id, a.id, x.tipo, x.datos, 'propuesto', 'lector', ${id}::uuid, x.confianza, x.reemplaza_id
            from alta a, jsonb_to_recordset(${JSON.stringify(nuevos)}::jsonb) as x(tipo text, datos jsonb, confianza numeric, reemplaza_id uuid)
          returning id`,
      ...consultasAvance(sql),
    ]);
  } catch (err) {
    throw errorDeAlta(err);
  }
  const avance = armarAvance(filas);
  const archivo = avance.archivos.find((x) => x.id === id);
  if (!archivo) throw new FalloApi('INTERNO', { causa: 'archivo sin registrar' });

  const porTipo = nuevos.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.tipo]: (acc[d.tipo] ?? 0) + 1 }), {});
  if (lectura.ok) registrarEn(c, 'info', 'lector_leido', { archivo_id: id, tipo: t.tipo, bytes: bytes.length, propuestas: porTipo, omitidas: omitidas.total });
  else registrarEn(c, 'aviso', 'lector_fallo', { archivo_id: id, tipo: t.tipo, causa: lectura.causa });

  return c.json(validarSalida(ArchivoSubidoEsquema, {
    archivo,
    nuevas: (filas[1] ?? []).map((f) => f.id),
    avance,
  }), lectura.ok ? 201 : 200);
});
