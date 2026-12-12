/**
 * Datos de cada escena. Si la escena no recibe datos, los arma desde el negocio de ejemplo (datos/ejemplo.ts).
 * Todas las horas van en minutos desde medianoche; el dinero en centavos.
 * Si es de noche o el día no abre, la demo usa la siguiente tarde que abre (así siempre hay algo que ver).
 */
import type { Vocabulario } from '@deskathon/shared';
import { crearDatos, esDePaso, inicioDelDia, personasConBajas, serviciosConBajas, sumarDias, SLUG_POR_DEFECTO, type CitaEj, type Datos } from '../datos/ejemplo';
import { reaplicarCambios } from '../datos/almacen';
import { precio } from '../datos/consultas';
import { inicioSemana, ventas } from '../datos/consultas';

export type EstadoLugar = 'ocupado' | 'reservado' | 'libre';
export interface Persona { nombre: string; color: number }
export interface Bloque { persona: number; ini: number; fin: number; cliente?: string; servicio?: string; /** T-022: apartada desde la página. */ origen?: string }

export interface DatosResumen { citas: number; vendido: number; porAtender: number; moneda: string }
export interface DatosLocal {
  lugares: { id: string; nombre: string; persona: string; x: number; y: number; estado: EstadoLugar; detalle: string }[];
  /** Cambio a animar: ese lugar pasa al estado nuevo (p. ej. reservado → libre al cancelar). */
  cambio?: { id: string; a: EstadoLugar; detalle: string };
}
export interface DatosSiguiente { cliente: string; servicio: string; persona: string; ini: number; faltan: number }
export interface DatosSemana {
  abre: number; cierra: number; personas: Persona[];
  dias: { etiqueta: string; numero: number; hoy: boolean; citas: Bloque[] }[];
}
export interface DatosDia { abre: number; cierra: number; personas: Persona[]; citas: Bloque[]; /** "mañana", "el viernes"… (sin él: hoy). */ dicho?: string }
export interface DatosAgendar extends DatosDia { nueva: Bloque & { cuando: string } }
export interface DatosReagendar extends DatosDia { mover: Bloque; a: { persona: number; ini: number } }
export interface Fila { titulo: string; detalle: string; extra?: string; marca?: 'mal' | 'bien' }
export interface DatosCancelaciones { total: number; canceladas?: number; noVinieron?: number; perdido: number; moneda: string; filas: Fila[]; propuesta?: { cliente: string; libre: string } }
export interface DatosLista { total: number; filas: Fila[] }
export interface DatosNuevos { total: number; nombres: string[] }
export interface Punto { etiqueta: string; valor: number }
export interface DatosRanking { unidad: 'dinero' | 'numero'; moneda: string; puntos: Punto[] }
/** Clientes que dejaron de venir (> 30 días): la barra es cuántos días llevan sin venir. */
export interface DatosPerdidos extends DatosRanking { perdidos: true; total: number }
/** Ventas por día con un día en foco ("ayer", "el lunes"). */
export interface DatosVentasFoco extends DatosRanking { foco: number; dicho: string }
export interface DatosFicha { nombre: string; visitas: number; gastado: number; moneda: string; cadaCuanto: number; ultimo: string; nota?: string }
export interface DatosRegistrar { antes: number; monto: number; moneda: string; cliente: string; persona: string; /** T-054: qué se cobró (sin cliente se dice esto). */ que?: string }
export interface DatosOcupacion { personas: { nombre: string; color: number; pct: number }[] }
export interface DatosHorarios { abre: number; cierra: number; personas: { nombre: string; color: number; entra: number; sale: number }[] }

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const LARGO: Record<string, string> = { lun: 'lunes', mar: 'martes', 'mié': 'miércoles', jue: 'jueves', vie: 'viernes', 'sáb': 'sábado', dom: 'domingo' };
/** "Sáb" → "sábado". */
export const diaLargo = (corto: string) => LARGO[corto.toLowerCase()] ?? corto;

let cache: { d: Datos; ahora: Date; clave: string } | null = null;


