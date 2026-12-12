/**
 * T-030 · Panel del dueño, SOLO DATOS (adr/0006): formas de entrada y salida de las rutas /panel/*.
 * La pregunta del dueño la resuelve el asistente con `HERRAMIENTAS_PANEL` (herramientas.ts); el back no interpreta
 * preguntas: entrega números. `mostrar_vista` → GET /panel/vistas/:vista · `responder_en_pantalla` → GET /panel/datos.
 * Dinero siempre en centavos. Fechas 'AAAA-MM-DD' = día local del negocio; instantes en ISO UTC.
 */
import { z } from 'zod';
import { IdEsquema } from './entidades';
import { InstanteEsquema, TelefonoReservaEsquema } from './reservas';

const Dia = z.iso.date({ message: 'La fecha debe tener formato AAAA-MM-DD.' });
const Entero = z.number().int().nonnegative();
const RefEsquema = z.object({ id: IdEsquema, nombre: z.string() });

export const PERIODOS_PANEL = ['hoy', 'semana', 'mes'] as const;
/** hoy = el día local; semana = lunes a domingo; mes = mes calendario (todo en la zona del negocio). */
export const PeriodoPanelEsquema = z.enum(PERIODOS_PANEL);
export type PeriodoPanel = z.infer<typeof PeriodoPanelEsquema>;

export const CONSULTAS_PANEL = ['ventas', 'citas', 'clientes_nuevos', 'cancelaciones', 'ocupacion'] as const;
export const ConsultaPanelEsquema = z.enum(CONSULTAS_PANEL);
export type ConsultaPanel = z.infer<typeof ConsultaPanelEsquema>;

export const AGRUPAR_POR_PANEL = ['dia', 'persona', 'servicio'] as const;
export const AgruparPorPanelEsquema = z.enum(AGRUPAR_POR_PANEL);
export type AgruparPorPanel = z.infer<typeof AgruparPorPanelEsquema>;

export const EstadoCitaPanelEsquema = z.enum(['confirmada', 'cancelada', 'atendida', 'no_vino']);

// ── Entradas (query de GET / cuerpo de POST) ───────────────────────────────────────────────────────────────
/** Agenda y ventas: un periodo, o un rango `desde`–`hasta` (el rango manda si vienen los dos). */
export const PanelVentanaEntradaEsquema = z
  .object({ desde: Dia.optional(), hasta: Dia.optional(), periodo: PeriodoPanelEsquema.optional(), persona_id: IdEsquema.optional() })
  .refine((e) => (e.desde && e.hasta) || (!e.desde && !e.hasta && e.periodo), {
    message: 'Manda un periodo (hoy, semana o mes) o las dos fechas desde y hasta.',
    path: ['periodo'],
  });
export type PanelVentanaEntrada = z.infer<typeof PanelVentanaEntradaEsquema>;

export const PanelClientesEntradaEsquema = z.object({ q: z.string().trim().max(100).optional(), despues: z.string().max(300).optional() });
export type PanelClientesEntrada = z.infer<typeof PanelClientesEntradaEsquema>;
export const PanelFichaEntradaEsquema = z.object({ despues: z.string().max(300).optional() });
export const PanelListaEsperaEntradaEsquema = z.object({ persona_id: IdEsquema.optional(), servicio_id: IdEsquema.optional() });
export type PanelListaEsperaEntrada = z.infer<typeof PanelListaEsperaEntradaEsquema>;
export const NotaEntradaEsquema = z.object({
  texto: z.string({ error: 'Escribe la nota.' }).trim().min(1, 'Escribe la nota.').max(1000, 'La nota puede tener hasta 1000 caracteres.'),
});

/** Lo que manda `mostrar_vista` (herramientas.ts): periodo y persona opcionales; `q` solo para clientes. */
export const PanelVistaEntradaEsquema = z.object({
  periodo: PeriodoPanelEsquema.optional(),
  persona_id: IdEsquema.optional(),
  q: z.string().trim().max(100).optional(),
});
export type PanelVistaEntrada = z.infer<typeof PanelVistaEntradaEsquema>;

/** Lo que manda `responder_en_pantalla` (herramientas.ts). */
export const PanelDatosEntradaEsquema = z.object({
  consulta: ConsultaPanelEsquema,
  periodo: PeriodoPanelEsquema,
  agrupar_por: AgruparPorPanelEsquema.optional(),
});
export type PanelDatosEntrada = z.infer<typeof PanelDatosEntradaEsquema>;

