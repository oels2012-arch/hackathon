/**
 * T-047 · Lo ÚNICO que la voz IQUORA (ElevenLabs TTS por POST /decir) puede decir en el onboarding del panel.
 * Lo comparten la pantalla (qué pedir) y el Worker (qué aceptar): así /decir nunca es un proxy abierto.
 * Las preguntas cambian con el vocabulario del negocio (texto libre, ≤ 40 letras por palabra), por eso se validan
 * como PLANTILLAS: el texto fijo tiene que ser idéntico y cada hueco del vocabulario solo acepta letras y espacios.
 * Sin DOM ni React: lo importa worker/index.ts.
 */
import type { Vocabulario } from '@deskathon/shared';
import { preguntasAlta } from './preguntas';

/** La voz del proyecto (ElevenLabs "voz de ventas IQUORA"). Nunca otra. */
export const VOZ_IQUORA = '5Fn67DOUB7bmJYb8tMaH';

/** Tope de largo de una frase dicha (la más larga hoy ronda 90 letras con vocabulario largo). */
export const MAX_LETRAS_FRASE = 320;

/**
 * Lo que dice la voz al cerrar (≈1 s, Eddy 12 dic): el panel ya se ve detrás, nada de pantalla de cierre que haga esperar.
 * Lo que falta lo dice el aviso del panel ("Te faltan N cosas"), no la voz.
 */
export function fraseFin(quedan: number): string {
  return quedan ? '¡Listo por ahora!' : '¡Listo!';
}

/** Lo que dice la voz para cada pregunta (en orden). */
export function frasesDePreguntas(v: Vocabulario): string[] {
  return preguntasAlta(v).map((p) => p.dice ?? p.texto);
}

/** Todas las frases para un vocabulario dado (preguntas + cierres posibles). */
export function frasesDichas(v: Vocabulario): string[] {
  const n = preguntasAlta(v).length;
  return [...frasesDePreguntas(v), ...Array.from({ length: n + 1 }, (_, k) => fraseFin(k))];
}

/** Espacios repetidos, saltos y bordes fuera: lo que se valida y lo que se cachea es lo mismo. */
export const limpiarFrase = (t: string) => t.replace(/\s+/g, ' ').trim();

// ── Plantillas ───────────────────────────────────────────────────────────────
const MARCA = '\u0001';
const CLAVES: (keyof Vocabulario)[] = ['cliente', 'clientes', 'persona', 'personas', 'lugar', 'lugares', 'servicio', 'servicios'];
/** Un hueco del vocabulario: 1 a 40 letras (con acentos), espacios, guion o apóstrofo. Nada de signos ni números. */
const HUECO = "[\\p{L}\\p{M}][\\p{L}\\p{M} '\\-]{0,39}";
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cierres posibles. */
const CIERRES = new Set([fraseFin(0), fraseFin(1)]);

let plantillas: RegExp[] | null = null;
function lasPlantillas(): RegExp[] {
  if (plantillas) return plantillas;
  const v = Object.fromEntries(CLAVES.map((k) => [k, `${MARCA}${k}${MARCA}`])) as Vocabulario;
  plantillas = frasesDePreguntas(v).map((f) => new RegExp(`^${escapar(f).replace(new RegExp(`${MARCA}[a-z]+${MARCA}`, 'g'), HUECO)}$`, 'u'));
  return plantillas;
}

/** ¿Esta frase la puede decir la voz IQUORA? (preguntas del onboarding con cualquier vocabulario, o un cierre). */
export function textoPermitido(texto: unknown): texto is string {
  if (typeof texto !== 'string') return false;
  const t = limpiarFrase(texto);
  if (!t || t.length > MAX_LETRAS_FRASE) return false;
  if (CIERRES.has(t)) return true;
  return lasPlantillas().some((r) => r.test(t));
}
