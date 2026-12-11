// Tipos locales del alta (borrador de datos que cuenta el dueño). Viven aquí porque el contrato de
// apps/shared aún no los trae; si llegan a shared, se cambia este archivo por un re-export.
import { z } from 'zod';
import { IdEsquema } from '@deskathon/shared';

const Texto = z.string({ error: (i) => (i.input === undefined ? 'Es obligatorio.' : 'Debe ser texto.') }).trim().min(1, 'No puede estar vacío.').max(200, 'No puede pasar de 200 caracteres.');
const HoraHHMM = z.string({ error: (i) => (i.input === undefined ? 'La hora es obligatoria (HH:MM).' : 'La hora debe ser texto con formato HH:MM.') }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener formato HH:MM (24 horas).');

export const PASOS_ALTA = ['negocio', 'equipo', 'servicios', 'horarios', 'clientes', 'revision', 'publicado'] as const;
export const PasoAltaEsquema = z.enum(PASOS_ALTA);
export type PasoAlta = z.infer<typeof PasoAltaEsquema>;

export const TIPOS_DATO = ['negocio', 'vocabulario', 'persona', 'servicio', 'horario', 'cliente'] as const;
export const TipoDatoEsquema = z.enum(TIPOS_DATO);
export type TipoDato = z.infer<typeof TipoDatoEsquema>;

export const EstadoDatoEsquema = z.enum(['propuesto', 'confirmado', 'descartado']);
export type EstadoDato = z.infer<typeof EstadoDatoEsquema>;
/** sistema = lo propone la API sin IA (plantilla por giro). */
export const OrigenDatoEsquema = z.enum(['formulario', 'respuesta', 'lector', 'sistema']);
export type OrigenDato = z.infer<typeof OrigenDatoEsquema>;

export const DatoNegocio = z.object({
  nombre: Texto,
  giro: z.string().trim().max(80).default(''),
  zona_horaria: z.string().min(1).max(60).default('America/Mexico_City'),
});
export type DatoNegocio = z.infer<typeof DatoNegocio>;

export const DatoPersona = z.object({ nombre: Texto });
export type DatoPersona = z.infer<typeof DatoPersona>;

/** Lugar (silla, cabina, consultorio). */
export const DatoLugar = z.object({ nombre: Texto });
export type DatoLugar = z.infer<typeof DatoLugar>;

/**
 * Servicio. Precio y duración pueden faltar mientras es borrador (la foto no trae duración).
 * personas: undefined = aún no se pregunta; [] = lo hacen todos; ['Toño'] = solo esas personas (por nombre).
 */
export const DatoServicio = z.object({
  nombre: Texto,
  precio_centavos: z.number({ error: 'El precio debe ser un número (en centavos).' }).int('El precio va en centavos enteros: $150 = 15000.').min(0, 'El precio no puede ser negativo.').max(100_000_000, 'El precio es demasiado alto.').optional(),
  duracion_min: z.number({ error: 'La duración debe ser un número de minutos.' }).int('La duración va en minutos enteros.').min(15, 'La duración mínima es de 15 minutos.').max(480, 'La duración máxima es de 8 horas (480 minutos).').multipleOf(5, 'La duración va en múltiplos de 5 minutos.').optional(),
  personas: z.array(Texto).max(50).optional(),
});
export type DatoServicio = z.infer<typeof DatoServicio>;

/** Bloque de horario. persona null = "todos igual". dias: 0 = domingo … 6 = sábado. */
export const DatoHorario = z
  .object({
    persona: Texto.nullable(),
    dias: z.array(z.number({ error: 'Los días son números del 0 (domingo) al 6 (sábado).' }).int().min(0, 'Los días van de 0 (domingo) a 6 (sábado).').max(6, 'Los días van de 0 (domingo) a 6 (sábado).'), { error: 'Los días deben ser una lista, p. ej. [1,2,3].' }).min(1, 'Indica al menos un día.').max(7),
    abre: HoraHHMM,
    cierra: HoraHHMM,
  })
  .refine((h) => h.abre < h.cierra, { message: 'La hora de cierre debe ser después de la de apertura.', path: ['cierra'] });
export type DatoHorario = z.infer<typeof DatoHorario>;

export const DatoCliente = z.object({
  nombre: Texto,
  telefono: z.string().regex(/^\d{10}$/, 'El teléfono debe tener 10 dígitos.'),
  email: z.email().nullable().optional(),
});
export type DatoCliente = z.infer<typeof DatoCliente>;

export const DatoAlta = z.object({
  id: IdEsquema,
  tipo: TipoDatoEsquema,
  datos: z.record(z.string(), z.unknown()),
  estado: EstadoDatoEsquema,
  origen: OrigenDatoEsquema,
  confianza: z.number().min(0).max(1).nullable(),
  archivo_id: IdEsquema.nullable(),
  /** Si choca con algo ya confirmado: el id del dato que reemplazaría. */
  reemplaza_id: IdEsquema.nullable(),
});
export type DatoAlta = z.infer<typeof DatoAlta>;

export const Faltante = z.object({
  paso: PasoAltaEsquema,
  campo: z.string(),
  /** confirmar = hay un propuesto esperando el sí del dueño; vacio = no hay dato. */
  tipo: z.enum(['confirmar', 'vacio']),
  /** id del dato al que se refiere (servicio sin duración, propuesto por confirmar…). */
  ref: IdEsquema.optional(),
});
export type Faltante = z.infer<typeof Faltante>;

/** Lo que el Lector (IA) devuelve al leer un archivo; se valida antes de proponer. */
const Confianza = z.number().min(0).max(1);
export const ExtraccionIA = z.object({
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
  /** Crudo: se normalizan teléfonos y se omiten filas inválidas. */
  clientes: z.array(z.object({
    nombre: z.string().max(200).nullable().optional(),
    telefono: z.string().max(40).nullable().optional(),
    email: z.string().max(200).nullable().optional(),
    confianza: Confianza,
  })).max(5000).default([]),
});
export type ExtraccionIA = z.infer<typeof ExtraccionIA>;
