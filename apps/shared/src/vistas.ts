/**
 * Vistas del panel del dueño (producto 3, Eddy). GET /panel/vistas/:vista
 * Las vistas agenda, clientes, lista_espera y ventas dependen de tablas que aún definen sus dueños
 * (cita → Reservas, lista_espera → Llenahuecos); su forma de datos queda pendiente del dueño.
 * `respuesta` es lo que devuelve el orbe (POST /panel/preguntar): una pantalla, no un párrafo.
 */
import { z } from 'zod';

export const VISTAS_PANEL = ['agenda', 'clientes', 'lista_espera', 'ventas', 'respuesta'] as const;
export const VistaPanelEsquema = z.enum(VISTAS_PANEL);
export type VistaPanel = z.infer<typeof VistaPanelEsquema>;

/** Vistas que se piden por ruta (respuesta solo sale de /panel/preguntar). */
export const VISTAS_POR_RUTA = ['agenda', 'clientes', 'lista_espera', 'ventas'] as const satisfies readonly VistaPanel[];
export const VistaPorRutaEsquema = z.enum(VISTAS_POR_RUTA);

/** Pantalla que arma el agente del panel a partir de una pregunta del dueño. */
export const RespuestaPanelEsquema = z.object({
  tipo: z.enum(['cifra', 'grafica', 'lista']),
  titulo: z.string().min(1).max(80),
  /** Una frase-insight, no un párrafo. */
  frase: z.string().min(1).max(160),
  /** Forma según `tipo`; la fija el dueño del panel (Eddy). */
  datos: z.unknown(),
});
export type RespuestaPanel = z.infer<typeof RespuestaPanelEsquema>;

export const PreguntaPanelEsquema = z.object({
  pregunta: z.string().trim().min(1, 'Escribe tu pregunta.').max(500, 'La pregunta es muy larga.'),
});
export type PreguntaPanel = z.infer<typeof PreguntaPanelEsquema>;

/** Qué dueño define la forma de datos de cada vista y de qué tablas sale. */
export const DEFINICION_VISTAS: Record<VistaPanel, { dueno: 'Eddy' | 'Diego'; fuente: string; datos: 'pendiente del dueño' | 'definido' }> = {
  agenda: { dueno: 'Eddy', fuente: 'cita (Reservas, Diego)', datos: 'pendiente del dueño' },
  clientes: { dueno: 'Eddy', fuente: 'cliente', datos: 'pendiente del dueño' },
  lista_espera: { dueno: 'Eddy', fuente: 'lista_espera, oferta (Llenahuecos, Diego)', datos: 'pendiente del dueño' },
  ventas: { dueno: 'Eddy', fuente: 'cita + servicio', datos: 'pendiente del dueño' },
  respuesta: { dueno: 'Eddy', fuente: 'agente del panel', datos: 'definido' },
};
