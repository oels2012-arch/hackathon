/**
 * T-040 Llenahuecos (Diego): formas de entrada y salida de sus rutas (contrato con el panel de Eddy).
 * Rutas en `rutas.ts` (cajon: 'llenahuecos'). Sin IA (adr/0006): los textos salen de plantillas.
 */
import { z } from 'zod';
import { IdEsquema } from './entidades';
import { FechaDiaEsquema, InstanteEsquema, TelefonoReservaEsquema } from './reservas';

const HoraHHMMEsquema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener formato HH:MM.');
const PersonaElegidaEsquema = z
  .union([IdEsquema, z.literal('cualquiera'), z.null()])
  .optional()
  .transform((p) => (p === 'cualquiera' || p == null ? null : p));

export const EstadoOfertaEsquema = z.enum(['propuesta', 'enviada', 'aceptada', 'rechazada', 'vencida', 'perdida', 'saltada', 'descartada']);
export type EstadoOferta = z.infer<typeof EstadoOfertaEsquema>;
export const AccionAvisoEsquema = z.enum(['avisar', 'otro', 'dejar-libre']);
export type AccionAviso = z.infer<typeof AccionAvisoEsquema>;

// POST /negocios/:slug/lista-espera (público) y POST /lista-espera (dueño)
export const AnotarListaEsperaEntradaEsquema = z
  .object({
    servicio_id: IdEsquema,
    persona_id: PersonaElegidaEsquema,
    /** 0 = domingo … 6 = sábado (día local del negocio). */
    dias_semana: z.array(z.number().int().min(0).max(6)).min(1, 'Elige al menos un día.').max(7),
    hora_desde: HoraHHMMEsquema,
    hora_hasta: HoraHHMMEsquema,
    /** Último día (inclusive) en que le sirve; sin mandar = sin límite. */
    hasta_fecha: FechaDiaEsquema.nullable().optional().transform((f) => f ?? null),
    nombre: z.string({ error: 'Escribe tu nombre.' }).trim().min(1, 'Escribe tu nombre.').max(120, 'El nombre es muy largo.'),
    telefono: TelefonoReservaEsquema,
  })
  .refine((e) => e.hora_desde < e.hora_hasta, { message: 'La hora de inicio debe ser antes de la de fin.', path: ['hora_hasta'] });
export type AnotarListaEsperaEntrada = z.infer<typeof AnotarListaEsperaEntradaEsquema>;

export const AnotadoEsquema = z.object({ ok: z.literal(true), id: IdEsquema });
export type Anotado = z.infer<typeof AnotadoEsquema>;

// GET /lista-espera (dueño): solo las activas.
export const FilaListaEsperaEsquema = z.object({
  id: IdEsquema,
  cliente: z.object({ id: IdEsquema, nombre: z.string(), telefono: z.string().nullable() }),
  servicio: z.object({ id: IdEsquema, nombre: z.string() }),
  /** null = con quien sea. */
  persona: z.object({ id: IdEsquema, nombre: z.string() }).nullable(),
  dias_semana: z.array(z.number().int()),
  hora_desde: HoraHHMMEsquema,
  hora_hasta: HoraHHMMEsquema,
  hasta_fecha: FechaDiaEsquema.nullable(),
  estado: z.enum(['activa', 'atendida', 'retirada', 'vencida']),
  creado: InstanteEsquema,
});
export type FilaListaEspera = z.infer<typeof FilaListaEsperaEsquema>;
export const ListaEsperaEsquema = z.object({ lista: z.array(FilaListaEsperaEsquema) });
export type ListaEspera = z.infer<typeof ListaEsperaEsquema>;

// DELETE /lista-espera?id=
export const QuitarListaEsperaEntradaEsquema = z.object({ id: IdEsquema });
export const QuitadoEsquema = z.object({ ok: z.literal(true) });

// GET /llenahuecos/avisos (dueño)
export const AvisoHuecoEsquema = z.object({
  id: IdEsquema,
  hueco: z.object({ inicio: InstanteEsquema, fin: InstanteEsquema, persona: z.string() }),
  candidato: z.object({ nombre: z.string(), servicio: z.string() }),
  razon: z.string(),
  /** Texto corto para el dueño ("Luis puede a las 4 pm, ¿le aviso?"). */
  texto: z.string(),
  estado: EstadoOfertaEsquema,
  /** Solo las que aplican: propuesta → las tres; las demás → ninguna. */
  acciones: z.array(AccionAvisoEsquema),
  /** Sin WhatsApp real en el hackathon: la liga del cliente se muestra para la demo (nace al avisar). */
  liga_demo: z.string().optional(),
});
export type AvisoHueco = z.infer<typeof AvisoHuecoEsquema>;
export const AvisosHuecosEsquema = z.object({
  avisos: z.array(AvisoHuecoEsquema),
  /**
   * T-111: SOLO viene si el plan NO trae la lista de espera automática (Gratis, o plan ilegible). Huecos liberados
   * desde que el negocio está en ese plan a los que no se les buscó candidato. El panel pinta candado/paywall.
   * Ausente = plan de paga (Pro, Negocio, Prueba Pro). Puede venir vacío ([]): igual es Gratis.
   */
  no_ofrecido_por_plan: z.array(z.object({ inicio: InstanteEsquema, fin: InstanteEsquema, persona: z.string() })).optional(),
});
export type AvisosHuecos = z.infer<typeof AvisosHuecosEsquema>;

// POST /llenahuecos/ofertas/:id/{avisar,otro,dejar-libre}: el aviso que cambió y, con "otro", el siguiente (o null).
export const RespuestaAccionAvisoEsquema = z.object({ aviso: AvisoHuecoEsquema, siguiente: AvisoHuecoEsquema.nullable().optional() });
export type RespuestaAccionAviso = z.infer<typeof RespuestaAccionAvisoEsquema>;

// GET /ofertas/:token (público): solo su oferta, sin datos de otros clientes.
export const OfertaPublicaEsquema = z.object({
  estado: EstadoOfertaEsquema,
  inicio: InstanteEsquema,
  fin: InstanteEsquema,
  texto: z.string(),
  negocio: z.object({ nombre: z.string(), slug: z.string(), zona_horaria: z.string() }),
  servicio: z.object({ nombre: z.string(), duracion_min: z.number().int(), precio_centavos: z.number().int(), moneda: z.string() }),
  persona: z.object({ nombre: z.string() }),
});
export type OfertaPublica = z.infer<typeof OfertaPublicaEsquema>;

// POST /ofertas/:token
export const ResponderOfertaEntradaEsquema = z.object({ acepta: z.boolean({ error: 'Di si aceptas (true) o no (false).' }) });
export type ResponderOfertaEntrada = z.infer<typeof ResponderOfertaEntradaEsquema>;
export const OfertaRespondidaEsquema = z.object({ ok: z.literal(true), estado: z.enum(['aceptada', 'rechazada']) });
export type OfertaRespondida = z.infer<typeof OfertaRespondidaEsquema>;
