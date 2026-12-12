/**
 * Agente del panel — catálogo cerrado (R19, design §4).
 * Paso 1 `entender`: pregunta → UNA consulta del catálogo + parámetros. Hoy es por palabras clave (funciona sin red);
 *   en el Worker lo hará Claude con tool use y devolverá exactamente esta misma forma (`Intencion`).
 * Paso 2 `responder`: corre la consulta sobre los datos y arma la pantalla. Las cifras salen de los datos, nunca de la IA.
 */
import type { Vocabulario } from '@deskathon/shared';
import type { Datos } from '../datos/ejemplo';
import { agenda, cancelaciones, clientes, listaEspera, ventas } from '../datos/consultas';
import { RespuestaCompletaEsquema, type Periodo, type RespuestaCompleta, type Tono } from '../datos/esquemas';
import { cambio, cuando, dinero, haceDias, hora, mayuscula, numero, palabras } from '../palabras';
import { inicioDelDia, sumarDias } from '../datos/ejemplo';

export const CONSULTAS = [
  'ventas_total', 'ventas_por', 'citas_del_dia', 'huecos_libres', 'cancelaciones',
  'clientes_frecuentes', 'no_han_vuelto', 'lista_espera', 'fuera_de_catalogo',
] as const;
export type Consulta = (typeof CONSULTAS)[number];

export interface Intencion {
  consulta: Consulta;
  periodo?: Periodo;
  por?: 'persona' | 'servicio' | 'dia';
  /** 0 = hoy, 1 = mañana… */
  dia?: number;
  persona_id?: string;
}

export const normalizar = (s: string) =>
  s.toLocaleLowerCase('es-MX').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();

const tiene = (t: string, ...xs: string[]) => xs.some((x) => t.includes(x));

function periodoDe(t: string, porDefecto: Periodo): Periodo {
  if (tiene(t, 'hoy', 'dia de hoy')) return 'hoy';
  if (tiene(t, 'mes')) return 'mes';
  if (tiene(t, 'semana')) return 'semana';
  return porDefecto;
}

function diaDe(t: string): number {
  if (tiene(t, 'pasado manana')) return 2;
  if (tiene(t, 'manana')) return 1;
  return 0;
}

export function entender(pregunta: string, d: Datos): Intencion {
  const t = normalizar(pregunta);
  const v = palabras(d.negocio.vocabulario);
  const persona = d.personas.find((p) => new RegExp(`\\b${normalizar(p.nombre)}\\b`).test(t));
  const pPersona = [normalizar(v.persona), normalizar(v.personas), 'quien', 'cada uno', 'equipo'];
  const pServicio = [normalizar(v.servicio), normalizar(v.servicios), 'que se vende', 'que mas', 'que piden'];

  if (tiene(t, 'lista de espera', 'en espera', 'esperando')) return { consulta: 'lista_espera' };
  if (tiene(t, 'no han vuelto', 'no ha vuelto', 'no han regresado', 'no ha regresado', 'dejaron de venir', 'perdi', 'hace mucho')) return { consulta: 'no_han_vuelto' };
  if (tiene(t, 'frecuente', 'fiel', 'mejores', 'mas vienen', 'mas viene', 'consentid')) return { consulta: 'clientes_frecuentes' };
  if (tiene(t, 'cancel', 'no vino', 'no vinieron', 'faltaron', 'falto')) return { consulta: 'cancelaciones', periodo: periodoDe(t, 'semana') };
  if (tiene(t, 'hueco', 'libre', 'disponib', 'espacio', 'lugar para')) return { consulta: 'huecos_libres', dia: diaDe(t), persona_id: persona?.id };
  if (tiene(t, 'cita', 'agenda', 'quien viene', 'que tengo', 'a quien', 'pendiente')) return { consulta: 'citas_del_dia', dia: diaDe(t), persona_id: persona?.id };

  const esDinero = tiene(t, 'vend', 'gan', 'lleva', 'cuanto', 'dinero', 'ingres', 'cobr', 'llevamos', 'factur', 'como nos fue', 'como vamos', 'como va', 'como me fue', 'como le fue', 'venta');
  if (esDinero) {
    const periodo = periodoDe(t, tiene(t, 'como nos fue', 'como vamos') ? 'semana' : 'hoy');
    if (tiene(t, ...pServicio)) return { consulta: 'ventas_por', por: 'servicio', periodo };
    if (persona) return { consulta: 'ventas_total', periodo, persona_id: persona.id };
    if (tiene(t, ...pPersona) || tiene(t, 'como nos fue')) return { consulta: 'ventas_por', por: 'persona', periodo };
    if (tiene(t, 'por dia', 'grafica', 'cada dia', 'dia por dia')) return { consulta: 'ventas_por', por: 'dia', periodo: periodo === 'hoy' ? 'semana' : periodo };
    return { consulta: 'ventas_total', periodo };
  }
  return { consulta: 'fuera_de_catalogo' };
}

