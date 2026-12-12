/**
 * Datos de cada escena. Si la escena no recibe datos, los arma desde el negocio de ejemplo (datos/ejemplo.ts).
 * Todas las horas van en minutos desde medianoche; el dinero en centavos.
 * Si es de noche o el día no abre, la demo usa la siguiente tarde que abre (así siempre hay algo que ver).
 */
import type { Vocabulario } from '@deskathon/shared';
import { crearDatos, inicioDelDia, sumarDias, SLUG_POR_DEFECTO, type CitaEj, type Datos } from '../datos/ejemplo';
import { inicioSemana, ventas } from '../datos/consultas';

export type EstadoLugar = 'ocupado' | 'reservado' | 'libre';
export interface Persona { nombre: string; color: number }
export interface Bloque { persona: number; ini: number; fin: number; cliente?: string; servicio?: string }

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
export interface DatosDia { abre: number; cierra: number; personas: Persona[]; citas: Bloque[] }
export interface DatosAgendar extends DatosDia { nueva: Bloque & { cuando: string } }
export interface DatosReagendar extends DatosDia { mover: Bloque; a: { persona: number; ini: number } }
export interface Fila { titulo: string; detalle: string; extra?: string; marca?: 'mal' | 'bien' }
export interface DatosCancelaciones { total: number; perdido: number; moneda: string; filas: Fila[]; propuesta?: { cliente: string; libre: string } }
export interface DatosLista { total: number; filas: Fila[] }
export interface DatosNuevos { total: number; nombres: string[] }
export interface Punto { etiqueta: string; valor: number }
export interface DatosRanking { unidad: 'dinero' | 'numero'; moneda: string; puntos: Punto[] }
export interface DatosFicha { nombre: string; visitas: number; gastado: number; moneda: string; cadaCuanto: number; ultimo: string; nota?: string }
export interface DatosRegistrar { antes: number; monto: number; moneda: string; cliente: string; persona: string }
export interface DatosOcupacion { personas: { nombre: string; color: number; pct: number }[] }
export interface DatosHorarios { abre: number; cierra: number; personas: { nombre: string; color: number; entra: number; sale: number }[] }

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const LARGO: Record<string, string> = { lun: 'lunes', mar: 'martes', 'mié': 'miércoles', jue: 'jueves', vie: 'viernes', 'sáb': 'sábado', dom: 'domingo' };
/** "Sáb" → "sábado". */
export const diaLargo = (corto: string) => LARGO[corto.toLowerCase()] ?? corto;

let cache: { d: Datos; ahora: Date; clave: string } | null = null;

/** Negocio de ejemplo + el "ahora" de la demo (dentro del horario). */
export function base(): { d: Datos; ahora: Date } {
  const real = new Date();
  const clave = `${real.toDateString()}-${real.getHours()}`;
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
  cache = { d, ahora, clave };
  return cache;
}

export function vocabularioEjemplo(): Vocabulario {
  return base().d.negocio.vocabulario;
}

const minDe = (x: Date) => x.getHours() * 60 + x.getMinutes();
const vivas = (c: CitaEj) => c.estado !== 'cancelada';
const mismoDia = (a: Date, b: Date) => inicioDelDia(a).getTime() === inicioDelDia(b).getTime();
const nombre = <T extends { id: string; nombre: string }>(l: T[], id: string) => l.find((x) => x.id === id)?.nombre ?? '—';
const precio = (d: Datos, c: CitaEj) => d.servicios.find((s) => s.id === c.servicio_id)?.precio_centavos ?? 0;

