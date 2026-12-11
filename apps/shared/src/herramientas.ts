/**
 * Herramientas del Asistente del dueño (adr/0006). Un solo agente, dos modos: `panel` (Eddy) y `alta` (Diego).
 * Se definen UNA vez aquí y son neutrales al proveedor: hoy las usa ElevenLabs Agents (client tools);
 * en la fase 2, un modelo local con tool calling. `jsonSchemaDe()` da el JSON Schema para registrarlas.
 * Regla: las herramientas solo piden o muestran datos; la IA no decide nada importante sin el dueño.
 */
import { z } from 'zod';
import { VistaPorRutaEsquema, RespuestaPanelEsquema } from './vistas';

export const MODOS_ASISTENTE = ['panel', 'alta'] as const;
export const ModoAsistenteEsquema = z.enum(MODOS_ASISTENTE);
export type ModoAsistente = z.infer<typeof ModoAsistenteEsquema>;

/** Giros con plantilla (palabras + ejemplos). `otro` = el dueño escribe sus palabras. */
export const GIROS = ['barberia', 'unas', 'pestanas_cejas', 'estetica', 'spa', 'masajes', 'tatuajes', 'dentista', 'consultorio', 'otro'] as const;
export const GiroEsquema = z.enum(GIROS);

const Periodo = z.enum(['hoy', 'semana', 'mes']).describe('Periodo de tiempo de la pregunta');

/** Modo panel (Eddy): la pregunta del dueño se vuelve pantalla. */
export const HERRAMIENTAS_PANEL = {
  mostrar_vista: {
    descripcion: 'Abre una de las 4 vistas del panel, con filtros opcionales.',
    parametros: z.object({
      vista: VistaPorRutaEsquema,
      periodo: Periodo.optional(),
      persona_id: z.string().optional().describe('Filtrar por una persona del equipo'),
    }),
  },
  responder_en_pantalla: {
    descripcion: 'Muestra la respuesta a una pregunta como cifra, gráfica o lista (no como párrafo).',
    parametros: RespuestaPanelEsquema.omit({ datos: true }).extend({
      consulta: z.enum(['ventas', 'citas', 'clientes_nuevos', 'cancelaciones', 'ocupacion']).describe('Qué dato pedir a la API'),
      periodo: Periodo,
      agrupar_por: z.enum(['dia', 'persona', 'servicio']).optional(),
    }),
  },
} as const;

/** Modo alta (Diego): guía el alta y solo pregunta lo que falta (la lista de faltantes es una regla, no IA). */
export const HERRAMIENTAS_ALTA = {
  aplicar_plantilla: {
    descripcion: 'Aplica la plantilla del giro (palabras y ejemplos) cuando el dueño dice a qué se dedica.',
    parametros: z.object({ giro: GiroEsquema }),
  },
  guardar_dato: {
    descripcion: 'Guarda un dato que dijo el dueño en su ficha.',
    parametros: z.object({
      campo: z.enum(['nombre', 'zona_horaria', 'persona', 'servicio', 'horario', 'lugar', 'vocabulario']),
      valor: z.record(z.string(), z.unknown()).describe('Valor según el campo, validado por la API con el contrato'),
    }),
  },
  pedir_archivo: {
    descripcion: 'Pide al dueño subir su lista de precios, foto, PDF o Excel para que el Lector la lea.',
    parametros: z.object({ que: z.enum(['precios', 'horarios', 'clientes']) }),
  },
  siguiente_pregunta: {
    descripcion: 'Consulta qué falta en la ficha (regla de la API) para preguntar solo eso.',
    parametros: z.object({}),
  },
} as const;

export const HERRAMIENTAS = { panel: HERRAMIENTAS_PANEL, alta: HERRAMIENTAS_ALTA } as const;

/** Lista lista para registrar en el proveedor: nombre, descripción y JSON Schema de parámetros. */
export function jsonSchemaDe(modo: ModoAsistente) {
  return Object.entries(HERRAMIENTAS[modo]).map(([nombre, h]) => ({
    nombre,
    descripcion: h.descripcion,
    parametros: z.toJSONSchema(h.parametros as z.ZodType),
  }));
}
