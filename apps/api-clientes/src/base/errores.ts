/**
 * Errores (R17): una sola forma para todo `{ error: { codigo, mensaje, rastreo } }`.
 * Nunca se manda stack, SQL ni llaves al cliente; el detalle va al log con el rastreo.
 */
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import { camposDesdeZod, crearErrorApi, estadoHttp, type CodigoError } from '@deskathon/shared';
import { HEADER_RASTREO, rastreoDesde, registrar } from './rastreo';
import type { Entorno } from './tipos';

type Campo = { campo: string; mensaje: string };

/** Error de negocio que la API sabe contestar. Lánzalo desde cualquier cajón. */
export class FalloApi extends Error {
  readonly codigo: CodigoError;
  readonly campos?: Campo[];
  readonly mensajeCliente?: string;
  constructor(codigo: CodigoError, opciones: { mensaje?: string; campos?: Campo[]; causa?: unknown } = {}) {
    super(opciones.mensaje ?? codigo, opciones.causa === undefined ? undefined : { cause: opciones.causa });
    this.name = 'FalloApi';
    this.codigo = codigo;
    this.campos = opciones.campos;
    this.mensajeCliente = opciones.mensaje;
  }
}

/** Valida con un esquema de @deskathon/shared; si no pasa, lanza DATOS_INVALIDOS con los campos. */
export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new FalloApi('DATOS_INVALIDOS', { campos: camposDesdeZod(r.error) });
  return r.data;
}

/**
 * Valida lo que la API va a RESPONDER. Si no cuadra es culpa nuestra (datos o código), no del cliente:
 * lanza INTERNO (500) sin listar campos; el detalle va solo al log.
 */
export function validarSalida<T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new FalloApi('INTERNO', { causa: new Error(`salida inválida: ` + JSON.stringify(camposDesdeZod(r.error))) });
  return r.data;
}

/** Lee el cuerpo JSON y lo valida. JSON roto = DATOS_INVALIDOS. */
export async function validarCuerpo<T extends z.ZodType>(c: Context<Entorno>, esquema: T): Promise<z.infer<T>> {
  let datos: unknown;
  try {
    datos = await c.req.json();
  } catch {
    throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'El cuerpo de la petición no es JSON válido.' });
  }
  return validar(esquema, datos);
}

/**
 * "Servicio externo caído" (Composio, Stripe, Meta…): 503 con un mensaje propio. El catálogo compartido
 * (@deskathon/shared) aún no tiene un código genérico; mientras, se usa IA_NO_DISPONIBLE (503). Cuando exista
 * `SERVICIO_NO_DISPONIBLE` en shared (pide el sí de Eddy y Diego), solo se cambia aquí.
 */
export function servicioExternoCaido(mensaje = 'Este servicio no está disponible por ahora. Intenta en un momento.', causa?: unknown): FalloApi {
  return new FalloApi('IA_NO_DISPONIBLE', { mensaje, causa });
}

function codigoPorEstado(estado: number): CodigoError {
  if (estado === 401) return 'NO_AUTORIZADO';
  if (estado === 403) return 'PROHIBIDO';
  if (estado === 404) return 'NO_ENCONTRADO';
  if (estado === 409) return 'CONFLICTO';
  if (estado === 429) return 'DEMASIADAS_PETICIONES';
  if (estado >= 400 && estado < 500) return 'DATOS_INVALIDOS';
  return 'INTERNO';
}

function rastreoDe(c: Context<Entorno>): string {
  const id = c.get('rastreo') ?? rastreoDesde(c.req.header(HEADER_RASTREO));
  c.set('rastreo', id);
  return id;
}

/** Responde con la forma única. */
export function responderError(c: Context<Entorno>, codigo: CodigoError, opciones: { mensaje?: string; campos?: Campo[] } = {}) {
  const id = rastreoDe(c);
  c.header(HEADER_RASTREO, id);
  return c.json(crearErrorApi(codigo, id, opciones), estadoHttp(codigo) as ContentfulStatusCode);
}

export const alFallar: ErrorHandler<Entorno> = (err, c) => {
  const id = rastreoDe(c);
  let codigo: CodigoError;
  let opciones: { mensaje?: string; campos?: Campo[] } = {};
  if (err instanceof FalloApi) {
    codigo = err.codigo;
    opciones = codigo === 'INTERNO' ? {} : { mensaje: err.mensajeCliente, campos: err.campos };
  } else if (err instanceof z.ZodError) {
    // Un ZodError suelto es un .parse() sin envolver (casi siempre de salida). Entradas: usa validar().
    codigo = 'INTERNO';
  } else if (err instanceof HTTPException) {
    codigo = codigoPorEstado(err.status);
  } else {
    codigo = 'INTERNO';
  }
  const causa = err instanceof FalloApi ? err.cause : undefined;
  registrar(codigo === 'INTERNO' || codigo === 'IA_NO_DISPONIBLE' ? 'error' : 'aviso', 'error', {
    rastreo: id,
    codigo,
    ruta: c.req.path,
    detalle: err instanceof Error ? err.message : String(err),
    stack: codigo === 'INTERNO' && err instanceof Error ? err.stack : undefined,
    causa: causa instanceof Error ? causa.message : causa === undefined ? undefined : String(causa),
  });
  return responderError(c, codigo, opciones);
};

export const noEncontrado: NotFoundHandler<Entorno> = (c) => responderError(c, 'NO_ENCONTRADO');
