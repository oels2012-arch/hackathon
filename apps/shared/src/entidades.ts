/**
 * Entidades generales de ¡YAKéDO!.
 * Sirven a CUALQUIER negocio que trabaja con citas: alguien del equipo (persona) atiende a un cliente,
 * en un horario, durante un tiempo, por un precio. Ningún nombre de giro vive aquí; el giro y las
 * palabras que ve el dueño viajan como datos (giro + vocabulario).
 * Todo lo que pertenece a un negocio lleva `negocio_id`.
 */
import { z } from 'zod';

/**
 * Identificador. Postgres acepta cualquier UUID con forma 8-4-4-4-12, incluidos los ids fijos de las
 * semillas (p. ej. 00000000-0000-0000-0000-000000000001), por eso se usa `z.guid()` y no `z.uuid()`
 * (este último exige los bits de versión/variante del RFC).
 */
export const IdEsquema = z.guid({ error: 'Debe ser un identificador válido.' });

/** Nombre corto público del negocio, usado en la liga: minúsculas, números y guiones. */
export const SlugEsquema = z
  .string({ error: 'El nombre corto es obligatorio.' })
  .min(2, 'El nombre corto debe tener al menos 2 caracteres.')
  .max(60, 'El nombre corto no puede pasar de 60 caracteres.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Usa solo minúsculas, números y guiones (sin espacios ni acentos).');

/** Hora del día en formato 24 h "HH:MM" o "HH:MM:SS" (así la devuelve Postgres `time`). */
export const HoraEsquema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'La hora debe tener formato HH:MM o HH:MM:SS (24 horas).');

/** Zona horaria IANA, p. ej. "America/Mexico_City". */
export const ZonaHorariaEsquema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/, 'La zona horaria debe ser IANA, p. ej. America/Mexico_City.');

/** Moneda ISO 4217 en mayúsculas, p. ej. "MXN". */
export const MonedaEsquema = z.string().regex(/^[A-Z]{3}$/, 'La moneda debe ser un código de 3 letras, p. ej. MXN.');

const texto = (campo: string, max = 120) =>
  z
    .string({ error: `${campo} es obligatorio.` })
    .trim()
    .min(1, `${campo} es obligatorio.`)
    .max(max, `${campo} no puede pasar de ${max} caracteres.`);

/**
 * Vocabulario: cómo llama el negocio a cada cosa en pantalla.
 * Un consultorio dice "paciente / doctora / consultorio / consulta"; una barbería "cliente / barbero / silla / corte".
 * Los datos por dentro no cambian.
 */
export const VocabularioEsquema = z.object({
  cliente: texto('La palabra para cliente', 40),
  clientes: texto('La palabra para clientes', 40),
  persona: texto('La palabra para persona del equipo', 40),
  personas: texto('La palabra para personas del equipo', 40),
  lugar: texto('La palabra para lugar', 40),
  lugares: texto('La palabra para lugares', 40),
  servicio: texto('La palabra para servicio', 40),
  servicios: texto('La palabra para servicios', 40),
});
export type Vocabulario = z.infer<typeof VocabularioEsquema>;

export const NegocioEsquema = z.object({
  id: IdEsquema,
  slug: SlugEsquema,
  nombre: texto('El nombre del negocio'),
  /** Giro en texto libre ("barbería", "consultorio dental", "spa"…). Nunca se usa para decidir lógica. */
  giro: texto('El giro', 80),
  zona_horaria: ZonaHorariaEsquema,
  vocabulario: VocabularioEsquema,
  /** Nombre visible del dueño. PRIVADO: nunca va en NegocioPublico. */
  dueno_nombre: z.string().trim().max(120).nullable().optional(),
  creado: z.iso.datetime({ offset: true }).optional(),
});
export type Negocio = z.infer<typeof NegocioEsquema>;

/** Persona del equipo que atiende (barbero, doctora, terapeuta…). */
export const PersonaEsquema = z.object({
  id: IdEsquema,
  negocio_id: IdEsquema,
  nombre: texto('El nombre'),
  activo: z.boolean(),
});
export type Persona = z.infer<typeof PersonaEsquema>;

/** Lugar donde se atiende (silla, cabina, consultorio). Opcional: no todos los negocios lo usan. */
export const LugarEsquema = z.object({
  id: IdEsquema,
  negocio_id: IdEsquema,
  nombre: texto('El nombre del lugar'),
  activo: z.boolean(),
});
export type Lugar = z.infer<typeof LugarEsquema>;

export const ServicioEsquema = z.object({
  id: IdEsquema,
  negocio_id: IdEsquema,
  nombre: texto('El nombre del servicio'),
  duracion_min: z
    .number()
    .int('La duración debe ser en minutos enteros.')
    .positive('La duración debe ser mayor a 0.')
    .max(24 * 60, 'La duración no puede pasar de un día.'),
  precio_centavos: z.number().int('El precio va en centavos (entero).').nonnegative('El precio no puede ser negativo.'),
  moneda: MonedaEsquema,
  activo: z.boolean(),
});
export type Servicio = z.infer<typeof ServicioEsquema>;

/** Quién hace qué: una persona del equipo puede dar un servicio. */
export const PersonaServicioEsquema = z.object({
  negocio_id: IdEsquema,
  persona_id: IdEsquema,
  servicio_id: IdEsquema,
});
export type PersonaServicio = z.infer<typeof PersonaServicioEsquema>;

/** Horario semanal de una persona. dia_semana: 0 = domingo … 6 = sábado. */
export const HorarioEsquema = z
  .object({
    id: IdEsquema,
    negocio_id: IdEsquema,
    persona_id: IdEsquema,
    dia_semana: z.number().int().min(0, 'El día va de 0 (domingo) a 6 (sábado).').max(6, 'El día va de 0 (domingo) a 6 (sábado).'),
    abre: HoraEsquema,
    cierra: HoraEsquema,
  })
  .refine((h) => h.cierra > h.abre, { message: 'La hora de cierre debe ser después de la de apertura.', path: ['cierra'] });
export type Horario = z.infer<typeof HorarioEsquema>;

export const ClienteEsquema = z.object({
  id: IdEsquema,
  negocio_id: IdEsquema,
  nombre: texto('El nombre del cliente'),
  telefono: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, 'El teléfono debe tener entre 7 y 20 dígitos.')
    .nullable(),
  email: z.email('El correo no es válido.').nullable(),
  notas: z.string().max(2000, 'Las notas no pueden pasar de 2000 caracteres.').nullable(),
});
export type Cliente = z.infer<typeof ClienteEsquema>;

/**
 * Lo público de un negocio (R19): lo que ve cualquiera sin sesión en GET /negocios/:slug.
 * Sin clientes ni datos internos.
 */
export const NegocioPublicoEsquema = z.object({
  negocio: NegocioEsquema.pick({ id: true, slug: true, nombre: true, giro: true, zona_horaria: true, vocabulario: true }),
  personas: z.array(PersonaEsquema.pick({ id: true, nombre: true })),
  lugares: z.array(LugarEsquema.pick({ id: true, nombre: true })),
  servicios: z.array(ServicioEsquema.omit({ negocio_id: true, activo: true })),
  persona_servicio: z.array(PersonaServicioEsquema.omit({ negocio_id: true })),
  horarios: z.array(z.object({ persona_id: IdEsquema, dia_semana: z.number().int().min(0).max(6), abre: HoraEsquema, cierra: HoraEsquema })),
});
export type NegocioPublico = z.infer<typeof NegocioPublicoEsquema>;
