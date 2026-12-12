/**
 * T-041 · Respaldo sin IA del perfil (botones o lo que escriba el dueño): cómo cobra, sucursales, qué pasa cuando
 * alguien no llega, cómo le piden cita y "¿algo más?". Reglas simples; la API vuelve a validar todo.
 * Los dolores se infieren de la respuesta (nunca se pregunta "¿qué te duele?").
 */
import { TEMAS_PERFIL, type FormaCobro, type PerfilEntrada, type TemaAlta, type TemaPerfil } from '@deskathon/shared';
import { norm } from './interpretar';

export const esTemaPerfil = (t: TemaAlta | null | undefined): t is TemaPerfil => !!t && (TEMAS_PERFIL as readonly string[]).includes(t);

const COBRO: [RegExp, FormaCobro][] = [
  [/efectivo|cash|billete/, 'efectivo'],
  [/tarjeta|terminal|credito|debito|clip/, 'tarjeta'],
  [/transfer|spei|deposito/, 'transferencia'],
  [/en linea|linea|online|link|liga de pago|mercado ?pago|paypal|stripe/, 'en_linea'],
];

const NUMEROS: Record<string, number> = { uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 };

export type PerfilInterpretado = { ok: true; entrada: PerfilEntrada } | { ok: false; mensaje: string };

/** Nota corta con lo que contó (si no es un simple "no" ni el botón). */
function nota(texto: string, prefijo = ''): string | undefined {
  const t = texto.trim().replace(/\s+/g, ' ');
  if (!t || /^(no|nop|nel|nada|es todo|no, es todo|ninguna?)\b[.!]*$/i.test(norm(t))) return undefined;
  return `${prefijo}${t}`.slice(0, 280);
}

export function interpretarPerfil(tema: TemaPerfil, texto: string): PerfilInterpretado {
  const n = norm(texto);
  if (!n) return { ok: false, mensaje: 'Escríbeme tu respuesta.' };
  switch (tema) {
    case 'sucursales': {
      if (/solo|un solo|uno\b|una\b|nada mas|unica/.test(n) && !/\d/.test(n)) return { ok: true, entrada: { tema, sucursales: 1 } };
      const d = n.match(/\d+/);
      const pal = Object.entries(NUMEROS).find(([k]) => new RegExp(`\\b${k}\\b`).test(n));
      const num = d ? Number(d[0]) : pal ? pal[1] : null;
      if (num && num >= 1 && num <= 50) return { ok: true, entrada: { tema, sucursales: num } };
      return { ok: false, mensaje: 'Dime cuántos lugares, por ejemplo: solo uno, o 2.' };
    }
    case 'cobro': {
      const cobro = COBRO.filter(([r]) => r.test(n)).map(([, c]) => c);
      if (!cobro.length) return { ok: false, mensaje: 'Elige cómo te pagan: efectivo, tarjeta, transferencia o en línea.' };
      return { ok: true, entrada: { tema, cobro } };
    }
    case 'faltas': {
      const pierde = /se pierde|pierdo|vacio|nadie|nada/.test(n);
      const avisa = /aviso|llamo|marco|escribo|alguien|lista|espera|otro/.test(n);
      const casiNo = /casi no|nunca|no pasa|rara vez/.test(n);
      const dolores: PerfilEntrada['dolores'] = casiNo ? [] : pierde ? ['faltas', 'cancelaciones'] : avisa ? ['cancelaciones'] : ['faltas'];
      const extra = ['se pierde', 'le aviso a alguien', 'casi no pasa'].includes(n) ? undefined : nota(texto, 'Si alguien no llega: ');
      return { ok: true, entrada: { tema, dolores, ...(extra ? { nota: extra } : {}) } };
    }
    case 'agenda': {
      const deseos: NonNullable<PerfilEntrada['deseos']> = [];
      const dolores: NonNullable<PerfilEntrada['dolores']> = [];
      if (/whats|wasa|mensaje/.test(n)) { deseos.push('recordatorios_whatsapp'); dolores.push('mensajes'); }
      if (/llama|telefono|marcan/.test(n)) deseos.push('recordatorios_whatsapp');
      if (/sin cita|llegan|caminando|pasan/.test(n)) deseos.push('lista_espera');
      if (/redes|instagram|facebook|face|insta|google/.test(n)) deseos.push('resenas');
      return { ok: true, entrada: { tema, deseos: [...new Set(deseos)], dolores, nota: `Piden cita por: ${texto.trim()}`.slice(0, 280) } };
    }
    case 'algo_mas': {
      const x = nota(texto);
      return { ok: true, entrada: { tema, ...(x ? { nota: x } : {}) } };
    }
  }
}