/** Pocos minutos antes de una cita, el lugar se marca como "cita pronto" (amarillo). */
export const MIN_CITA_PRONTO = 30;

/**
 * Negocio de ejemplo + el "ahora" de la demo (dentro del horario).
 * Se arma una vez por día: lo que el dueño cambie con la voz (agendar, cancelar…) se queda en memoria.
 */
export function base(): { d: Datos; ahora: Date } {
  const real = new Date();
  const clave = real.toDateString();
  if (cache && cache.clave === clave) return cache;
  const d = crearDatos(SLUG_POR_DEFECTO, real);
  let ahora = real;
  const min = real.getHours() * 60 + real.getMinutes();
  const abierto = d.dias.includes(real.getDay()) && min >= d.abre * 60 + 30 && min < d.cierra * 60 - 60;
  if (!abierto) {
    // Hoy a media tarde si hoy abre; si no, la siguiente tarde que abre.
    for (let i = 0; i < 8; i++) {
      const dia = sumarDias(inicioDelDia(real), i);
      if (!d.dias.includes(dia.getDay())) continue;
      const t = new Date(dia);
      t.setHours(16, 10, 0, 0);
      ahora = t;
      break;
    }
  }
  acomodarDemo(d, ahora);
  // T-054: lo que el dueño configuró o registró en esta sesión (precios, horario, equipo, ventas) vuelve a aplicarse.
  reaplicarCambios(d);
  cache = { d, ahora, clave };
  return cache;
}

/** Solo pruebas: vuelve a armar el negocio de ejemplo. */
export function _reiniciarBase() { cache = null; }

/**
 * La demo necesita ver los tres colores del mapa: el primer lugar atendiendo ahora, el segundo con cita en
 * ~20 min (amarillo) y el tercero libre. Se acomodan las citas reales una sola vez (después, los cambios
 * de la voz las mueven de verdad y el mapa los refleja tal cual).
 */