export function horaTexto(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}`;
}

function personas(d: Datos): Persona[] {
  return d.personas.map((p, i) => ({ nombre: p.nombre, color: i }));
}

function bloque(d: Datos, c: CitaEj): Bloque {
  return {
    persona: d.personas.findIndex((p) => p.id === c.persona_id),
    ini: minDe(c.inicio), fin: minDe(c.fin),
    cliente: nombre(d.clientes, c.cliente_id).split(' ')[0],
    servicio: nombre(d.servicios, c.servicio_id),
  };
}

function citasDelDia(d: Datos, dia: Date): CitaEj[] {
  return d.citas.filter((c) => vivas(c) && mismoDia(c.inicio, dia));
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
      const estado: EstadoLugar = ahoraMismo ? 'ocupado' : prox && prox.inicio.getTime() - ahora.getTime() <= 45 * 60000 ? 'reservado' : 'libre';
      const detalle = ahoraMismo ? `Hasta las ${horaTexto(minDe(ahoraMismo.fin))}` : prox ? `Cita a las ${horaTexto(minDe(prox.inicio))}` : 'Sin citas';
      return { ...l, estado, detalle };
    });
    // La demo necesita los tres colores; si el azar no los dio, se acomodan.
    const variedad = new Set(lugares.map((l) => l.estado)).size;
    if (variedad < 3 && lugares.length >= 3) {
      const fijos: EstadoLugar[] = ['ocupado', 'reservado', 'libre'];
      lugares.forEach((l, i) => {
        const e = fijos[i % 3]!;
        if (l.estado !== e) { l.estado = e; l.detalle = e === 'ocupado' ? 'Hasta las 4:40' : e === 'reservado' ? 'Cita a las 4:30' : 'Sin citas'; }
      });
    }
    const res = lugares.find((l) => l.estado === 'reservado');
    return { lugares, cambio: res ? { id: res.id, a: 'libre', detalle: 'Se liberó' } : undefined };
  },

  siguiente(): DatosSiguiente {
    const { d, ahora } = base();
    const c = d.citas.find((x) => vivas(x) && x.inicio > ahora) ?? d.citas[d.citas.length - 1]!;
    return {
      cliente: nombre(d.clientes, c.cliente_id), servicio: nombre(d.servicios, c.servicio_id), persona: nombre(d.personas, c.persona_id),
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

  dia(): DatosDia {
    const { d, ahora } = base();
    return { abre: d.abre * 60, cierra: d.cierra * 60, personas: personas(d), citas: citasDelDia(d, ahora).map((c) => bloque(d, c)) };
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
      total: cs.length, perdido: cs.reduce((s, c) => s + precio(d, c), 0), moneda: d.negocio.moneda,
      filas: cs.slice(0, 6).map((c) => ({
        titulo: nombre(d.clientes, c.cliente_id),
        detalle: `${DIAS[c.inicio.getDay()]} ${horaTexto(minDe(c.inicio))} · ${nombre(d.personas, c.persona_id)}`,
        extra: c.estado === 'cancelada' ? 'Canceló' : 'No vino', marca: 'mal' as const,
      })),
      propuesta: o ? { cliente: nombre(d.clientes, o.cliente_id), libre: `${horaTexto(minDe(o.inicio))} con ${nombre(d.personas, o.persona_id)}` } : undefined,
    };
  },

  espera(): DatosLista {
    const { d, ahora } = base();
    return {
      total: d.espera.length,
      filas: d.espera.map((e) => {
        const dias = Math.max(0, Math.round((ahora.getTime() - e.desde.getTime()) / 86400000));
        return { titulo: nombre(d.clientes, e.cliente_id), detalle: `${nombre(d.servicios, e.servicio_id)}${e.preferencia ? ` · ${e.preferencia}` : ''}`, extra: dias === 0 ? 'Hoy' : `Hace ${dias} d` };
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

  ficha(): DatosFicha {
    const { d, ahora } = base();
    const c = d.clientes[0]!;
    const suyas = d.citas.filter((x) => x.cliente_id === c.id && x.estado === 'hecha' && x.fin <= ahora);
    const ultima = suyas[suyas.length - 1];
    const primera = suyas[0];
    const cada = suyas.length > 1 && primera && ultima ? Math.round((ultima.inicio.getTime() - primera.inicio.getTime()) / 86400000 / (suyas.length - 1)) : 0;
    return {
      nombre: c.nombre, visitas: suyas.length, gastado: suyas.reduce((s, x) => s + precio(d, x), 0), moneda: d.negocio.moneda,
      cadaCuanto: cada, ultimo: ultima ? `${nombre(d.servicios, ultima.servicio_id)} · ${haceTexto(ultima.inicio, ahora)}` : '—', nota: d.notas?.[c.id],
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

function buscarLibre(citas: Bloque[], persona: number, desde: number, dur: number, cierra: number): { persona: number; ini: number } | null {
  for (let ini = Math.ceil(desde / 10) * 10; ini + dur <= cierra; ini += 10) {
    const choca = citas.some((b) => b.persona === persona && b.ini < ini + dur && b.fin > ini);
    if (!choca) return { persona, ini };
  }
  return null;
}

function conteoVisitas(d: Datos, desde: Date, hasta: Date): Map<string, { n: number; ultima: Date | null }> {
  const m = new Map<string, { n: number; ultima: Date | null }>();
  for (const c of d.citas) {
    if (c.estado !== 'hecha' || c.inicio < desde || c.fin > hasta) continue;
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
