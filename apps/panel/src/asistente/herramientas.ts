/**
 * Herramientas del asistente en el navegador (adr/0006, client tools de ElevenLabs).
 * El asistente solo ELIGE qué consulta; aquí se corre sobre los datos y se arma la pantalla.
 * Lo que se regresa al asistente son cifras ya calculadas para que las diga en voz: nunca las inventa.
 */
import type { Datos } from '../datos/ejemplo';
import type { Periodo, RespuestaCompleta } from '../datos/esquemas';
import { normalizar, responder, type Intencion } from '../orbe/catalogo';
import { dinero, numero } from '../palabras';

export type ConsultaAsistente = 'ventas' | 'citas' | 'huecos' | 'cancelaciones' | 'clientes_frecuentes' | 'no_han_vuelto' | 'lista_espera';

export interface ParamsResponder {
  consulta: ConsultaAsistente;
  periodo?: Periodo;
  agrupar_por?: 'total' | 'persona' | 'servicio' | 'dia';
  dia?: number;
  persona?: string;
}

export function personaPorNombre(d: Datos, nombre?: string): string | undefined {
  if (!nombre?.trim()) return undefined;
  const n = normalizar(nombre);
  return d.personas.find((p) => normalizar(p.nombre) === n || n.includes(normalizar(p.nombre)))?.id;
}

export function intencionDe(p: ParamsResponder, d: Datos): Intencion {
  const persona_id = personaPorNombre(d, p.persona);
  const dia = Math.max(0, Math.min(6, Math.round(p.dia ?? 0)));
  switch (p.consulta) {
    case 'ventas':
      if (!p.agrupar_por || p.agrupar_por === 'total') return { consulta: 'ventas_total', periodo: p.periodo ?? 'hoy', persona_id };
      return { consulta: 'ventas_por', por: p.agrupar_por, periodo: p.periodo ?? 'semana' };
    case 'citas': return { consulta: 'citas_del_dia', dia, persona_id };
    case 'huecos': return { consulta: 'huecos_libres', dia, persona_id };
    case 'cancelaciones': return { consulta: 'cancelaciones', periodo: p.periodo ?? 'semana' };
    case 'clientes_frecuentes': return { consulta: 'clientes_frecuentes' };
    case 'no_han_vuelto': return { consulta: 'no_han_vuelto' };
    case 'lista_espera': return { consulta: 'lista_espera' };
    default: return { consulta: 'fuera_de_catalogo' };
  }
}

/**
 * Resumen corto (texto) que recibe el asistente para decirlo en voz alta.
 * El dinero va YA escrito en pesos ("$5,850"): si le pasamos centavos, el modelo se equivoca al convertir.
 */
export function resumenParaVoz(r: RespuestaCompleta): string {
  const base = { titulo: r.titulo, frase: r.frase };
  const fmt = (v: number, unidad: string, moneda?: string) => (unidad === 'dinero' ? dinero(v, moneda) : numero(v));
  if (r.tipo === 'cifra') {
    const { valor, unidad, moneda, comparacion } = r.datos;
    return JSON.stringify({ ...base, valor: fmt(valor, unidad, moneda), antes: comparacion ? fmt(comparacion.valor, unidad, moneda) : undefined });
  }
  if (r.tipo === 'grafica') {
    const { unidad, moneda } = r.datos;
    return JSON.stringify({ ...base, puntos: r.datos.puntos.slice(0, 7).map((p) => `${p.etiqueta}: ${fmt(p.valor, unidad, moneda)}`) });
  }
  return JSON.stringify({ ...base, primeros: r.datos.filas.slice(0, 3).map((f) => f.texto) });
}

export function ejecutarResponder(p: ParamsResponder, d: Datos, ahora = new Date()): RespuestaCompleta {
  return responder(intencionDe(p, d), d, ahora);
}