// ── Salidas ──────────────────────────────────────────────────────────────────────────────────────────────
export const FiltrosAgendaEsquema = z.object({ desde: Dia, hasta: Dia, persona_id: IdEsquema.optional() });
export const FiltrosClientesEsquema = z.object({ q: z.string().optional(), cliente_id: IdEsquema.optional() });
export const FiltrosListaEsperaEsquema = z.object({ persona_id: IdEsquema.optional(), servicio_id: IdEsquema.optional() });
export const FiltrosVentasEsquema = FiltrosAgendaEsquema;

export const PanelInicioEsquema = z.object({
  frase_resumen: z.string(), fecha: Dia,
  citas_hoy: Entero, por_marcar: Entero, en_espera: Entero, vendido_hoy_centavos: Entero, moneda: z.string(),
});
export type PanelInicio = z.infer<typeof PanelInicioEsquema>;

export const CitaPanelEsquema = z.object({
  id: IdEsquema, inicio: z.string(), fin: z.string(), estado: EstadoCitaPanelEsquema, por_marcar: z.boolean(),
  cliente: RefEsquema, persona: RefEsquema, servicio: RefEsquema, precio_centavos: Entero,
});
export type CitaPanel = z.infer<typeof CitaPanelEsquema>;

export const PanelAgendaEsquema = z.object({ frase_resumen: z.string(), filtros: FiltrosAgendaEsquema, citas: z.array(CitaPanelEsquema) });
export type PanelAgenda = z.infer<typeof PanelAgendaEsquema>;

export const ClientePanelEsquema = z.object({
  id: IdEsquema, nombre: z.string(), telefono: z.string().nullable(), ultima_visita: z.string().nullable(), visitas: Entero,
});
export const PanelClientesEsquema = z.object({
  frase_resumen: z.string(), filtros: FiltrosClientesEsquema, clientes: z.array(ClientePanelEsquema), siguiente: z.string().optional(),
});
export type PanelClientes = z.infer<typeof PanelClientesEsquema>;

export const NotaClienteEsquema = z.object({ id: IdEsquema, texto: z.string(), creado: z.string() });
export type NotaCliente = z.infer<typeof NotaClienteEsquema>;
export const PanelFichaEsquema = z.object({
  frase_resumen: z.string(), filtros: FiltrosClientesEsquema,
  cliente: z.object({ id: IdEsquema, nombre: z.string(), telefono: z.string().nullable(), email: z.string().nullable(), creado: z.string() }),
  resumen: z.object({
    atendidas: Entero, no_vino: Entero, canceladas: Entero, gastado_centavos: Entero,
    ultima_visita: z.string().nullable(), proxima_cita: z.string().nullable(),
  }),
  citas: z.array(CitaPanelEsquema), notas: z.array(NotaClienteEsquema), siguiente: z.string().optional(),
});
export type PanelFicha = z.infer<typeof PanelFichaEsquema>;

export const EsperaPanelEsquema = z.object({
  id: IdEsquema, cliente: z.object({ nombre: z.string() }), servicio: RefEsquema, persona: RefEsquema.nullable(),
  dias_semana: z.array(z.number().int().min(0).max(6)), hora_desde: z.string().nullable(), hora_hasta: z.string().nullable(),
  desde_cuando: z.string(),
});
export const PanelListaEsperaEsquema = z.object({
  frase_resumen: z.string(), filtros: FiltrosListaEsperaEsquema, personas: z.array(EsperaPanelEsquema),
});
export type PanelListaEspera = z.infer<typeof PanelListaEsperaEsquema>;

const Desglose = { total_centavos: Entero, citas: Entero, no_vino: Entero };
export const PanelVentasEsquema = z.object({
  frase_resumen: z.string(), filtros: FiltrosVentasEsquema,
  total_centavos: Entero, moneda: z.string(), citas: Entero, ticket_promedio_centavos: Entero, no_vino: Entero,
  por_persona: z.array(z.object({ persona: RefEsquema, ...Desglose })),
  por_servicio: z.array(z.object({ servicio: RefEsquema, ...Desglose })),
  por_dia: z.array(z.object({ dia: Dia, ...Desglose })),
});
export type PanelVentas = z.infer<typeof PanelVentasEsquema>;

export const CitaMarcadaEsquema = z.object({ id: IdEsquema, estado: z.enum(['atendida', 'no_vino']), cambio: z.boolean() });
export type CitaMarcada = z.infer<typeof CitaMarcadaEsquema>;

/** Cualquiera de las cuatro vistas (lo que devuelve GET /panel/vistas/:vista). */
export const PanelVistaEsquema = z.union([PanelAgendaEsquema, PanelClientesEsquema, PanelListaEsperaEsquema, PanelVentasEsquema]);

