// Validación y normalización del `valor` de la herramienta guardar_dato (apps/shared/src/herramientas.ts).
// Pura y sin IA: el asistente propone un valor, esta regla decide si sirve y lo deja limpio. Errores en español claro.
import { z } from 'zod';
import { VocabularioEsquema } from '@deskathon/shared';
import { DatoHorario, DatoServicio } from './tipos';

/** Mismos valores que el enum `campo` de guardar_dato (un test los compara con el contrato). */
export const CAMPOS_GUARDAR_DATO = ['nombre', 'zona_horaria', 'persona', 'servicio', 'horario', 'lugar', 'vocabulario'] as const;
export type CampoGuardarDato = (typeof CAMPOS_GUARDAR_DATO)[number];

export type ResultadoGuardarDato =
  | { ok: true; campo: CampoGuardarDato; valor: Record<string, any> }
  | { ok: false; error: string };

const colapsar = (v: unknown): unknown => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v);

const nombreNormalizado = (max: number) =>
  z.preprocess(
    colapsar,
    z.string({ error: (i) => (i.input === undefined ? 'Es obligatorio.' : 'Debe ser texto.') })
      .min(1, 'No puede estar vacío.')
      .max(max, `No puede pasar de ${max} caracteres.`),
  );

const EsquemaNombre = z.object({ nombre: nombreNormalizado(120) });
const EsquemaPersona = z.object({ nombre: nombreNormalizado(200) });
const EsquemaLugar = z.object({ nombre: nombreNormalizado(200) });

function zonaExiste(z_: string): boolean {
  try {
    new Intl.DateTimeFormat('es-MX', { timeZone: z_ });
    return true;
  } catch {
    return false;
  }
}
const EsquemaZona = z.object({
  zona_horaria: z
    .string({ error: 'La zona horaria es obligatoria (p. ej. America/Mexico_City).' })
    .trim()
    .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/, 'La zona horaria debe ser IANA, p. ej. America/Mexico_City.')
    .refine(zonaExiste, 'Esa zona horaria no existe. Usa una IANA, p. ej. America/Mexico_City.'),
});

/** "9:00" → "09:00", "18:00:00" → "18:00". Lo que no entiende lo deja igual para que falle con mensaje. */
function normalizarHora(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(v.trim());
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : v;
}

const ETIQUETA: Record<string, string> = {
  nombre: 'El nombre', zona_horaria: 'La zona horaria', precio_centavos: 'El precio', duracion_min: 'La duración',
  personas: 'Las personas', persona: 'La persona', dias: 'Los días', abre: 'La hora de apertura', cierra: 'La hora de cierre',
};

function aTexto(error: z.ZodError, campo: string): string {
  const i = error.issues[0]!;
  const ultima = [...i.path].reverse().find((p) => typeof p === 'string') as string | undefined;
  const etiqueta = ultima ? (ETIQUETA[ultima] ?? ultima) : `El valor de "${campo}"`;
  return `${etiqueta}: ${i.message}`;
}

function limpiar(entrada: Record<string, unknown>, campo: CampoGuardarDato): Record<string, unknown> {
  const v = { ...entrada };
  if (campo === 'servicio') {
    if ('nombre' in v) v.nombre = colapsar(v.nombre);
    if (Array.isArray(v.personas)) v.personas = v.personas.map(colapsar);
  }
  if (campo === 'horario') {
    v.persona = v.persona === undefined ? null : colapsar(v.persona);
    v.abre = normalizarHora(v.abre);
    v.cierra = normalizarHora(v.cierra);
    if (Array.isArray(v.dias)) v.dias = [...new Set(v.dias)].sort((a, b) => Number(a) - Number(b));
  }
  if (campo === 'vocabulario') for (const k of Object.keys(v)) v[k] = colapsar(v[k]);
  return v;
}

export function validarGuardarDato(campo: string, valor: unknown): ResultadoGuardarDato {
  if (!(CAMPOS_GUARDAR_DATO as readonly string[]).includes(campo)) {
    return { ok: false, error: `El campo "${campo}" no se puede guardar. Los campos válidos son: ${CAMPOS_GUARDAR_DATO.join(', ')}.` };
  }
  const c = campo as CampoGuardarDato;
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    return { ok: false, error: `El valor de "${c}" debe ser un objeto con sus datos, p. ej. { "nombre": "..." }.` };
  }
  const v = limpiar(valor as Record<string, unknown>, c);

  if (c === 'servicio' && 'precio' in v && !('precio_centavos' in v)) {
    return { ok: false, error: 'El precio va en centavos con el nombre precio_centavos: $150 = 15000.' };
  }

  const esquema: z.ZodType<Record<string, any>> =
    c === 'nombre' ? EsquemaNombre
    : c === 'zona_horaria' ? EsquemaZona
    : c === 'persona' ? EsquemaPersona
    : c === 'lugar' ? EsquemaLugar
    : c === 'servicio' ? DatoServicio
    : c === 'horario' ? DatoHorario
    : VocabularioEsquema;

  const r = esquema.safeParse(v);
  return r.success ? { ok: true, campo: c, valor: r.data } : { ok: false, error: aTexto(r.error, c) };
}
