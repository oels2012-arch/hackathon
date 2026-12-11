/**
 * Forma única de los errores de todas las APIs (R17):
 *   { error: { codigo, mensaje, rastreo } }
 * El mensaje va en español y nunca lleva detalles internos (stack, SQL, llaves).
 */
import { z } from 'zod';

/** Catálogo de códigos con su estado HTTP y su mensaje por defecto (español, sin jerga). */
export const CATALOGO_ERRORES = {
  NO_AUTORIZADO: { estado: 401, mensaje: 'Necesitas iniciar sesión para ver esto.' },
  PROHIBIDO: { estado: 403, mensaje: 'No tienes permiso para hacer esto.' },
  NO_ENCONTRADO: { estado: 404, mensaje: 'No encontramos lo que buscas.' },
  DATOS_INVALIDOS: { estado: 400, mensaje: 'Algunos datos no son válidos. Revísalos e intenta de nuevo.' },
  AVISO_INVALIDO: { estado: 422, mensaje: 'El aviso no cumple el contrato.' },
  CONFLICTO: { estado: 409, mensaje: 'Esto choca con algo que ya existe (por ejemplo, un horario ocupado).' },
  DEMASIADAS_PETICIONES: { estado: 429, mensaje: 'Vas muy rápido. Espera un momento e intenta de nuevo.' },
  IA_NO_DISPONIBLE: { estado: 503, mensaje: 'El asistente no está disponible por ahora. Intenta en un momento.' },
  INTERNO: { estado: 500, mensaje: 'Algo salió mal de nuestro lado. Ya quedó registrado.' },
} as const satisfies Record<string, { estado: number; mensaje: string }>;

export type CodigoError = keyof typeof CATALOGO_ERRORES;

export const CODIGOS_ERROR = Object.keys(CATALOGO_ERRORES) as [CodigoError, ...CodigoError[]];

export const CodigoErrorEsquema = z.enum(CODIGOS_ERROR);

export const ErrorApiEsquema = z.object({
  error: z.object({
    codigo: CodigoErrorEsquema,
    mensaje: z.string().min(1),
    rastreo: z.string().min(1),
    /** Solo para DATOS_INVALIDOS: qué campo falló y por qué (mensajes de validación, nunca internos). */
    campos: z.array(z.object({ campo: z.string(), mensaje: z.string() })).optional(),
  }),
});
export type ErrorApi = z.infer<typeof ErrorApiEsquema>;

/** Arma el cuerpo de error con el mensaje del catálogo (o uno propio, también en español). */
export function crearErrorApi(
  codigo: CodigoError,
  rastreo: string,
  opciones: { mensaje?: string; campos?: { campo: string; mensaje: string }[] } = {},
): ErrorApi {
  const cuerpo: ErrorApi = {
    error: { codigo, mensaje: opciones.mensaje ?? CATALOGO_ERRORES[codigo].mensaje, rastreo },
  };
  if (opciones.campos && opciones.campos.length > 0) cuerpo.error.campos = opciones.campos;
  return cuerpo;
}

/** Estado HTTP que corresponde a un código. */
export function estadoHttp(codigo: CodigoError): number {
  return CATALOGO_ERRORES[codigo].estado;
}

/** Convierte los problemas de zod en la lista `campos` (ruta con puntos + mensaje). */
export function camposDesdeZod(error: z.ZodError): { campo: string; mensaje: string }[] {
  return error.issues.map((i) => ({ campo: i.path.map(String).join('.') || '(raíz)', mensaje: i.message }));
}
