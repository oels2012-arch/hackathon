/**
 * Palabras y formatos de pantalla. Los nombres de cosas del negocio SIEMPRE salen del vocabulario (R1–R3).
 * Prohibido escribir aquí palabras de un giro: lo revisa test/sin-palabras-de-giro.test.ts.
 */
import type { Vocabulario } from '@deskathon/shared';

export const VOCABULARIO_GENERICO: Vocabulario = {
  cliente: 'cliente', clientes: 'clientes',
  persona: 'persona', personas: 'personas',
  lugar: 'lugar', lugares: 'lugares',
  servicio: 'servicio', servicios: 'servicios',
};

export function palabras(v?: Partial<Vocabulario> | null): Vocabulario {
  const out = { ...VOCABULARIO_GENERICO };
  for (const k of Object.keys(out) as (keyof Vocabulario)[]) {
    const x = v?.[k]?.trim();
    if (x) out[k] = x;
  }
  return out;
}

export const mayuscula = (s: string) => (s ? s[0]!.toLocaleUpperCase('es-MX') + s.slice(1) : s);

/** Centavos → "$1,250" (sin decimales si son cero). */
// Pulido (trabones) · Crear un Intl.NumberFormat cuesta ~0.1 ms; las escenas formatean cientos de cifras al armarse.
// Se crean una vez por moneda y se reusan.
const formatos = new Map<string, Intl.NumberFormat>();
function formato(moneda: string | null, decimales: 0 | 2): Intl.NumberFormat {
  const k = `${moneda ?? ''}:${decimales}`;
  let f = formatos.get(k);
  if (!f) {
    f = moneda ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: decimales }) : new Intl.NumberFormat('es-MX');
    formatos.set(k, f);
  }
  return f;
}

export function dinero(centavos: number, moneda = 'MXN'): string {
  const v = centavos / 100;
  return formato(moneda, v % 1 === 0 ? 0 : 2).format(v);
}

export function numero(n: number): string {
  return formato(null, 0).format(n);
}

/** "16:00" → "4" / "4:30" (como se dice en voz alta). */
export function horaHablada(iso: string | Date): string {
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  return m ? `${h}:${String(m).padStart(2, '0')}` : `${h}`;
}

export function hora(iso: string | Date): string {
  return new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?\s?m\.?/i, ' $1m');
}

export function diaLargo(iso: string | Date): string {
  return new Date(iso).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "hoy", "mañana", "el sábado". */
export function cuando(iso: string | Date, ahora = new Date()): string {
  const d = new Date(iso);
  const a = new Date(ahora);
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  const dif = Math.round((b.getTime() - a.getTime()) / 86400000);
  if (dif === 0) return 'hoy';
  if (dif === 1) return 'mañana';
  return `el ${d.toLocaleDateString('es-MX', { weekday: 'long' })}`;
}

export function haceDias(iso: string | Date, ahora = new Date()): string {
  const dias = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}

/** Cambio porcentual redondeado; null si no hay base. */
export function cambio(actual: number, anterior: number): number | null {
  if (!anterior) return null;
  return Math.round(((actual - anterior) / anterior) * 100);
}
