/**
 * T-020 Reservas (Diego): formas de entrada y salida de sus rutas. Las pantallas pintan con estas.
 * Rutas en `rutas.ts` (cajon: 'reservas'). Horas siempre ISO con zona; se guardan y responden en UTC.
 */
import { z } from 'zod';
import { IdEsquema } from './entidades';

/** Día local del negocio 'AAAA-MM-DD'. */
export const FechaDiaEsquema = z.iso.date({ message: 'La fecha debe tener formato AAAA-MM-DD.' });
/** Instante con zona (ISO 8601). */
export const InstanteEsquema = z.iso.datetime({ offset: true, message: 'Fecha y hora ISO 8601 con zona.' });
/** Acepta "33 1234 5678", "33-1234-5678" o "+52 33…": se queda con los últimos 10 dígitos y exige 10. */
export const TelefonoReservaEsquema = z
  .string({ error: 'El teléfono es obligatorio.' })
  .transform((t) => t.replace(/\D/g, '').slice(-10))
  .pipe(z.string().regex(/^\d{10}$/, 'El teléfono debe tener 10 dígitos.'));

/** Persona elegida o "con quien sea" (null / 'cualquiera' / sin mandar) → null. */
const PersonaElegidaEsquema = z
  .union([IdEsquema, z.literal('cualquiera'), z.null()])
  .optional()
  .transform((p) => (p === 'cualquiera' || p == null ? null : p));

// GET /negocios/:slug/disponibilidad?servicio=&fecha=&persona=
export const DisponibilidadEntradaEsquema = z.object({
  servicio: IdEsquema,
  fecha: FechaDiaEsquema,
  persona: z.union([IdEsquema, z.literal('cualquiera')]).optional().default('cualquiera'),
});
export type DisponibilidadEntrada = z.infer<typeof DisponibilidadEntradaEsquema>;

export const DisponibilidadEsquema = z.object({
  fecha: FechaDiaEsquema,
  servicio_id: IdEsquema,
  zona_horaria: z.string(),
  /** Horas de inicio libres; `personas` en el orden en que se asignan (la primera gana con "quien sea"). */
  horas: z.array(z.object({ inicio: InstanteEsquema, personas: z.array(IdEsquema) })),
});
export type Disponibilidad = z.infer<typeof DisponibilidadEsquema>;

// POST /negocios/:slug/citas (público) y POST /citas (dueño, R18)
export const CrearCitaEntradaEsquema = z.object({
  servicio_id: IdEsquema,
  persona_id: PersonaElegidaEsquema,
  inicio: InstanteEsquema,
  nombre: z.string({ error: 'Escribe tu nombre.' }).trim().min(1, 'Escribe tu nombre.').max(120, 'El nombre es muy largo.'),
  telefono: TelefonoReservaEsquema,
  /**
   * Llave del intento (UUID que la pantalla genera una vez por intento de reserva). Si se repite en el mismo
   * negocio, la API regresa la MISMA cita en vez de apartar otra. Opcional para no romper clientes viejos.
   * Solo cuenta en la liga pública (POST /negocios/:slug/citas); el dueño (POST /citas) la ignora.
   */
  llave_intento: z.uuid({ error: 'La llave del intento debe ser un UUID.' }).optional(),
});
export type CrearCitaEntrada = z.infer<typeof CrearCitaEntradaEsquema>;

const RefEsquema = z.object({ id: IdEsquema, nombre: z.string() });

export const CitaCreadaEsquema = z.object({
  cita: z.object({
    id: IdEsquema,
    inicio: InstanteEsquema,
    fin: InstanteEsquema,
    persona: RefEsquema,
    servicio: RefEsquema,
    precio_centavos: z.number().int(),
  }),
  /**
   * Liga privada para cancelar: POST /citas/cancelar/:token. Se entrega al crear y, otra vez, solo a quien
   * repite la misma `llave_intento` (para que un reintento tras caerse la red no deje al cliente sin liga).
   */
  token_cancelar: z.string().min(32),
  /** true cuando la respuesta es de un reintento con la misma llave (no se creó otra cita). Ausente = nueva. */
  repetida: z.literal(true).optional(),
});
export type CitaCreada = z.infer<typeof CitaCreadaEsquema>;

// POST /citas/cancelar/:token (liga) y POST /citas/:id/cancelar (dueño)
export const CitaCanceladaEsquema = z.object({ ok: z.literal(true), estado: z.literal('cancelada') });
export type CitaCancelada = z.infer<typeof CitaCanceladaEsquema>;

// GET /citas/cancelar/:token (liga): lo que el cliente ve ANTES de confirmar. Solo esto; nunca datos del cliente.
// Objeto estricto: si la API intentara mandar un campo de más (teléfono, nombre del cliente), la salida no valida.
export const CitaPublicaEsquema = z.strictObject({
  negocio: z.strictObject({ nombre: z.string(), zona_horaria: z.string() }),
  servicio: z.string(),
  persona: z.string(),
  inicio: InstanteEsquema,
  estado: z.enum(['confirmada', 'cancelada', 'atendida', 'no_vino']),
});
export type CitaPublica = z.infer<typeof CitaPublicaEsquema>;

// GET /citas?desde=&hasta= (dueño, R17)
export const AgendaEntradaEsquema = z
  .object({ desde: InstanteEsquema, hasta: InstanteEsquema })
  .refine((a) => Date.parse(a.desde) < Date.parse(a.hasta), { message: 'desde debe ser antes de hasta.', path: ['hasta'] })
  .refine((a) => Date.parse(a.hasta) - Date.parse(a.desde) <= 62 * 24 * 3600 * 1000, { message: 'El rango máximo es de 62 días.', path: ['hasta'] });
export type AgendaEntrada = z.infer<typeof AgendaEntradaEsquema>;

export const EstadoCitaEsquema = z.enum(['confirmada', 'cancelada', 'atendida', 'no_vino']);
export const OrigenCitaEsquema = z.enum(['web', 'panel', 'llenahuecos']);

export const CitaAgendaEsquema = z.object({
  id: IdEsquema,
  inicio: InstanteEsquema,
  fin: InstanteEsquema,
  estado: EstadoCitaEsquema,
  origen: OrigenCitaEsquema,
  precio_centavos: z.number().int(),
  persona: RefEsquema,
  servicio: RefEsquema,
  cliente: z.object({ id: IdEsquema, nombre: z.string(), telefono: z.string().nullable() }),
});
export type CitaAgenda = z.infer<typeof CitaAgendaEsquema>;

export const AgendaEsquema = z.object({ citas: z.array(CitaAgendaEsquema) });
export type Agenda = z.infer<typeof AgendaEsquema>;
