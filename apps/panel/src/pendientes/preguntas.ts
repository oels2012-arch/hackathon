/**
 * T-046 · Guion fijo del alta dentro del panel (respaldo cuando no hay IA ni API: siempre funciona).
 * De lo general a lo particular. Genérico por giro: solo cambian las palabras del vocabulario (R6).
 * Prohibido escribir palabras de un giro aquí (test/sin-palabras-de-giro.test.ts).
 */
import type { Vocabulario } from '@deskathon/shared';

export type TipoPregunta = 'texto' | 'opciones' | 'archivo';

export interface PreguntaAlta {
  id: string;
  /** Tema corto que va arriba de la pregunta. */
  tema: string;
  /** La pregunta (insight corto, se arma palabra por palabra). */
  texto: string;
  tipo: TipoPregunta;
  opciones?: string[];
  /** Ejemplo dentro del campo. */
  ejemplo?: string;
  /** Para archivos: qué se pide (va en la ventana: "Arrastra aquí {que}"). */
  que?: string;
  /** Lo que dice la voz (si no, el texto). */
  dice?: string;
}

export function preguntasAlta(v: Vocabulario): PreguntaAlta[] {
  return [
    { id: 'horario', tema: 'Tus horarios', texto: '¿Qué días y a qué hora abres?', tipo: 'texto', ejemplo: 'Ej. lunes a sábado de 10 a 8' },
    { id: 'equipo', tema: `Tus ${v.personas}`, texto: `¿Quiénes atienden a tus ${v.clientes}?`, tipo: 'texto', ejemplo: 'Ej. Ana, Luis y Beto' },
    {
      id: 'precios', tema: `Tus ${v.servicios}`, texto: `Pásame tu lista de precios`, tipo: 'archivo', que: 'tu lista de precios',
      dice: 'Pásame tu lista de precios. Arrástrala a la pantalla o tócala para elegirla.',
    },
    { id: 'cobro', tema: 'Cómo cobras', texto: '¿Cómo te pagan?', tipo: 'opciones', opciones: ['Efectivo', 'Tarjeta', 'Transferencia', 'De todo'] },
    {
      id: 'faltas', tema: 'Tu día a día', texto: `¿Qué haces cuando un ${v.cliente} no llega?`, tipo: 'opciones',
      opciones: ['Nada, lo dejo pasar', 'Le cobro', 'Le marco'],
    },
    {
      id: 'menu', tema: `Tus ${v.servicios}`, texto: `Una foto de tu menú de ${v.servicios}`, tipo: 'archivo', que: `la foto de tu menú de ${v.servicios}`,
      dice: `¿Tienes una foto de tu menú de ${v.servicios}? Arrástrala aquí o tócala para elegirla.`,
    },
    {
      id: 'logo', tema: 'Tu marca', texto: 'Por último, tu logo', tipo: 'archivo', que: 'tu logo',
      dice: 'Por último, tu logo. Arrástralo aquí o tócalo para elegirlo.',
    },
  ];
}

/** "después", "luego", "paso", "no sé", "salta"… = para después (voz o texto). */
export function esParaDespues(t: string): boolean {
  const x = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  return /\b(despues|luego|al rato|paso|pasa|salta|saltar|siguiente|no se|no tengo|ahorita no)\b/.test(x);
}

/** "listo", "ya", "ya está"… = terminé de subir (voz). */
export function esListo(t: string): boolean {
  const x = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  return /\b(listo|ya|ya esta|termine|eso es todo|es todo)\b/.test(x);
}

/** Lo que se oyó → una opción (si se parece), o el texto tal cual. */
export function opcionOida(t: string, opciones: string[]): string {
  const limpio = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const x = limpio(t);
  return opciones.find((o) => x.includes(limpio(o).split(',')[0]!.trim())) ?? t.trim();
}

const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/**
 * T-053 · Ruido: lo que Whisper "oye" sin que nadie hable (vacío, una letra, puntos, o sus frases fantasma típicas).
 * No cuenta como respuesta: el onboarding NO avanza solo con ruido.
 */
export function esRuido(t: string): boolean {
  const x = sinAcentos(t).replace(/[^a-zñ0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if ((x.match(/[a-zñ0-9]/g) ?? []).length < 2) return true;
  return /^(gracias( por ver)?|subtitulos?.*|amara.*|suscribete.*|musica|aplausos|risas|m+|e+h+|a+h+|u+m+|h+m+|bye|adios)$/.test(x);
}

/** "sí", "así", "correcto", "eso"… = confirma lo que se entendió. */
export function esSi(t: string): boolean {
  return /^(si|asi|asi es|correcto|eso|exacto|ok|okay|va|dale|claro|perfecto|esta bien|sale)\b/.test(sinAcentos(t).replace(/[^a-zñ ]/g, ''));
}

/** "no", "repetir", "otra vez"… = lo entendido no es; se vuelve a oír. */
export function esRepetir(t: string): boolean {
  return /^(no\b|repet|otra vez|de nuevo|mal\b|esta mal|cambia)/.test(sinAcentos(t).replace(/[^a-zñ ]/g, ''));
}
