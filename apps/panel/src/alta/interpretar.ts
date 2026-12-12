/**
 * Respaldo por escritura (R5): convierte lo que el dueño escribe (o el botón que toca) en la llamada que dice
 * `responder_con` de /alta/siguiente. Reglas simples, sin IA; si no entiende, lo dice en una frase y la API
 * vuelve a validar todo. La voz no pasa por aquí: el agente arma `valor` él mismo.
 */
import { GIROS, type SiguienteAlta } from '@deskathon/shared';
import type { Giro } from './api';

export type AccionAlta =
  | { tipo: 'guardar'; campo: string; valor: Record<string, unknown> }
  | { tipo: 'plantilla'; giro: Giro }
  | { tipo: 'decidir'; confirmar: string[]; descartar: string[] };

export type Interpretado = { ok: true; acciones: AccionAlta[] } | { ok: false; mensaje: string };

/** Cómo se lee cada giro en pantalla (los botones). */
export const GIRO_TEXTO: Record<Giro, string> = {
  barberia: 'Barbería', unas: 'Uñas', pestanas_cejas: 'Pestañas y cejas', estetica: 'Estética', spa: 'Spa',
  masajes: 'Masajes', tatuajes: 'Tatuajes', dentista: 'Dentista', consultorio: 'Consultorio', otro: 'Otro',
};

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Botones a mostrar: los giros con su nombre bonito; lo demás tal cual. */
export function opcionesVisibles(s: SiguienteAlta | null): string[] {
  const o = s?.pregunta?.opciones ?? [];
  return s?.pregunta?.campo === 'giro' ? o.map((g) => GIRO_TEXTO[g as Giro] ?? g) : o;
}

const SI = /^(si|sip|simon|ok|okay|va|vale|claro|correcto|asi es|esta bien|todo bien|de acuerdo|confirmo|confirmar|perfecto|exacto|eso)\b/;
const NO = /^(no|nop|nel|quita|quitalo|borra|borralo|descarta|descartar|incorrecto|esta mal)\b/;
export const esSi = (t: string) => SI.test(norm(t).replace(/[¡!¿?.,]/g, ''));
export const esNo = (t: string) => NO.test(norm(t).replace(/[¡!¿?.,]/g, ''));

/** "Toño, Luis y Beto" → ["Toño", "Luis", "Beto"]. */
export function nombres(t: string): string[] {
  return t.split(/,|;|\n|\s+y\s+|\s+e\s+/i).map((x) => x.trim().replace(/[.]+$/, '')).filter(Boolean).map((x) => x[0]!.toLocaleUpperCase('es-MX') + x.slice(1));
}

/** "$150", "150 pesos", "150.50" → centavos. */
export function centavos(t: string): number | null {
  const m = norm(t).replace(/,(?=\d{3}\b)/g, '').match(/\$?\s*(\d+(?:[.,]\d{1,2})?)/);
  return m ? Math.round(Number(m[1]!.replace(',', '.')) * 100) : null;
}

/** "30 min", "1 hora", "hora y media", "90" → minutos (múltiplos de 5). */
export function minutos(t: string): number | null {
  const n = norm(t);
  if (/hora y media/.test(n)) return 90;
  if (/media hora/.test(n)) return 30;
  const h = n.match(/(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hora|horas)\b/);
  if (h) return redondear5(Number(h[1]!.replace(',', '.')) * 60);
  if (/\buna hora\b/.test(n)) return 60;
  const m = n.match(/(\d+)\s*(m|min|mins|minutos)?\b/);
  return m ? redondear5(Number(m[1])) : null;
}
const redondear5 = (x: number) => Math.max(5, Math.round(x / 5) * 5);

const DIAS: [RegExp, number][] = [
  [/^dom/, 0], [/^lun/, 1], [/^mar/, 2], [/^mie/, 3], [/^jue/, 4], [/^vie/, 5], [/^sab/, 6],
];
const diaDe = (w: string) => DIAS.find(([r]) => r.test(w))?.[1] ?? null;

/** "lunes a sábado de 10 a 8", "todos los días 9:00 a 19:30", "lun, mié y vie 10am a 6pm". */
export function horario(t: string): { dias: number[]; abre: string; cierra: string } | null {
  const n = norm(t);
  let dias: number[] = [];
  if (/todos los dias|diario|toda la semana/.test(n)) dias = [0, 1, 2, 3, 4, 5, 6];
  else if (/entre semana/.test(n)) dias = [1, 2, 3, 4, 5];
  else {
    const palabras = n.split(/[^a-z]+/).filter(Boolean);
    for (let i = 0; i < palabras.length; i++) {
      const d = diaDe(palabras[i]!);
      if (d === null) continue;
      const siguiente = palabras[i + 1] === 'a' ? diaDe(palabras[i + 2] ?? '') : null;
      if (siguiente !== null) {
        for (let k = d; ; k = (k + 1) % 7) { dias.push(k); if (k === siguiente) break; }
        i += 2;
      } else dias.push(d);
    }
  }
  dias = [...new Set(dias)].sort((a, b) => a - b);
  const horas = [...n.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|de la manana|de la tarde|de la noche)?/g)];
  if (!dias.length || horas.length < 2) return null;
  const aHora = (m: RegExpMatchArray, minimo: number) => {
    let h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    const suf = m[3] ?? '';
    if (/pm|p\.m\.|tarde|noche/.test(suf) && h < 12) h += 12;
    if (!suf && h * 60 + min <= minimo && h < 12) h += 12; // "de 10 a 8" → 20:00
    return h * 60 + min;
  };
  const abre = aHora(horas[0]!, -1);
  const cierra = aHora(horas[1]!, abre);
  if (abre >= cierra || cierra > 24 * 60 - 1) return null;
  const hhmm = (x: number) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
  return { dias, abre: hhmm(abre), cierra: hhmm(cierra) };
}

