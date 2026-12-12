/**
 * Errores: una sola forma `{ error: { codigo, mensaje, rastreo } }` (catálogo de @deskathon/shared).
 * Nunca se manda stack, SQL ni llaves al cliente; el detalle va al log con el rastreo.
 */
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import { camposDesdeZod, crearErrorApi, estadoHttp, type CodigoError } from '@deskathon/shared';
import { HEADER_RASTREO, rastreoDesde, registrar } from './rastreo';
import type { Entorno } from './tipos';

export type Campo = { campo: string; mensaje: string };

/** Error de negocio que la API sabe contestar. */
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

const POR_ESTADO: Partial<Record<number, CodigoError>> = {
  400: 'DATOS_INVALIDOS', 401: 'NO_AUTORIZADO', 403: 'PROHIBIDO', 404: 'NO_ENCONTRADO', 409: 'CONFLICTO', 429: 'DEMASIADAS_PETICIONES',
};

function codigoPorEstado(estado: number): CodigoError {
  return POR_ESTADO[estado] ?? (estado >= 400 && estado < 500 ? 'DATOS_INVALIDOS' : 'INTERNO');
}

function rastreoDe(c: Context<Entorno>): string {
  const id = c.get('rastreo') ?? rastreoDesde(c.req.header(HEADER_RASTREO));
  c.set('rastreo', id);
  return id;
}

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
    codigo = 'INTERNO'; // un .parse() sin envolver: nunca es culpa del cliente
  } else if (err instanceof HTTPException) {
    codigo = codigoPorEstado(err.status);
  } else {
    codigo = 'INTERNO';
  }
  const causa = err instanceof FalloApi ? err.cause : undefined;
  registrar(c, codigo === 'INTERNO' ? 'error' : 'aviso', 'error', {
    codigo,
    ruta: c.req.path,
    detalle: err instanceof Error ? err.message : String(err),
    stack: codigo === 'INTERNO' && err instanceof Error ? err.stack : undefined,
    causa: causa instanceof Error ? causa.message : causa === undefined ? undefined : String(causa),
  });
  return responderError(c, codigo, opciones);
};

export const noEncontrado: NotFoundHandler<Entorno> = (c) => responderError(c, 'NO_ENCONTRADO');

export { camposDesdeZod as camposDe };
