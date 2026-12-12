/**
 * Contrato del alta platicada (T-021) y del Lector. Las rutas /alta* son el back de las herramientas del asistente
 * (`HERRAMIENTAS_ALTA` en herramientas.ts: aplicar_plantilla, guardar_dato, pedir_archivo, siguiente_pregunta y, desde
 * T-105, avanzar, publicar y confirmar_propuestas) y de la pantalla del alta. El back NO usa IA para preguntar ni para entender (adr/0006): solo el Lector usa IA para fotos y PDF.
 * Todo lo que el dueño cuenta o sube vive como borrador (alta_dato) hasta publicar.
 */
import { z } from 'zod';
import { IdEsquema, SlugEsquema, VocabularioEsquema } from './entidades';
import { GiroEsquema, HERRAMIENTAS_ALTA } from './herramientas';

const Texto = z.string({ error: (i) => (i.input === undefined ? 'Es obligatorio.' : 'Debe ser texto.') }).trim().min(1, 'No puede estar vacío.').max(200, 'No puede pasar de 200 caracteres.');
const HoraHHMM = z.string({ error: (i) => (i.input === undefined ? 'La hora es obligatoria (HH:MM).' : 'La hora debe ser texto con formato HH:MM.') }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener formato HH:MM (24 horas).');
const Version = z.number({ error: 'La versión debe ser un número.' }).int().min(0);

// ── Pasos y borrador ───────────────────────────────────────────────────────────────────────────────────────────
export const PASOS_ALTA = ['negocio', 'equipo', 'servicios', 'horarios', 'clientes', 'revision', 'publicado'] as const;
export const PasoAltaEsquema = z.enum(PASOS_ALTA);
export type PasoAlta = z.infer<typeof PasoAltaEsquema>;

/** Tipos del borrador (CHECK de alta_dato en 0301). `lugar` = silla, cabina, consultorio (opcional). */
export const TIPOS_DATO_ALTA = ['negocio', 'vocabulario', 'persona', 'servicio', 'horario', 'lugar', 'cliente'] as const;
export const TipoDatoAltaEsquema = z.enum(TIPOS_DATO_ALTA);
export type TipoDatoAlta = z.infer<typeof TipoDatoAltaEsquema>;

export const EstadoDatoAltaEsquema = z.enum(['propuesto', 'confirmado', 'descartado']);
export type EstadoDatoAlta = z.infer<typeof EstadoDatoAltaEsquema>;
/** formulario = pantalla; respuesta = lo dijo por voz; lector = salió de un archivo; sistema = plantilla sin IA. */
export const OrigenDatoAltaEsquema = z.enum(['formulario', 'respuesta', 'lector', 'sistema']);
export type OrigenDatoAlta = z.infer<typeof OrigenDatoAltaEsquema>;
export const CanalAltaEsquema = z.enum(['voz', 'texto']);
export type CanalAlta = z.infer<typeof CanalAltaEsquema>;

export const DatoNegocioEsquema = z.object({
  nombre: Texto,
  giro: z.string().trim().max(80).default(''),
  zona_horaria: z.string().min(1).max(60).default('America/Mexico_City'),
});
export type DatoNegocio = z.infer<typeof DatoNegocioEsquema>;

export const DatoPersonaEsquema = z.object({ nombre: Texto });
export type DatoPersona = z.infer<typeof DatoPersonaEsquema>;

export const DatoLugarEsquema = z.object({ nombre: Texto });
export type DatoLugar = z.infer<typeof DatoLugarEsquema>;

/**
 * Servicio. Precio y duración pueden faltar mientras es borrador (la foto no trae duración): siguiente_pregunta los pide.
 * personas: undefined = aún no se pregunta; [] = lo hacen todos; ['Toño'] = solo esas personas (por nombre).
 */
export const DatoServicioEsquema = z.object({
  nombre: Texto,
  precio_centavos: z.number({ error: 'El precio debe ser un número (en centavos).' }).int('El precio va en centavos enteros: $150 = 15000.').min(0, 'El precio no puede ser negativo.').max(100_000_000, 'El precio es demasiado alto.').optional(),
  duracion_min: z.number({ error: 'La duración debe ser un número de minutos.' }).int('La duración va en minutos enteros.').min(15, 'La duración mínima es de 15 minutos.').max(480, 'La duración máxima es de 8 horas (480 minutos).').multipleOf(5, 'La duración va en múltiplos de 5 minutos.').optional(),
  personas: z.array(Texto).max(50).optional(),
});
export type DatoServicio = z.infer<typeof DatoServicioEsquema>;

/** Bloque de horario. persona null = "todos igual". dias: 0 = domingo … 6 = sábado. */
export const DatoHorarioEsquema = z
  .object({
    persona: Texto.nullable(),
    dias: z.array(z.number({ error: 'Los días son números del 0 (domingo) al 6 (sábado).' }).int().min(0, 'Los días van de 0 (domingo) a 6 (sábado).').max(6, 'Los días van de 0 (domingo) a 6 (sábado).'), { error: 'Los días deben ser una lista, p. ej. [1,2,3].' }).min(1, 'Indica al menos un día.').max(7),
    abre: HoraHHMM,
    cierra: HoraHHMM,
  })
  .refine((h) => h.abre < h.cierra, { message: 'La hora de cierre debe ser después de la de apertura.', path: ['cierra'] });
export type DatoHorario = z.infer<typeof DatoHorarioEsquema>;

export const DatoClienteEsquema = z.object({
  nombre: Texto,
  telefono: z.string().regex(/^\d{10}$/, 'El teléfono debe tener 10 dígitos.'),
  email: z.email().nullable().optional(),
});
export type DatoCliente = z.infer<typeof DatoClienteEsquema>;

/** Esquema de `datos` por tipo (para corregir un propuesto). */
export const ESQUEMA_DATO_ALTA = {
  negocio: DatoNegocioEsquema,
  vocabulario: VocabularioEsquema,
  persona: DatoPersonaEsquema,
  servicio: DatoServicioEsquema,
  horario: DatoHorarioEsquema,
  lugar: DatoLugarEsquema,
  cliente: DatoClienteEsquema,
} as const satisfies Record<TipoDatoAlta, z.ZodType>;

export const DatoAltaEsquema = z.object({
  id: IdEsquema,
  tipo: TipoDatoAltaEsquema,
  datos: z.record(z.string(), z.unknown()),
  estado: EstadoDatoAltaEsquema,
  origen: OrigenDatoAltaEsquema,
  confianza: z.number().min(0).max(1).nullable(),
  archivo_id: IdEsquema.nullable(),
  /** Si choca con algo ya confirmado (R22): el id del dato que reemplazaría. */
  reemplaza_id: IdEsquema.nullable(),
});
export type DatoAlta = z.infer<typeof DatoAltaEsquema>;

export const FaltanteAltaEsquema = z.object({
  paso: PasoAltaEsquema,
  campo: z.string(),
  /** confirmar = hay un propuesto esperando el sí del dueño; vacio = no hay dato. */
  tipo: z.enum(['confirmar', 'vacio']),
  /** id del dato al que se refiere (servicio sin duración, propuesto por confirmar…). */
  ref: IdEsquema.optional(),
});
export type FaltanteAlta = z.infer<typeof FaltanteAltaEsquema>;

/** Lo que el Lector saca de un archivo (IA para foto/PDF; reglas para Excel/CSV). Se valida antes de proponer. */
const Confianza = z.number().min(0).max(1);
export const ExtraccionIAEsquema = z.object({
  negocio: z.object({ nombre: Texto.optional(), giro: Texto.optional(), confianza: Confianza }).optional(),
  personas: z.array(z.object({ nombre: Texto, confianza: Confianza })).max(200).default([]),
  servicios: z.array(z.object({
    nombre: Texto,
    precio_centavos: z.number().int().min(0).optional(),
    duracion_min: z.number().int().min(1).max(600).optional(),
    personas: z.array(Texto).optional(),
    confianza: Confianza,
  })).max(500).default([]),
  horarios: z.array(z.object({
    persona: Texto.nullable().default(null),
    dias: z.array(z.number().int().min(0).max(6)).min(1),
    abre: HoraHHMM,
    cierra: HoraHHMM,
    confianza: Confianza,
  })).max(500).default([]),
  /** Crudo: el back normaliza teléfonos y omite filas inválidas (R30). */
  clientes: z.array(z.object({
    nombre: z.string().max(200).nullable().optional(),
    telefono: z.string().max(40).nullable().optional(),
    email: z.string().max(200).nullable().optional(),
    confianza: Confianza,
  })).max(5000).default([]),
});
export type ExtraccionIA = z.infer<typeof ExtraccionIAEsquema>;

// ── Avance (lo que voz y pantalla leen para sincronizarse, R5) ─────────────────────────────────────────────────
export const TIPOS_ARCHIVO_ALTA = ['imagen', 'pdf', 'excel', 'csv'] as const;
export const ArchivoAltaEsquema = z.object({
  id: IdEsquema,
  nombre: z.string(),
  tipo: z.enum(TIPOS_ARCHIVO_ALTA),
  bytes: z.number().int(),
  estado: z.enum(['recibido', 'leyendo', 'leido', 'fallo']),
  /** En palabras simples, sin datos del archivo. */
  mensaje: z.string().nullable(),
  filas_omitidas: z.number().int(),
});
export type ArchivoAlta = z.infer<typeof ArchivoAltaEsquema>;

export const AvanceAltaEsquema = z.object({
  alta_id: IdEsquema,
  negocio: z.object({ id: IdEsquema, slug: SlugEsquema, nombre: z.string() }),
  paso: PasoAltaEsquema,
  /** Sube con cada cambio. Mándala de vuelta al escribir: si otro canal cambió el avance → 409 (R9). */
  version: z.number().int(),
  clientes_saltado: z.boolean(),
  vocabulario: VocabularioEsquema,
  /** Datos vivos (sin descartados), en orden de llegada. */
  datos: z.array(DatoAltaEsquema),
  archivos: z.array(ArchivoAltaEsquema),
  /** Lo que falta en el paso actual (en revisión: todo lo que falta para publicar), en el orden en que se pregunta. */
  faltantes: z.array(FaltanteAltaEsquema),
  /** Liga de reservas (ya existe; funciona al publicar). */
  liga: z.string(),
});
export type AvanceAlta = z.infer<typeof AvanceAltaEsquema>;

// ── Herramientas del asistente (adr/0006) ──────────────────────────────────────────────────────────────────────
const CampoGuardarDatoEsquema = HERRAMIENTAS_ALTA.guardar_dato.parametros.shape.campo;
const QueArchivoEsquema = HERRAMIENTAS_ALTA.pedir_archivo.parametros.shape.que;

/** siguiente_pregunta: qué preguntar ahora (regla, sin IA) y con qué herramienta guardar la respuesta. */
export const SiguienteAltaEsquema = z.object({
  version: z.number().int(),
  paso: PasoAltaEsquema,
  /** preguntar = hay pregunta; avanzar/publicar = el paso está completo; publicado = ya terminó. */
  accion: z.enum(['preguntar', 'avanzar', 'publicar', 'publicado']),
  faltante: FaltanteAltaEsquema.nullable(),
  pregunta: z.object({
    campo: z.string(),
    pregunta: z.string(),
    opciones: z.array(z.string()).optional(),
  }).nullable(),
  /** Cómo guardar la respuesta: herramienta y lo que ya se sabe (p. ej. el nombre del servicio al que le falta la duración). */
  responder_con: z.object({
    herramienta: z.enum(['guardar_dato', 'aplicar_plantilla']),
    campo: CampoGuardarDatoEsquema.optional(),
    base: z.record(z.string(), z.unknown()),
  }).nullable(),
  /**
   * Solo con accion = publicar (T-105): el resumen que el asistente le lee al dueño y su huella. Para publicar por voz
   * hay que mandar esa huella con `confirmacion: "si"`; si los datos cambian, la huella ya no sirve y se vuelve a leer.
   */
  revision: z.object({ resumen: z.string(), huella: z.string() }).optional(),
});
export type SiguienteAlta = z.infer<typeof SiguienteAltaEsquema>;

/** guardar_dato: mismos `campo` y `valor` que la herramienta + versión opcional (sin ella se usa la que se leyó). */
export const GuardarDatoEntradaEsquema = HERRAMIENTAS_ALTA.guardar_dato.parametros.extend({
  version: Version.optional(),
  canal: CanalAltaEsquema.optional(),
});
export type GuardarDatoEntrada = z.infer<typeof GuardarDatoEntradaEsquema>;

export const AplicarPlantillaEntradaEsquema = HERRAMIENTAS_ALTA.aplicar_plantilla.parametros.extend({ version: Version.optional() });
export type AplicarPlantillaEntrada = z.infer<typeof AplicarPlantillaEntradaEsquema>;

export const ServicioEjemploEsquema = z.object({ nombre: z.string(), duracion_min: z.number().int(), precio_centavos: z.number().int() });
export const PlantillaAplicadaEsquema = z.object({
  giro: GiroEsquema,
  /** Servicios de ejemplo para sugerir en voz o pantalla; NO se guardan (el dueño dice los suyos con guardar_dato). */
  ejemplos: z.array(ServicioEjemploEsquema),
  /** Textos de ejemplo para los campos vacíos ("Ej. Toño"). */
  textos: z.record(z.string(), z.string()),
  avance: AvanceAltaEsquema,
});
export type PlantillaAplicada = z.infer<typeof PlantillaAplicadaEsquema>;

export const PedirArchivoEntradaEsquema = HERRAMIENTAS_ALTA.pedir_archivo.parametros;
export const PedirArchivoEsquema = z.object({
  que: QueArchivoEsquema,
  /** Lo que el asistente le dice al dueño. */
  mensaje: z.string(),
  tipos: z.array(z.enum(TIPOS_ARCHIVO_ALTA)),
  max_mb: z.number().int(),
  /** Cuántos archivos más puede subir en esta alta. */
  restantes: z.number().int().min(0),
  subir: z.object({ metodo: z.literal('POST'), ruta: z.literal('/alta/archivos') }),
});
export type PedirArchivo = z.infer<typeof PedirArchivoEsquema>;

// ── Pantalla del alta ──────────────────────────────────────────────────────────────────────────────────────────
export const EmpezarAltaEntradaEsquema = z.object({
  nombre: Texto,
  /** Clave de GIROS ("barberia") o texto libre ("estudio de yoga"). */
  giro: z.string().trim().max(80).optional(),
});
export type EmpezarAltaEntrada = z.infer<typeof EmpezarAltaEntradaEsquema>;

export const DecidirPropuestasEntradaEsquema = z.object({
  version: Version.optional(),
  confirmar: z.array(IdEsquema).max(500).default([]),
  /** Corrige y confirma: `datos` se combinan con lo propuesto y se validan con el esquema de su tipo. */
  corregir: z.array(z.object({ id: IdEsquema, datos: z.record(z.string(), z.unknown()) })).max(500).default([]),
  descartar: z.array(IdEsquema).max(500).default([]),
});
export type DecidirPropuestasEntrada = z.infer<typeof DecidirPropuestasEntradaEsquema>;

export const MoverAltaEntradaEsquema = z.object({ version: Version.optional() });
export const VolverAltaEntradaEsquema = z.object({ version: Version.optional(), paso: PasoAltaEsquema });

/** Subir un archivo: JSON con el contenido en base64 (el candado CSRF de la API solo deja pasar JSON). */
export const SubirArchivoEntradaEsquema = z.object({
  nombre: z.string().trim().min(1).max(200),
  /** Base64 del archivo (máx. 10 MB ya decodificado). */
  contenido_base64: z.string().min(1).max(14_000_000),
});
export type SubirArchivoEntrada = z.infer<typeof SubirArchivoEntradaEsquema>;

export const ArchivoSubidoEsquema = z.object({
  archivo: ArchivoAltaEsquema,
  /** Ids de los datos propuestos que salieron del archivo (el dueño los confirma). */
  nuevas: z.array(IdEsquema),
  avance: AvanceAltaEsquema,
});
export type ArchivoSubido = z.infer<typeof ArchivoSubidoEsquema>;

export const RevisionAltaEsquema = z.object({
  negocio: z.object({ nombre: z.string(), giro: z.string(), zona_horaria: z.string(), slug: SlugEsquema }),
  vocabulario: VocabularioEsquema,
  equipo: z.array(z.object({ nombre: z.string() })),
  lugares: z.array(z.object({ nombre: z.string() })),
  servicios: z.array(z.object({
    nombre: z.string(), precio_centavos: z.number().int().nullable(), duracion_min: z.number().int().nullable(), personas: z.array(z.string()),
  })),
  horarios: z.array(z.object({ persona: z.string().nullable(), dias: z.array(z.number().int()), abre: z.string(), cierra: z.string() })),
  clientes: z.number().int(),
  por_confirmar: z.number().int(),
  liga: z.string(),
  /** Huella de este resumen (T-105). La herramienta `publicar` la exige: prueba que el dueño aceptó ESTE resumen. */
  huella: z.string().optional(),
});
export type RevisionAlta = z.infer<typeof RevisionAltaEsquema>;

export const PublicadoAltaEsquema = z.object({ slug: SlugEsquema, liga: z.string(), avance: AvanceAltaEsquema });
export type PublicadoAlta = z.infer<typeof PublicadoAltaEsquema>;

// ── T-105: herramientas avanzar, publicar y confirmar_propuestas ───────────────────────────────────────────────
/**
 * Entrada de la herramienta publicar. Es más laxa que sus parámetros A PROPÓSITO: si falta el sí o la huella no
 * coincide, la API no responde 400 sino `pide_confirmacion` con el resumen vigente, para que el asistente lo lea y pregunte.
 * La API solo publica con `confirmacion === "si"` exacto y la huella del resumen vigente; nunca interpreta texto libre.
 */
export const PublicarConfirmadoEntradaEsquema = z.object({
  version: Version.optional(),
  confirmacion: z.unknown().optional(),
  huella: z.unknown().optional(),
});
export type PublicarConfirmadoEntrada = z.infer<typeof PublicarConfirmadoEntradaEsquema>;

export const PublicarConfirmadoEsquema = z.discriminatedUnion('estado', [
  PublicadoAltaEsquema.extend({
    estado: z.literal('publicado'),
    /** false = ya estaba publicado (publicar dos veces no duplica nada). */
    nuevo: z.boolean(),
  }),
  z.object({
    estado: z.literal('pide_confirmacion'),
    /** Lo que el asistente le dice al dueño antes de volver a preguntar. */
    mensaje: z.string(),
    resumen: z.string(),
    huella: z.string(),
  }),
]);
export type PublicarConfirmado = z.infer<typeof PublicarConfirmadoEsquema>;

/** confirmar_propuestas: todo o una lista de ids, con los mismos candados que confirmar uno por uno. */
export const ConfirmarPropuestasEntradaEsquema = HERRAMIENTAS_ALTA.confirmar_propuestas.parametros
  .extend({ version: Version.optional() })
  .refine((e) => (e.todas === true) !== (e.ids !== undefined), {
    message: 'Manda "todas": true o una lista de ids (una de las dos).',
    path: ['ids'],
  });
export type ConfirmarPropuestasEntrada = z.infer<typeof ConfirmarPropuestasEntradaEsquema>;

/** Liga pública de reservas de un negocio (ruta pública de la API). */
export const ligaDe = (slug: string): string => `/negocios/${slug}`;