/** Separa por ; o renglón, y por comas solo si el pedazo trae un nombre ("Básico 150, 30 min" es uno solo). */
function trozos(t: string): string[] {
  const out: string[] = [];
  for (const linea of t.split(/;|\n/)) {
    for (const parte of linea.split(/,(?!\d{3}\b)/)) {
      const conNombre = norm(parte).replace(/\b(\d+|min|mins|minutos|h|hr|hrs|hora|horas|pesos|y)\b|[$.:]/g, '').trim().length > 0;
      if (!conNombre && out.length) out[out.length - 1] += ' ' + parte;
      else out.push(parte);
    }
  }
  return out;
}

/** "Corte 150 30 min; Barba $100" → servicios (precio y duración pueden faltar: se preguntan después). */
export function servicios(t: string): Record<string, unknown>[] {
  return trozos(t).map((pedazo): Record<string, unknown> | null => {
    let resto = pedazo;
    const dur = resto.match(/(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hora|horas|m|min|mins|minutos)\b/i);
    const duracion_min = dur ? minutos(dur[0]) : null;
    if (dur) resto = resto.replace(dur[0], ' ');
    const pre = resto.match(/\$?\s*\d+(?:[.,]\d{1,2})?\s*(pesos)?/i);
    const precio_centavos = pre ? centavos(pre[0]) : null;
    if (pre) resto = resto.replace(pre[0], ' ');
    const nombre = resto.replace(/\b(de|a|por|en|cuesta|dura|y)\s*$/i, '').replace(/[-:·|]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!nombre) return null;
    return {
      nombre: nombre[0]!.toLocaleUpperCase('es-MX') + nombre.slice(1),
      ...(precio_centavos !== null ? { precio_centavos } : {}),
      ...(duracion_min !== null ? { duracion_min } : {}),
    };
  }).filter((x): x is Record<string, unknown> => x !== null);
}

export function giroDe(t: string): Giro | null {
  const n = norm(t);
  for (const g of GIROS) if (n === g || n === norm(GIRO_TEXTO[g])) return g;
  for (const g of GIROS) if (g !== 'otro' && (n.includes(norm(GIRO_TEXTO[g])) || n.includes(g))) return g;
  return null;
}

/** Lo que el dueño contestó → qué llamar. */
export function interpretar(s: SiguienteAlta, texto: string): Interpretado {
  const t = texto.trim();
  const p = s.pregunta;
  const f = s.faltante;
  if (!t) return { ok: false, mensaje: 'Escríbeme tu respuesta.' };
  if (!p || !f) return { ok: false, mensaje: 'Por ahora no hay pregunta pendiente.' };

  if (f.tipo === 'confirmar') {
    if (!f.ref) return { ok: false, mensaje: 'Contéstame sí o no.' };
    if (esSi(t)) return { ok: true, acciones: [{ tipo: 'decidir', confirmar: [f.ref], descartar: [] }] };
    if (esNo(t)) return { ok: true, acciones: [{ tipo: 'decidir', confirmar: [], descartar: [f.ref] }] };
    return { ok: false, mensaje: 'Contéstame sí o no.' };
  }

  const r = s.responder_con;
  if (!r) return { ok: false, mensaje: 'Esto se contesta con los botones de abajo.' };
  if (r.herramienta === 'aplicar_plantilla') {
    const g = giroDe(t);
    return g ? { ok: true, acciones: [{ tipo: 'plantilla', giro: g }] } : { ok: false, mensaje: 'Elige uno de los botones, el que más se parezca.' };
  }
  const campo = r.campo ?? '';
  const base = r.base;
  const guardar = (valor: Record<string, unknown>): AccionAlta => ({ tipo: 'guardar', campo, valor });

  switch (p.campo) {
    case 'nombre': return { ok: true, acciones: [guardar({ nombre: t })] };
    case 'personas': {
      const ns = nombres(t);
      if (!ns.length) return { ok: false, mensaje: 'Dime al menos un nombre.' };
      if (campo === 'persona') return { ok: true, acciones: ns.map((nombre) => guardar({ nombre })) };
      return { ok: true, acciones: [guardar({ ...base, personas: ns.some((x) => norm(x) === 'todos') ? ['Todos'] : ns })] };
    }
    case 'servicios': {
      const ss = servicios(t);
      return ss.length ? { ok: true, acciones: ss.map(guardar) } : { ok: false, mensaje: 'Dime el nombre y el precio, por ejemplo: "Básico 150, 30 min".' };
    }
    case 'precio_centavos': {
      const c = centavos(t);
      return c !== null ? { ok: true, acciones: [guardar({ ...base, precio_centavos: c })] } : { ok: false, mensaje: 'Dime el precio con número, por ejemplo 150.' };
    }
    case 'duracion_min': {
      const m = minutos(t);
      return m !== null ? { ok: true, acciones: [guardar({ ...base, duracion_min: m })] } : { ok: false, mensaje: 'Dime cuánto dura, por ejemplo 30 min.' };
    }
    case 'horario': {
      const h = horario(t);
      if (!h) return { ok: false, mensaje: 'Dime días y horas, por ejemplo: lunes a sábado de 10 a 8.' };
      return { ok: true, acciones: [guardar({ persona: null, ...base, ...h })] };
    }
    default: return { ok: false, mensaje: 'Esto se contesta con los botones de abajo.' };
  }
}