/**
 * Respuesta de GET /panel/datos: lo que el asistente pinta con `responder_en_pantalla`.
 * `unidad`: centavos (ventas), cantidad (citas, clientes_nuevos, cancelaciones) o porcentaje (ocupacion, 0–100 entero).
 * `serie` va vacía si no se pidió `agrupar_por`. Con `dia` trae TODOS los días del periodo (con 0 donde no hubo nada).
 */
export const PanelDatosEsquema = z.object({
  consulta: ConsultaPanelEsquema,
  periodo: PeriodoPanelEsquema,
  agrupar_por: AgruparPorPanelEsquema.nullable(),
  desde: Dia,
  hasta: Dia,
  zona_horaria: z.string(),
  unidad: z.enum(['centavos', 'cantidad', 'porcentaje']),
  moneda: z.string(),
  total: z.number().int().nonnegative(),
  serie: z.array(z.object({
    clave: z.string(),
    etiqueta: z.string(),
    valor: z.number().int().nonnegative(),
    /** Solo en ocupacion: minutos agendados y minutos de horario disponibles. */
    ocupados_min: Entero.optional(),
    disponibles_min: Entero.optional(),
  })),
  ocupados_min: Entero.optional(),
  disponibles_min: Entero.optional(),
  frase_resumen: z.string(),
});
export type PanelDatos = z.infer<typeof PanelDatosEsquema>;

// ── T-108 · Acciones del dueño que pide el panel (📣 de Eddy, 11 dic noche) ──────────────────────────────────────
// Mover/reagendar, registrar venta con monto, agregar cliente directo y sillas del local. Todas con sesión del dueño.

const RefNulaEsquema = RefEsquema.nullable();

/** POST /panel/citas/:id/mover — nueva hora y/o persona (al menos una). `lugar_id` opcional (null = sin silla). */
export const MoverCitaEntradaEsquema = z
  .object({ inicio: InstanteEsquema.optional(), persona_id: IdEsquema.optional(), lugar_id: IdEsquema.nullable().optional() })
  .refine((e) => e.inicio !== undefined || e.persona_id !== undefined, {
    message: 'Dime a qué hora o con quién muevo la cita.',
    path: ['inicio'],
  });
export type MoverCitaEntrada = z.infer<typeof MoverCitaEntradaEsquema>;

/**
 * Cita movida. Reagendar = la cita vieja queda cancelada (no cuenta como cancelación en el panel) y nace otra con el
 * mismo cliente, servicio, precio y liga de cancelar del cliente. `antes` es lo que el panel anima ("se levanta y viaja").
 * `aviso_lista_espera`: la hora vieja quedó libre y se avisó a la lista de espera (en segundo plano).
 */
export const CitaMovidaEsquema = z.object({
  cita: z.object({
    id: IdEsquema, inicio: InstanteEsquema, fin: InstanteEsquema,
    persona: RefEsquema, servicio: RefEsquema, cliente: RefEsquema, lugar: RefNulaEsquema,
  }),
  antes: z.object({ id: IdEsquema, inicio: InstanteEsquema, fin: InstanteEsquema, persona_id: IdEsquema }),
  aviso_lista_espera: z.boolean(),
});
export type CitaMovida = z.infer<typeof CitaMovidaEsquema>;

/** Tope de una venta manual: $50,000 MXN. */
export const MONTO_MAX_CENTAVOS = 5_000_000;
/** Dinero en centavos ENTEROS (nunca pesos con decimales): 15000 = $150.00. */
export const MontoCentavosEsquema = z
  .number({ error: 'El monto va en centavos (número entero).' })
  .int('El monto va en centavos enteros: $150.50 = 15050.')
  .positive('El monto tiene que ser mayor a cero.')
  .max(MONTO_MAX_CENTAVOS, 'El monto máximo de una venta es $50,000.');

/**
 * POST /panel/ventas — registra una venta. Con `cita_id`: la cita pasa a atendida y cliente/persona/servicio salen de
 * ella (no se mandan). Sin cita: venta suelta, con cliente/persona/servicio opcionales.
 * `llave`: uuid que la pantalla genera por intento; repetir con la misma llave no duplica.
 */
export const RegistrarVentaEntradaEsquema = z
  .object({
    monto_centavos: MontoCentavosEsquema,
    moneda: z.literal('MXN', { error: 'Por ahora solo pesos mexicanos (MXN).' }).default('MXN'),
    cita_id: IdEsquema.optional(),
    cliente_id: IdEsquema.optional(),
    persona_id: IdEsquema.optional(),
    servicio_id: IdEsquema.optional(),
    llave: z.guid().optional(),
  })
  .refine((e) => !e.cita_id || (!e.cliente_id && !e.persona_id && !e.servicio_id), {
    message: 'Con la cita no mandes cliente, persona ni servicio: salen de la cita.',
    path: ['cita_id'],
  });
