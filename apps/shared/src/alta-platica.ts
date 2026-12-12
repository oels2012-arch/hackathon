/**
 * T-041 · Onboarding con IA ("alta platicada" Pro). Contrato del guion, del perfil y de la plática.
 * Aditivo: no cambia nada de alta.ts. El perfil (cobro, sucursales, dolores, deseos, notas) vive dentro del dato
 * `negocio` del borrador (alta_dato, jsonb) bajo la llave `perfil`: no necesita columnas nuevas.
 */
import { z } from 'zod';
import { AvanceAltaEsquema, PasoAltaEsquema } from './alta';

/** Orden de la plática: de lo GENERAL a lo PARTICULAR. Los datos (nombre…horarios) los decide `faltantes`; el resto, el perfil. */
export const TEMAS_ALTA = ['nombre', 'giro', 'sucursales', 'equipo', 'servicios', 'horarios', 'cobro', 'faltas', 'agenda', 'algo_mas'] as const;
export const TemaAltaEsquema = z.enum(TEMAS_ALTA);
export type TemaAlta = z.infer<typeof TemaAltaEsquema>;

/** Temas que no son datos del negocio sino del perfil (no bloquean publicar). */
export const TEMAS_PERFIL = ['sucursales', 'cobro', 'faltas', 'agenda', 'algo_mas'] as const;
export const TemaPerfilEsquema = z.enum(TEMAS_PERFIL);
export type TemaPerfil = z.infer<typeof TemaPerfilEsquema>;

export const FORMAS_COBRO = ['efectivo', 'tarjeta', 'transferencia', 'en_linea'] as const;
export const FormaCobroEsquema = z.enum(FORMAS_COBRO);
export type FormaCobro = z.infer<typeof FormaCobroEsquema>;

/** Dolores que se detectan de forma INDIRECTA (nunca se pregunta "¿qué te duele?"). */
export const DOLORES_ALTA = ['faltas', 'cancelaciones', 'cobro', 'clientes_perdidos', 'resenas', 'mensajes'] as const;
export const DolorAltaEsquema = z.enum(DOLORES_ALTA);
export type DolorAlta = z.infer<typeof DolorAltaEsquema>;

/** Funciones Pro que se resaltan al final según lo que se detectó. */
export const FUNCIONES_PRO = ['recordatorios_whatsapp', 'lista_espera', 'cobro_en_linea', 'te_extranamos', 'resenas'] as const;
export const FuncionProEsquema = z.enum(FUNCIONES_PRO);
export type FuncionPro = z.infer<typeof FuncionProEsquema>;

const Nota = z.string().trim().min(1).max(280);

export const PerfilAltaEsquema = z.object({
  cobro: z.array(FormaCobroEsquema).max(4).default([]),
  /** 1 = un solo lugar. null = no se sabe todavía. */
  sucursales: z.number().int().min(1).max(50).nullable().default(null),
  dolores: z.array(DolorAltaEsquema).max(DOLORES_ALTA.length).default([]),
  deseos: z.array(FuncionProEsquema).max(FUNCIONES_PRO.length).default([]),
  /** Notas para el negocio (lo que el dueño contó y no cabe en otro campo). */
  notas: z.array(Nota).max(12).default([]),
  /** Temas del perfil que ya se platicaron (aunque no hayan dejado dato). */
  temas: z.array(TemaPerfilEsquema).max(TEMAS_PERFIL.length).default([]),
});
export type PerfilAlta = z.infer<typeof PerfilAltaEsquema>;

export const DestacadoProEsquema = z.object({
  funcion: FuncionProEsquema,
  titulo: z.string(),
  /** Insight corto (≤ 6 palabras). */
  insight: z.string(),
});
export type DestacadoPro = z.infer<typeof DestacadoProEsquema>;

/** Qué toca platicar ahora. Regla fija, sin IA: es la red de seguridad (y el guion de la plática sin IA). */
export const GuionAltaEsquema = z.object({
  version: z.number().int(),
  paso: PasoAltaEsquema,
  /** preguntar = hay tema; confirmar = hay datos del Lector por confirmar; publicar = toca revisión; publicado = terminó. */
  accion: z.enum(['preguntar', 'confirmar', 'publicar', 'publicado']),
  tema: TemaAltaEsquema.nullable(),
  /** true = pregunta fina del guion (precio de "Corte", confirmar lo del Lector): la IA no la redacta. */
  detalle: z.boolean(),
  pregunta: z.string().nullable(),
  opciones: z.array(z.string()),
  /** Texto de ejemplo del campo (según el giro). */
  ejemplo: z.string().nullable(),
  /** Cuántos temas faltan (para el avance en pantalla). */
  quedan: z.number().int().min(0),
  perfil: PerfilAltaEsquema,
  destacar: z.array(DestacadoProEsquema),
});
export type GuionAlta = z.infer<typeof GuionAltaEsquema>;

const Version = z.number().int().min(0);

export const PlaticaEntradaEsquema = z.object({
  texto: z.string().trim().min(1).max(1000),
  version: Version.optional(),
});
export type PlaticaEntrada = z.infer<typeof PlaticaEntradaEsquema>;

export const PlaticaAltaEsquema = z.object({
  /** ia = entendió la IA y guardó; sin_ia = no se pudo usar la IA (tope, sin llave, falla): NO se guardó nada. */
  modo: z.enum(['ia', 'sin_ia']),
  /** Reacción corta antes de la pregunta ("¡Tres barberos!"). */
  dicho: z.string().nullable(),
  /** Cuántos datos guardó este turno. */
  guardados: z.number().int().min(0),
  avance: AvanceAltaEsquema,
  guion: GuionAltaEsquema,
});
export type PlaticaAlta = z.infer<typeof PlaticaAltaEsquema>;

/** Guardar el perfil sin IA (botones o respaldo por escritura). `tema` se marca como platicado. */
export const PerfilEntradaEsquema = z.object({
  version: Version.optional(),
  tema: TemaPerfilEsquema,
  cobro: z.array(FormaCobroEsquema).max(4).optional(),
  sucursales: z.number().int().min(1).max(50).optional(),
  dolores: z.array(DolorAltaEsquema).max(DOLORES_ALTA.length).optional(),
  deseos: z.array(FuncionProEsquema).max(FUNCIONES_PRO.length).optional(),
  nota: Nota.optional(),
});
export type PerfilEntrada = z.infer<typeof PerfilEntradaEsquema>;

/** Respuesta de /alta/perfil y /alta/acomodar: el avance y lo que sigue. */
export const AvanceYGuionEsquema = z.object({ avance: AvanceAltaEsquema, guion: GuionAltaEsquema });
export type AvanceYGuion = z.infer<typeof AvanceYGuionEsquema>;
export const AcomodarEntradaEsquema = z.object({ version: Version.optional() });