export function sugeridas(v: Vocabulario): string[] {
  return [
    '¿Cómo nos fue esta semana?',
    `¿Qué lugares libres tengo hoy?`,
    `¿Qué ${v.clientes} no han vuelto?`,
  ];
}

const etiquetaPeriodo: Record<Periodo, string> = { hoy: 'hoy', semana: 'esta semana', mes: 'este mes' };
const contraPeriodo: Record<Periodo, string> = { hoy: 'vs. el mismo día la semana pasada', semana: 'vs. la semana pasada', mes: 'vs. el mes pasado' };

function fraseCambio(pct: number | null, que: string): string {
  if (pct === null) return `Primer periodo con ${que}.`;
  if (pct === 0) return `Igual que el periodo anterior.`;
  return pct > 0 ? `${pct}% más que el periodo anterior.` : `${Math.abs(pct)}% menos que el periodo anterior.`;
}

export function responder(i: Intencion, d: Datos, ahora: Date = new Date()): RespuestaCompleta {
  return { ...responderSinTono(i, d, ahora), tono: TONO[i.consulta] };
}

function responderSinTono(i: Intencion, d: Datos, ahora: Date): RespuestaCompleta {
  const v = palabras(d.negocio.vocabulario);
  const moneda = d.negocio.moneda;
  const persona = i.persona_id ? d.personas.find((p) => p.id === i.persona_id) : undefined;

  switch (i.consulta) {
    case 'ventas_total': {
      const periodo = i.periodo ?? 'hoy';
      const x = ventas(d, periodo, ahora, persona?.id);
      const pct = cambio(x.total, x.total_anterior);
      return {
        tipo: 'cifra',
        titulo: persona ? `Lo que lleva ${persona.nombre} ${etiquetaPeriodo[periodo]}` : `Ventas de ${etiquetaPeriodo[periodo]}`,
        frase: x.citas
          ? `${numero(x.citas)} ${x.citas === 1 ? v.servicio : v.servicios} cobrados. ${fraseCambio(pct, 'ventas')}`
          : `Aún no hay ventas ${etiquetaPeriodo[periodo]}.`,
        datos: { valor: x.total, unidad: 'dinero', moneda, comparacion: { valor: x.total_anterior, etiqueta: contraPeriodo[periodo] } },
      };
    }
    case 'ventas_por': {
      const periodo = i.periodo ?? 'semana';
      const x = ventas(d, periodo, ahora);
      const por = i.por ?? 'persona';
      const puntos = por === 'persona' ? x.por_persona : por === 'servicio' ? x.por_servicio : x.por_dia;
      const top = [...puntos].sort((a, b) => b.valor - a.valor)[0];
      const quien = por === 'persona' ? v.persona : por === 'servicio' ? v.servicio : 'día';
      const titulo = por === 'dia' ? `Ventas día por día, ${etiquetaPeriodo[periodo]}` : `Ventas por ${quien}, ${etiquetaPeriodo[periodo]}`;
      const pct = cambio(x.total, x.total_anterior);
      const frase = !x.total
        ? `Aún no hay ventas ${etiquetaPeriodo[periodo]}.`
        : por === 'dia'
          ? `${dinero(x.total, moneda)} en total. ${fraseCambio(pct, 'ventas')}`
          : `${top!.etiqueta} va arriba con ${dinero(top!.valor, moneda)} de ${dinero(x.total, moneda)}.`;
      return { tipo: 'grafica', titulo, frase, datos: { forma: 'barras', unidad: 'dinero', moneda, puntos } };
    }
    case 'citas_del_dia': {
      const dia = sumarDias(inicioDelDia(ahora), i.dia ?? 0);
      const a = agenda(d, dia);
      const filas = a.personas
        .filter((p) => !persona || p.id === persona.id)
        .flatMap((p) => p.citas.filter((c) => c.estado !== 'cancelada').map((c) => ({ ...c, persona: p.nombre })))
        .filter((c) => (i.dia ?? 0) > 0 || new Date(c.fin) > ahora)
        .sort((x, y) => x.inicio.localeCompare(y.inicio));
      const cuandoTxt = cuando(dia, ahora);
      return {
        tipo: 'lista',
        titulo: `${mayuscula(cuandoTxt)}${persona ? ` con ${persona.nombre}` : ''}: ${numero(filas.length)} ${filas.length === 1 ? 'cita' : 'citas'}${(i.dia ?? 0) === 0 ? ' por delante' : ''}`,
        frase: filas.length ? `La siguiente: ${filas[0]!.cliente} a las ${hora(filas[0]!.inicio)}.` : `No hay citas ${cuandoTxt}${(i.dia ?? 0) === 0 ? ' por delante' : ''}.`,
        datos: {
          filas: filas.slice(0, 12).map((c) => ({ texto: `${hora(c.inicio)} · ${c.cliente}`, detalle: `${c.servicio} con ${c.persona}` })),
          tabla: { encabezados: ['Hora', mayuscula(v.cliente), mayuscula(v.servicio), mayuscula(v.persona)], filas: filas.slice(0, 12).map((c) => [hora(c.inicio), c.cliente, c.servicio, c.persona]) },
        },
      };
    }
    case 'huecos_libres': {
      const dia = sumarDias(inicioDelDia(ahora), i.dia ?? 0);
      const a = agenda(d, dia);
      const filas = a.personas
        .filter((p) => !persona || p.id === persona.id)
        .flatMap((p) => p.huecos.map((h) => ({ ...h, persona: p.nombre })))
        .map((h) => ({ ...h, inicio: (i.dia ?? 0) === 0 && new Date(h.inicio) < ahora ? ahora.toISOString() : h.inicio }))
        .filter((h) => new Date(h.fin).getTime() - new Date(h.inicio).getTime() >= 20 * 60000)
        .sort((x, y) => x.inicio.localeCompare(y.inicio));
      const min = filas.reduce((s, h) => s + (new Date(h.fin).getTime() - new Date(h.inicio).getTime()) / 60000, 0);
      const cuandoTxt = cuando(dia, ahora);
      return {
        tipo: 'lista',
        titulo: `Lugares libres ${cuandoTxt}: ${numero(filas.length)}`,
        frase: filas.length ? `${numero(Math.round(min / 6) / 10)} horas libres en total. ¿Actualizo la lista de espera?` : `Sin lugares libres ${cuandoTxt}: todo lleno.`,
        datos: {
          filas: filas.slice(0, 12).map((h) => ({ texto: `${hora(h.inicio)} – ${hora(h.fin)}`, detalle: `con ${h.persona}` })),
          tabla: {
            encabezados: ['Desde', 'Hasta', mayuscula(v.persona), 'Libre'],
            filas: filas.slice(0, 12).map((h) => [hora(h.inicio), hora(h.fin), h.persona, `${Math.round((new Date(h.fin).getTime() - new Date(h.inicio).getTime()) / 60000)} min`]),
          },
        },
      };
    }
    case 'cancelaciones': {
      const periodo = i.periodo ?? 'semana';
      const x = cancelaciones(d, periodo, ahora);
      return {
        tipo: 'cifra',
        titulo: `Cancelaciones de ${etiquetaPeriodo[periodo]}`,
        frase: x.total ? `${dinero(x.perdido, moneda)} que se iban a perder. El reagendamiento ya busca quién los ocupe.` : `Nadie ha cancelado ${etiquetaPeriodo[periodo]}.`,
        datos: { valor: x.total, unidad: 'numero', comparacion: { valor: x.anterior, etiqueta: contraPeriodo[periodo] } },
      };
    }
    case 'clientes_frecuentes': {
      const x = clientes(d, ahora);
      const top = x.frecuentes[0];
      return {
        tipo: 'lista',
        titulo: `Tus ${v.clientes} más fieles`,
        frase: top ? `${top.nombre} ha venido ${top.visitas} veces. Vale un detalle.` : `Aún no hay ${v.clientes} frecuentes.`,
        datos: {
          filas: x.frecuentes.map((f) => ({ texto: f.nombre, detalle: `${f.visitas} visitas` })),
          tabla: { encabezados: [mayuscula(v.cliente), 'Visitas', 'Última vez'], filas: x.frecuentes.map((f) => [f.nombre, String(f.visitas), haceDias(f.ultima, ahora)]) },
        },
      };
    }
    case 'no_han_vuelto': {
      const x = clientes(d, ahora);
      return {
        tipo: 'lista',
        titulo: `${mayuscula(v.clientes)} que no han vuelto`,
        frase: x.no_han_vuelto.length ? `${x.no_han_vuelto.length} con más de un mes sin venir. Un mensaje los puede traer de regreso.` : `Todos tus ${v.clientes} han vuelto este mes.`,
        datos: {
          filas: x.no_han_vuelto.map((f) => ({ texto: f.nombre, detalle: `${f.dias} días sin venir` })),
          tabla: { encabezados: [mayuscula(v.cliente), 'Sin venir'], filas: x.no_han_vuelto.map((f) => [f.nombre, `${f.dias} días`]) },
        },
      };
    }
    case 'lista_espera': {
      const x = listaEspera(d);
      return {
        tipo: 'lista',
        titulo: `En espera de un lugar: ${x.personas.length}`,
        frase: x.ofertas_pendientes.length ? `${x.ofertas_pendientes.length === 1 ? 'Se liberó un lugar' : `Se liberaron ${x.ofertas_pendientes.length} lugares`} que alguien de aquí puede tomar.` : `Nadie espera por ahora.`,
        datos: {
          filas: x.personas.map((p) => ({ texto: p.nombre, detalle: `${p.servicio}${p.preferencia ? ` · ${p.preferencia}` : ''}` })),
          tabla: { encabezados: [mayuscula(v.cliente), mayuscula(v.servicio), 'Prefiere', 'Espera'], filas: x.personas.map((p) => [p.nombre, p.servicio, p.preferencia ?? '—', haceDias(p.desde, ahora)]) },
        },
      };
    }
    case 'fuera_de_catalogo':
    default:
      return {
        tipo: 'lista',
        titulo: 'Esa todavía no me la sé',
        frase: 'Prueba con una de estas:',
        datos: { filas: sugeridas(v).map((s) => ({ texto: s })) },
        sugeridas: sugeridas(v),
      };
  }
}

const TONO: Record<Consulta, Tono> = {
  ventas_total: 'ventas', ventas_por: 'ventas', citas_del_dia: 'agenda', huecos_libres: 'agenda', cancelaciones: 'alerta',
  clientes_frecuentes: 'clientes', no_han_vuelto: 'clientes', lista_espera: 'espera', fuera_de_catalogo: 'espera',
};

/** Camino completo (local): entender → responder → validar (R23). */
export function preguntar(pregunta: string, d: Datos, ahora: Date = new Date()): RespuestaCompleta {
  const r = responder(entender(pregunta, d), d, ahora);
  const ok = RespuestaCompletaEsquema.safeParse(r);
  if (!ok.success) {
    const v = palabras(d.negocio.vocabulario);
    return { tipo: 'lista', titulo: 'No pude contestar ahorita', frase: 'Prueba con una de estas:', datos: { filas: sugeridas(v).map((s) => ({ texto: s })) }, sugeridas: sugeridas(v) };
  }
  return r;
}