export type RegistrarVentaEntrada = z.infer<typeof RegistrarVentaEntradaEsquema>;

export const VentaPanelEsquema = z.object({
  id: IdEsquema, monto_centavos: z.number().int().positive(), moneda: z.literal('MXN'), fecha: InstanteEsquema,
  origen: z.enum(['cita', 'manual']), cita_id: IdEsquema.nullable(),
  cliente: RefNulaEsquema, persona: RefNulaEsquema, servicio: RefNulaEsquema,
});
export type VentaPanel = z.infer<typeof VentaPanelEsquema>;
/** `nuevo: false` = esa llave ya se había registrado (no se duplicó). `vendido_hoy_centavos` ya incluye esta venta. */
export const VentaRegistradaEsquema = z.object({ venta: VentaPanelEsquema, nuevo: z.boolean(), vendido_hoy_centavos: Entero });
export type VentaRegistrada = z.infer<typeof VentaRegistradaEsquema>;

/** POST /panel/clientes — mismo teléfono (por sus últimos 10 dígitos, como en reservas) = mismo cliente. */
export const AgregarClienteEntradaEsquema = z.object({
  nombre: z.string({ error: 'Escribe el nombre.' }).trim().min(1, 'Escribe el nombre.').max(120, 'El nombre es muy largo.'),
  telefono: TelefonoReservaEsquema,
});
export type AgregarClienteEntrada = z.infer<typeof AgregarClienteEntradaEsquema>;
/** `nuevo: false` = ya existía con ese teléfono: se regresa tal cual (no se cambia su nombre). */
export const ClienteAgregadoEsquema = z.object({
  cliente: z.object({ id: IdEsquema, nombre: z.string(), telefono: z.string().nullable() }),
  nuevo: z.boolean(),
});
export type ClienteAgregado = z.infer<typeof ClienteAgregadoEsquema>;

// Sillas del local (tabla lugar). x, y = posición en el mapa (0–1). Estado de ahora para el mapa (T-031):
// ocupado = atendiendo ahora · reservado = cita en los próximos 45 min · libre. Citas sin silla cuentan en la silla de su persona.
export const EstadoLugarEsquema = z.enum(['ocupado', 'reservado', 'libre']);
const Posicion = z.number().min(0, 'La posición va de 0 a 1.').max(1, 'La posición va de 0 a 1.');
const NombreLugar = z.string({ error: 'Ponle nombre a la silla.' }).trim().min(1, 'Ponle nombre a la silla.').max(60, 'El nombre es muy largo.');

export const LugarPanelEsquema = z.object({
  id: IdEsquema, nombre: z.string(), activo: z.boolean(), persona: RefNulaEsquema,
  x: z.number().nullable(), y: z.number().nullable(),
  estado: EstadoLugarEsquema,
  /** Si está ocupado: hasta cuándo. */
  hasta: InstanteEsquema.nullable(),
  /** Siguiente cita de hoy en esa silla (o de su persona). */
  proxima: InstanteEsquema.nullable(),
});
export type LugarPanel = z.infer<typeof LugarPanelEsquema>;
export const PanelLugaresEsquema = z.object({ lugares: z.array(LugarPanelEsquema) });
export type PanelLugares = z.infer<typeof PanelLugaresEsquema>;

export const CrearLugarEntradaEsquema = z.object({
  nombre: NombreLugar, persona_id: IdEsquema.nullable().optional(), x: Posicion.optional(), y: Posicion.optional(),
});
export type CrearLugarEntrada = z.infer<typeof CrearLugarEntradaEsquema>;
export const EditarLugarEntradaEsquema = z
  .object({ nombre: NombreLugar.optional(), persona_id: IdEsquema.nullable().optional(), x: Posicion.optional(), y: Posicion.optional(), activo: z.boolean().optional() })
  .refine((e) => Object.values(e).some((v) => v !== undefined), { message: 'Dime qué cambio de la silla.', path: ['nombre'] });
export type EditarLugarEntrada = z.infer<typeof EditarLugarEntradaEsquema>;

/** POST /panel/citas/:id/lugar — sienta la cita en una silla (null = quitarla de la silla). */
export const AsignarLugarEntradaEsquema = z.object({ lugar_id: IdEsquema.nullable() });
export const CitaEnLugarEsquema = z.object({ id: IdEsquema, lugar: RefNulaEsquema });
export type CitaEnLugar = z.infer<typeof CitaEnLugarEsquema>;