function acomodarDemo(d: Datos, ahora: Date) {
  const [p0, p1, p2] = d.personas;
  if (!p0 || !p1 || !p2) return;
  const t = ahora.getTime();
  const quitar = (pid: string, desde: number, hasta: number) => {
    d.citas = d.citas.filter((c) => !(c.persona_id === pid && c.estado !== 'cancelada' && c.inicio.getTime() < hasta && c.fin.getTime() > desde));
  };
  const poner = (pid: string, ini: number, cliente: number, servicio = 0) => {
    const s = d.servicios[servicio] ?? d.servicios[0]!;
    const inicio = new Date(ini);
    const fin = new Date(ini + s.duracion_min * 60000);
    quitar(pid, inicio.getTime(), fin.getTime());
    d.citas.push({ id: `demo-${pid}-${ini}`, persona_id: pid, servicio_id: s.id, cliente_id: d.clientes[cliente % d.clientes.length]!.id, inicio, fin, estado: 'confirmada' });
  };
  const redondo = (x: number) => Math.round(x / 600000) * 600000;
  // p0: atendiendo ahora (empezó hace 10 min).
  poner(p0.id, redondo(t - 10 * 60000), 0, 0);
  // p1: libre ahora y cita en ~20 min.
  quitar(p1.id, t - 60 * 60000, t + 20 * 60000);
  poner(p1.id, redondo(t + 20 * 60000), 1, 0);
  // p2: libre la siguiente hora.
  quitar(p2.id, t - 60 * 60000, t + 60 * 60000);
  d.citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

export function vocabularioEjemplo(): Vocabulario {
  return base().d.negocio.vocabulario;
}

export const minDe = (x: Date) => x.getHours() * 60 + x.getMinutes();
const vivas = (c: CitaEj) => c.estado !== 'cancelada';
export const mismoDia = (a: Date, b: Date) => inicioDelDia(a).getTime() === inicioDelDia(b).getTime();
const nombre = <T extends { id: string; nombre: string }>(l: T[], id: string) => l.find((x) => x.id === id)?.nombre ?? '—';
export { precio } from '../datos/consultas';

export function horaTexto(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}`;
}

export function personas(d: Datos): Persona[] {
  return d.personas.map((p, i) => ({ nombre: p.nombre, color: i }));
}

export function bloque(d: Datos, c: CitaEj): Bloque {
  return {
    persona: d.personas.findIndex((p) => p.id === c.persona_id),
    ini: minDe(c.inicio), fin: minDe(c.fin),
    // T-044: los de paso (sin cita) no están en la lista de clientes.
    cliente: esDePaso(c.cliente_id) ? 'De paso' : nombre(d.clientes, c.cliente_id).split(' ')[0],
    servicio: nombre(serviciosConBajas(d), c.servicio_id),
    ...(c.nueva && c.origen ? { origen: c.origen } : {}),
  };
}

export function citasDelDia(d: Datos, dia: Date): CitaEj[] {
  // T-054: las de alguien que se dio de baja no se pintan en la agenda (su lugar ya no existe).
  const ids = new Set(d.personas.map((p) => p.id));
  return d.citas.filter((c) => vivas(c) && mismoDia(c.inicio, dia) && ids.has(c.persona_id));
}

export const ejemplo = {
  resumen(): DatosResumen {
    const { d, ahora } = base();
    const hoy = citasDelDia(d, ahora);
    const pasadas = hoy.filter((c) => c.fin <= ahora && c.estado !== 'no_vino');
    return {
      citas: hoy.length,
      vendido: pasadas.reduce((s, c) => s + precio(d, c), 0),
      porAtender: hoy.filter((c) => c.inicio > ahora).length,
      moneda: d.negocio.moneda,
    };
  },

  local(): DatosLocal {
    const { d, ahora } = base();
    const lugares = (d.lugares ?? d.personas.map((p, i) => ({ id: `l${i + 1}`, nombre: `${i + 1}`, persona: p.nombre, x: (i + 1) / (d.personas.length + 1), y: 0.3 }))).map((l) => {
      const p = d.personas.find((x) => x.nombre === l.persona);
      const suyas = d.citas.filter((c) => vivas(c) && c.persona_id === p?.id && mismoDia(c.inicio, ahora));
      const ahoraMismo = suyas.find((c) => c.inicio <= ahora && c.fin > ahora);
      const prox = suyas.find((c) => c.inicio > ahora);
      const estado: EstadoLugar = ahoraMismo ? 'ocupado' : prox && prox.inicio.getTime() - ahora.getTime() <= MIN_CITA_PRONTO * 60000 ? 'reservado' : 'libre';
      const detalle = ahoraMismo ? `Hasta ${horaTexto(minDe(ahoraMismo.fin))}` : prox ? `Cita ${horaTexto(minDe(prox.inicio))}` : 'Sin citas';
      return { ...l, estado, detalle };
    });
    return { lugares };
  },

  siguiente(): DatosSiguiente {
    const { d, ahora } = base();
    const c = d.citas.find((x) => vivas(x) && x.inicio > ahora) ?? d.citas[d.citas.length - 1]!;
    return {
      cliente: nombre(d.clientes, c.cliente_id), servicio: nombre(serviciosConBajas(d), c.servicio_id), persona: nombre(personasConBajas(d), c.persona_id),
      ini: minDe(c.inicio), faltan: Math.max(1, Math.round((c.inicio.getTime() - ahora.getTime()) / 60000)),
    };
  },

  semana(): DatosSemana {
    const { d, ahora } = base();
    const lunes = inicioSemana(ahora);
    const dias: DatosSemana['dias'] = [];
    for (let i = 0; i < 7; i++) {
      const dia = sumarDias(lunes, i);
      if (!d.dias.includes(dia.getDay())) continue;
      dias.push({ etiqueta: DIAS[dia.getDay()]!, numero: dia.getDate(), hoy: mismoDia(dia, ahora), citas: citasDelDia(d, dia).map((c) => bloque(d, c)) });
    }
    return { abre: d.abre * 60, cierra: d.cierra * 60, personas: personas(d), dias };
  },

  dia(fecha?: Date, dicho?: string): DatosDia {
    const { d, ahora } = base();
    return { abre: d.abre * 60, cierra: d.cierra * 60, personas: personas(d), citas: citasDelDia(d, fecha ?? ahora).map((c) => bloque(d, c)), dicho };
  },

  agendar(): DatosAgendar {
    const { d, ahora } = base();
    let dia = sumarDias(inicioDelDia(ahora), 1);
    while (!d.dias.includes(dia.getDay())) dia = sumarDias(dia, 1);
    const citas = citasDelDia(d, dia).map((c) => bloque(d, c));
    const libre = buscarLibre(citas, 0, 17 * 60, 30, d.cierra * 60) ?? buscarLibre(citas, 1, d.abre * 60, 30, d.cierra * 60) ?? { persona: 0, ini: 17 * 60 };
    const juan = d.clientes[1]!.nombre.split(' ')[0];
    return {
      abre: d.abre * 60, cierra: d.cierra * 60, personas: personas(d), citas,
      nueva: { persona: libre.persona, ini: libre.ini, fin: libre.ini + 30, cliente: juan, servicio: d.servicios[0]!.nombre, cuando: 'mañana' },
    };
  },

  reagendar(): DatosReagendar {
    const { d, ahora } = base();
    const dia = citasDelDia(d, ahora).map((c) => bloque(d, c));
    const mover = dia.find((b) => b.persona === 0 && b.ini >= 12 * 60 && b.ini <= 15 * 60) ?? dia.find((b) => b.persona === 0) ?? dia[0]!;
    const dur = mover.fin - mover.ini;
    const resto = dia.filter((b) => b !== mover);
    const destino = buscarLibre(resto, 1, mover.ini + 120, dur, d.cierra * 60)
      ?? buscarLibre(resto, 2, mover.ini + 120, dur, d.cierra * 60)
      ?? buscarLibre(resto, 1, mover.ini + 60, dur, d.cierra * 60)
      ?? buscarLibre(resto, 0, mover.ini + 60, dur, d.cierra * 60)
      ?? { persona: mover.persona, ini: Math.min(mover.ini + 120, d.cierra * 60 - dur) };
    return { abre: d.abre * 60, cierra: d.cierra * 60, personas: personas(d), citas: resto, mover, a: destino };
  },

  cancelaciones(): DatosCancelaciones {
    const { d, ahora } = base();
    const desde = sumarDias(inicioDelDia(ahora), -6);
    const hasta = sumarDias(inicioDelDia(ahora), 1);
    const cs = d.citas.filter((c) => (c.estado === 'cancelada' || c.estado === 'no_vino') && c.inicio >= desde && c.inicio < hasta).reverse();
    const o = d.ofertas[0];
    return {
      total: cs.length, canceladas: cs.filter((c) => c.estado === 'cancelada').length, noVinieron: cs.filter((c) => c.estado === 'no_vino').length,
      perdido: cs.reduce((s, c) => s + precio(d, c), 0), moneda: d.negocio.moneda,
      filas: cs.slice(0, 6).map((c) => ({
        titulo: nombre(d.clientes, c.cliente_id),
        detalle: `${DIAS[c.inicio.getDay()]} ${horaTexto(minDe(c.inicio))} · ${nombre(personasConBajas(d), c.persona_id)}`,
        extra: c.estado === 'cancelada' ? 'Canceló' : 'No vino', marca: 'mal' as const,
      })),
      propuesta: o ? { cliente: nombre(d.clientes, o.cliente_id), libre: `${horaTexto(minDe(o.inicio))} con ${nombre(personasConBajas(d), o.persona_id)}` } : undefined,
    };
  },

  espera(): DatosLista {
    const { d, ahora } = base();
    return {
      total: d.espera.length,
      filas: d.espera.map((e) => {
        const dias = Math.max(0, Math.round((ahora.getTime() - e.desde.getTime()) / 86400000));
        return { titulo: nombre(d.clientes, e.cliente_id), detalle: `${nombre(serviciosConBajas(d), e.servicio_id)}${e.preferencia ? ` · ${e.preferencia}` : ''}`, extra: dias === 0 ? 'Hoy' : `Hace ${dias} d` };
      }),
    };
  },

  clientes(): DatosLista {
    const { d, ahora } = base();
    const visitas = conteoVisitas(d, sumarDias(ahora, -70), ahora);
    const filas = d.clientes
      .map((c) => ({ c, v: visitas.get(c.id) ?? { n: 0, ultima: null as Date | null } }))
      .filter((x) => x.v.ultima)
      .sort((a, b) => b.v.ultima!.getTime() - a.v.ultima!.getTime())
      .slice(0, 7)
      .map(({ c, v }) => ({ titulo: c.nombre, detalle: `${v.n} visitas`, extra: haceTexto(v.ultima!, ahora) }));
    return { total: d.clientes.length, filas };
  },

  nuevos(): DatosNuevos {
    const { d } = base();
    const n = d.nuevos ?? [];
    return { total: n.length, nombres: n };
  },

  frecuentes(): DatosRanking {
    const { d, ahora } = base();
    const visitas = conteoVisitas(d, sumarDias(ahora, -60), ahora);
    const puntos = d.clientes
      .map((c) => ({ etiqueta: c.nombre.split(' ').slice(0, 2).join(' '), valor: visitas.get(c.id)?.n ?? 0 }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 5);
    return { unidad: 'numero', moneda: d.negocio.moneda, puntos };
  },

  /** Clientes que vinieron alguna vez y llevan más de 30 días sin venir (los que más tiempo llevan, primero). */
  perdidos(): DatosPerdidos {
    const { d, ahora } = base();
    const visitas = conteoVisitas(d, sumarDias(ahora, -365), ahora);
    const limite = sumarDias(ahora, -30);
    const todos = d.clientes
      .map((c) => ({ c, ultima: visitas.get(c.id)?.ultima ?? null }))
      .filter((x): x is { c: typeof x.c; ultima: Date } => !!x.ultima && x.ultima < limite)
      .map(({ c, ultima }) => ({ etiqueta: c.nombre.split(' ').slice(0, 2).join(' '), valor: Math.floor((ahora.getTime() - ultima.getTime()) / 86400000) }))
      .sort((a, b) => b.valor - a.valor);
    return { unidad: 'numero', moneda: d.negocio.moneda, puntos: todos.slice(0, 5), perdidos: true, total: todos.length };
  },

  ficha(): DatosFicha {
    const { d, ahora } = base();
    const c = d.clientes[0]!;
    const suyas = d.citas.filter((x) => x.cliente_id === c.id && x.estado === 'atendida' && x.fin <= ahora);
    const ultima = suyas[suyas.length - 1];
    const primera = suyas[0];
    const cada = suyas.length > 1 && primera && ultima ? Math.round((ultima.inicio.getTime() - primera.inicio.getTime()) / 86400000 / (suyas.length - 1)) : 0;
    return {
      nombre: c.nombre, visitas: suyas.length, gastado: suyas.reduce((s, x) => s + precio(d, x), 0), moneda: d.negocio.moneda,
      cadaCuanto: cada, ultimo: ultima ? `${nombre(serviciosConBajas(d), ultima.servicio_id)} · ${haceTexto(ultima.inicio, ahora)}` : '—', nota: d.notas?.[c.id],
    };
  },

  ventasDia(): DatosRanking {
    const { d, ahora } = base();
    // La semana en curso aún está a medias: se muestra la semana completa anterior (más clara).
    const finAnt = sumarDias(inicioSemana(ahora), -1);
    finAnt.setHours(23, 59, 0, 0);
    const puntos = ventas(d, 'semana', finAnt).por_dia.map((p) => ({ etiqueta: p.etiqueta[0]!.toUpperCase() + p.etiqueta.slice(1), valor: p.valor }));
    return { unidad: 'dinero', moneda: d.negocio.moneda, puntos };
  },

  /**
   * T-038 · Ventas de los últimos días abiertos que terminan en `fecha` (YYYY-MM-DD), con ese día en foco.
   * Para "las ventas de ayer": la columna de ayer se marca y la cifra es la de ese día (no la de la semana).
   */
  ventasRecientes(fecha: string, dicho: string, dias = 6): DatosVentasFoco {
    const { d } = base();
    const [y, m, dd] = fecha.split('-').map(Number);
    let dia = new Date(y!, (m ?? 1) - 1, dd ?? 1);
    const puntos: Punto[] = [];
    for (let k = 0; puntos.length < dias && k < 21; k++, dia = sumarDias(dia, -1)) {
      if (k > 0 && !d.dias.includes(dia.getDay())) continue;
      const fin = new Date(dia); fin.setHours(23, 59, 0, 0);
      puntos.unshift({ etiqueta: DIAS[dia.getDay()]!, valor: ventas(d, 'hoy', fin).total });
    }
    return { unidad: 'dinero', moneda: d.negocio.moneda, puntos, foco: puntos.length - 1, dicho };
  },

  ventasPersona(): DatosRanking {
    const { d, ahora } = base();
    const v = ventas(d, 'mes', ahora);
    return { unidad: 'dinero', moneda: d.negocio.moneda, puntos: v.por_persona };
  },

  ventasServicio(): DatosRanking {
    const { d, ahora } = base();
    const v = ventas(d, 'mes', ahora);
    return { unidad: 'dinero', moneda: d.negocio.moneda, puntos: v.por_servicio };
  },

  registrar(): DatosRegistrar {
    const { d, ahora } = base();
    const v = ventas(d, 'hoy', ahora);
    return { antes: v.total, monto: d.servicios[0]!.precio_centavos, moneda: d.negocio.moneda, cliente: d.clientes[1]!.nombre.split(' ')[0]!, persona: d.personas[0]!.nombre };
  },

  ocupacion(): DatosOcupacion {
    const { d, ahora } = base();
    const abierto = (d.cierra - d.abre) * 60;
    return {
      personas: d.personas.map((p, i) => {
        const ocup = citasDelDia(d, ahora).filter((c) => c.persona_id === p.id).reduce((s, c) => s + (c.fin.getTime() - c.inicio.getTime()) / 60000, 0);
        return { nombre: p.nombre, color: i, pct: Math.min(100, Math.round((ocup / abierto) * 100)) };
      }),
    };
  },

  horarios(): DatosHorarios {
    const { d } = base();
    return {
      abre: d.abre * 60, cierra: d.cierra * 60,
      personas: d.personas.map((p, i) => {
        const t = d.turnos?.[p.nombre] ?? [d.abre, d.cierra];
        return { nombre: p.nombre, color: i, entra: t[0] * 60, sale: t[1] * 60 };
      }),
    };
  },
};

export function buscarLibre(citas: Bloque[], persona: number, desde: number, dur: number, cierra: number): { persona: number; ini: number } | null {
  for (let ini = Math.ceil(desde / 10) * 10; ini + dur <= cierra; ini += 10) {
    const choca = citas.some((b) => b.persona === persona && b.ini < ini + dur && b.fin > ini);
    if (!choca) return { persona, ini };
  }
  return null;
}

function conteoVisitas(d: Datos, desde: Date, hasta: Date): Map<string, { n: number; ultima: Date | null }> {
  const m = new Map<string, { n: number; ultima: Date | null }>();
  for (const c of d.citas) {
    if (c.estado !== 'atendida' || c.inicio < desde || c.fin > hasta) continue;
    const x = m.get(c.cliente_id) ?? { n: 0, ultima: null };
    x.n++;
    if (!x.ultima || c.inicio > x.ultima) x.ultima = c.inicio;
    m.set(c.cliente_id, x);
  }
  return m;
}

function haceTexto(x: Date, ahora: Date): string {
  const dias = Math.floor((inicioDelDia(ahora).getTime() - inicioDelDia(x).getTime()) / 86400000);
  return dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : `Hace ${dias} días`;
}

/** Usa los datos recibidos si traen las claves esperadas; si no, los de ejemplo. */
export function usar<T extends object>(datos: unknown, claves: (keyof T)[], respaldo: () => T): T {
  if (datos && typeof datos === 'object' && claves.every((k) => k in (datos as object))) return datos as T;
  return respaldo();
}
