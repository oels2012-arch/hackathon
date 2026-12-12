/**
 * Formas de datos de las vistas del panel (T-030, design §3).
 * Viven aquí mientras Diego da el sí para moverlas a `apps/shared/src/vistas.ts` (tarea 1).
 * Dinero en centavos + moneda. Fechas ISO.
 */
import { z } from 'zod';
import { RespuestaPanelEsquema, EstadoCitaPanelEsquema } from '@deskathon/shared';

const Id = z.string().min(1);
const Iso = z.string().min(10);

// Mismos estados que la base y apps/shared (confirmada · atendida · cancelada · no_vino).
export const EstadoCitaEsquema = EstadoCitaPanelEsquema;

export const VistaAgendaEsquema = z.object({
  dia: Iso,
  personas: z.array(
    z.object({
      id: Id,
      nombre: z.string(),
      abre: z.string(),
      cierra: z.string(),
      citas: z.array(z.object({ id: Id, inicio: Iso, fin: Iso, cliente: z.string(), servicio: z.string(), estado: EstadoCitaEsquema })),
      huecos: z.array(z.object({ inicio: Iso, fin: Iso })),
    }),
  ),
});
export type VistaAgenda = z.infer<typeof VistaAgendaEsquema>;

export const VistaClientesEsquema = z.object({
  activos_mes: z.number().int().nonnegative(),
  activos_mes_anterior: z.number().int().nonnegative(),
  frecuentes: z.array(z.object({ id: Id, nombre: z.string(), visitas: z.number().int(), ultima: Iso })),
  no_han_vuelto: z.array(z.object({ id: Id, nombre: z.string(), ultima: Iso, dias: z.number().int() })),
});
export type VistaClientes = z.infer<typeof VistaClientesEsquema>;

export const OfertaEsquema = z.object({
  id: Id,
  cliente: z.string(),
  persona: z.string(),
  servicio: z.string(),
  inicio: Iso,
  estado: z.enum(['pendiente', 'aprobada', 'rechazada']),
});
export type Oferta = z.infer<typeof OfertaEsquema>;

export const VistaListaEsperaEsquema = z.object({
  ofertas_pendientes: z.array(OfertaEsquema),
  personas: z.array(z.object({ id: Id, nombre: z.string(), servicio: z.string(), desde: Iso, preferencia: z.string().nullable() })),
});
export type VistaListaEspera = z.infer<typeof VistaListaEsperaEsquema>;

const Monto = z.number().int();
const Punto = z.object({ etiqueta: z.string(), valor: Monto });

export const PeriodoEsquema = z.enum(['hoy', 'semana', 'mes']);
export type Periodo = z.infer<typeof PeriodoEsquema>;

export const VistaVentasEsquema = z.object({
  periodo: PeriodoEsquema,
  moneda: z.string().length(3),
  total: Monto,
  total_anterior: Monto,
  citas: z.number().int(),
  por_dia: z.array(Punto),
  por_persona: z.array(Punto),
  por_servicio: z.array(Punto),
});
export type VistaVentas = z.infer<typeof VistaVentasEsquema>;

/** `respuesta.datos` según `tipo`. */
export const DatosCifraEsquema = z.object({
  valor: z.number(),
  unidad: z.enum(['dinero', 'numero', 'porcentaje']),
  moneda: z.string().length(3).optional(),
  comparacion: z.object({ valor: z.number(), etiqueta: z.string() }).optional(),
});
export const DatosGraficaEsquema = z.object({
  forma: z.enum(['barras', 'linea']),
  unidad: z.enum(['dinero', 'numero']),
  moneda: z.string().length(3).optional(),
  puntos: z.array(z.object({ etiqueta: z.string(), valor: z.number() })).min(1),
});
export const DatosListaEsquema = z.object({
  filas: z.array(z.object({ texto: z.string(), detalle: z.string().optional() })),
  /** Si viene, la lista se pinta como tabla (huecos, citas, clientes). */
  tabla: z.object({ encabezados: z.array(z.string()).min(1), filas: z.array(z.array(z.string())) }).optional(),
});

export const RespuestaCompletaEsquema = z.discriminatedUnion('tipo', [
  RespuestaPanelEsquema.extend({ tipo: z.literal('cifra'), datos: DatosCifraEsquema }),
  RespuestaPanelEsquema.extend({ tipo: z.literal('grafica'), datos: DatosGraficaEsquema }),
  RespuestaPanelEsquema.extend({ tipo: z.literal('lista'), datos: DatosListaEsquema }),
]);
/** Color de significado de cada sección (psicología del color, tokens --tono-*). */
export type Tono = 'agenda' | 'clientes' | 'espera' | 'ventas' | 'alerta';
export type RespuestaCompleta = z.infer<typeof RespuestaCompletaEsquema> & { sugeridas?: string[]; tono?: Tono };
