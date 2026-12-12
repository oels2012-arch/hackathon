// IA simulada para el Lector (local y pruebas, sin red; specs/T-021/design.md "Demo").
//   foto o PDF de la lista de El Güero → Corte $150 (0.97), Barba $100 (0.95), Corte + barba $220 (0.82: confianza baja,
//   se pregunta explícito). Sin duración: el alta la pregunta después.
//   contenido con FALLA-SIMULADA → la IA "falla" → archivo "no se pudo leer" y el alta sigue con preguntas (R21).
import type { ExtraccionIA } from '@deskathon/shared';
import type { PeticionExtraer } from '../base/puertos';
import type { IASimulada } from '../base/simulados';

export const MARCA_FALLA = 'FALLA-SIMULADA';

export const EXTRACCION_LISTA_GUERO = {
  servicios: [
    { nombre: 'Corte', precio_centavos: 15000, confianza: 0.97 },
    { nombre: 'Barba', precio_centavos: 10000, confianza: 0.95 },
    { nombre: 'Corte + barba', precio_centavos: 22000, confianza: 0.82 },
  ],
} satisfies Partial<ExtraccionIA>;

function textoDe(p: PeticionExtraer): string {
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(p.contenido), (c) => c.charCodeAt(0)));
  } catch {
    return '';
  }
}

export function extraerSimulado(p: PeticionExtraer): unknown {
  if (textoDe(p).includes(MARCA_FALLA)) throw new Error('la IA simulada tardó demasiado');
  return structuredClone(EXTRACCION_LISTA_GUERO);
}

/** Programa la IA simulada con la lista de precios de El Güero (foto y PDF). */
export function programarLectorGuero(ia: IASimulada): IASimulada {
  for (const tipo of ['imagen', 'pdf']) ia.programarExtraer(tipo, extraerSimulado);
  return ia;
}
