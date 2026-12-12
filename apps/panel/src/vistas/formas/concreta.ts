/**
 * Segunda parte del pendiente 6 · Las preguntas CONCRETAS van a la respuesta con su mejor forma, no a la escena
 * de la sección. "¿Cuál es mi margen?" → medidor (no las barras vendido/gastado de Ventas); "¿Quién vendió más?" →
 * ranking; "¿Qué citas hay hoy?" → línea del día; "¿Cuál es mi día más fuerte?" → mapa de calor; "¿Cómo voy?" →
 * tendencia; "¿Vendí más que la semana pasada?" → antes → ahora.
 * Solo si el catálogo sabe contestarla Y esa forma le queda al dato; si no, null y todo sigue igual (escenas, IA).
 * Tocar Citas / Ventas / pestañas no pasa por aquí: la navegación por secciones no cambia. Pura.
 */
import type { Datos } from '../../datos/ejemplo';
import type { RespuestaCompleta } from '../../datos/esquemas';
import { respuestaLocal } from '../../asistente/enrutar';
import { formaPedida, formasPosibles, type Forma } from './elegir';

export function respuestaConcreta(pregunta: string, d: Datos, ahora: Date = new Date()): { r: RespuestaCompleta; forma: Forma } | null {
  const forma = formaPedida(pregunta);
  if (!forma) return null;
  const r = respuestaLocal(pregunta, d, ahora);
  if (!r || r.sugeridas) return null;
  return formasPosibles(r, d).includes(forma) ? { r, forma } : null;
}
