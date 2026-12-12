/**
 * Cliente de api-interna, sin dependencias del navegador para poder probarlo.
 * Solo rutas que existen en RUTAS_INTERNAS (apps/shared/src/vistas-internas.ts):
 *   POST /sesion/demo · GET /yo · GET /metricas/resumen · GET /metricas/por-dia · GET /negocios · GET /eventos
 * Toda respuesta se valida con los esquemas zod de @deskathon/shared antes de pintarse.
 */
import { z } from 'zod';
import { ErrorApiEsquema, VistaEvento, VistaNegocio, VistaPorDia, VistaResumen, YoInterno } from '@deskathon/shared';

/** Error que la pantalla sabe pintar. `estado` 0 = sin red. */
export class FalloInterno extends Error {
  constructor(readonly estado: number, readonly codigo: string, mensaje: string) {
    super(mensaje);
  }
  get sinRed() { return this.estado === 0; }
  get sinSesion() { return this.estado === 401; }
}

/** Transporte: devuelve estado + JSON crudo. El de ejemplo imita al de verdad (mismas formas). */
export type Transporte = (metodo: 'GET' | 'POST', ruta: string) => Promise<{ estado: number; json: unknown }>;

const MSG_RARO = 'Algo salió mal de nuestro lado. Intenta en un momento.';
const MSG_SIN_RED = 'No hay conexión con la operación interna. Revisa tu internet e intenta de nuevo.';

export const SesionDemo = z.object({ ok: z.literal(true), rol: z.literal('interno') });

export function crearCliente(dameTransporte: () => Promise<Transporte>) {
  async function pedir<T>(esquema: z.ZodType<T>, metodo: 'GET' | 'POST', ruta: string): Promise<T> {
    let res: { estado: number; json: unknown };
    try {
      res = await (await dameTransporte())(metodo, ruta);
    } catch {
      throw new FalloInterno(0, 'SIN_RED', MSG_SIN_RED);
    }
    if (res.estado >= 200 && res.estado < 300) {
      const ok = esquema.safeParse(res.json);
      if (ok.success) return ok.data;
      throw new FalloInterno(500, 'RESPUESTA_RARA', MSG_RARO);
    }
    const err = ErrorApiEsquema.safeParse(res.json);
    if (err.success) throw new FalloInterno(res.estado, err.data.error.codigo, err.data.error.mensaje);
    throw new FalloInterno(res.estado, 'INTERNO', MSG_RARO);
  }

  return {
    entrarDemo: () => pedir(SesionDemo, 'POST', '/sesion/demo'),
    yo: () => pedir(YoInterno, 'GET', '/yo'),
    /** Sin fechas: api-interna usa sus últimos 30 días hasta hoy (su reloj), así no se mezclan husos. */
    resumen: () => pedir(VistaResumen, 'GET', '/metricas/resumen'),
    porDia: () => pedir(z.array(VistaPorDia), 'GET', '/metricas/por-dia'),
    negocios: () => pedir(z.array(VistaNegocio), 'GET', '/negocios'),
    /** Eventos sueltos, de lo nuevo a lo viejo (api-interna acepta 1–50). */
    eventos: (limite = 8) => pedir(z.array(VistaEvento), 'GET', `/eventos?limite=${limite}`),
  };
}
export type Cliente = ReturnType<typeof crearCliente>;
