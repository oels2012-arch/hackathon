/**
 * Mapa de calor día × hora: cuánto se vende EN PROMEDIO cada día de la semana a cada hora (últimas 8 semanas
 * cerradas, solo lo cobrado). Responde "¿cuándo vendo más?" de un vistazo. Pura; la prueba el test de formas.
 */
import { serviciosConBajas, sumarDias, type Datos } from '../../datos/ejemplo';
import { inicioSemana } from '../../datos/consultas';

export const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;
export const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;

export interface MapaCalor {
  /** Días que abre, de lunes a domingo (0 = domingo). */
  dias: number[];
  /** Horas de la rejilla (de la que abre a la última que atiende). */
  horas: number[];
  /** valores[fila día][columna hora] = promedio por semana, en centavos. */
  valores: number[][];
  max: { dia: number; hora: number; valor: number };
}

const SEMANAS = 8;

export function mapaDeCalor(d: Datos, ahora: Date): MapaCalor {
  const dias = [1, 2, 3, 4, 5, 6, 0].filter((x) => d.dias.includes(x));
  const abre = Math.min(d.abre, ...Object.values(d.horarioDias ?? {}).map((h) => h![0]));
  const cierra = Math.max(d.cierra, ...Object.values(d.horarioDias ?? {}).map((h) => h![1]));
  const horas = Array.from({ length: Math.max(1, cierra - abre) }, (_, k) => abre + k);
  const valores = dias.map(() => horas.map(() => 0));
  const hasta = inicioSemana(ahora);
  const desde = sumarDias(hasta, -7 * SEMANAS);
  const precio = new Map(serviciosConBajas(d).map((s) => [s.id, s.precio_centavos]));
  for (const c of d.citas) {
    if (c.estado !== 'atendida' || c.inicio < desde || c.inicio >= hasta) continue;
    const f = dias.indexOf(c.inicio.getDay());
    const k = horas.indexOf(c.inicio.getHours());
    if (f < 0 || k < 0) continue;
    valores[f]![k]! += c.cobrado_centavos ?? precio.get(c.servicio_id) ?? 0;
  }
  let max = { dia: dias[0] ?? 1, hora: horas[0]!, valor: 0 };
  valores.forEach((fila, f) => fila.forEach((v, k) => {
    const prom = Math.round(v / SEMANAS / 100) * 100; // pesos enteros
    fila[k] = prom;
    if (prom > max.valor) max = { dia: dias[f]!, hora: horas[k]!, valor: prom };
  }));
  return { dias, horas, valores, max };
}

/** "5 pm", "10 am", "12 pm". */
export const horaCorta = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
