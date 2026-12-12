/**
 * Consultas del panel sobre los datos. Son funciones puras: hoy corren con los datos de ejemplo
 * en el navegador; cuando existan las tablas, el cajón `panel/` de la API hace lo mismo en SQL.
 * Ventas = citas "atendida" (lo cobrado). Cancelaciones y "no vino" no suman.
 * T-044: periodos ayer / semana pasada / mes pasado / un día concreto, y consultas para que el asistente
 * conteste todo (servicios, equipo, horario, un cliente, ticket promedio, mejor día, próximas citas, resumen).
 */
import { esDePaso, inicioDelDia, NOMBRE_DE_PASO, personasConBajas, serviciosConBajas, sumarDias, type CitaEj, type Datos } from './ejemplo';
import type { Periodo, VistaAgenda, VistaClientes, VistaListaEspera, VistaVentas } from './esquemas';

const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIA = 86400000;

function nombreDe<T extends { id: string; nombre: string }>(lista: T[], id: string): string {
  return lista.find((x) => x.id === id)?.nombre ?? '—';
}
export function nombreCliente(d: Datos, id: string): string {
  return esDePaso(id) ? NOMBRE_DE_PASO : nombreDe(d.clientes, id);
}

export function precio(d: Datos, c: CitaEj): number {
  // T-054: lo cobrado de verdad (si se congeló al cambiar el precio o se registró a mano) manda sobre el precio de hoy.
  return c.cobrado_centavos ?? serviciosConBajas(d).find((s) => s.id === c.servicio_id)?.precio_centavos ?? 0;
}
const suma = (d: Datos, cs: CitaEj[]) => cs.reduce((s, c) => s + precio(d, c), 0);
const sinAcentos = (s: string) => s.toLocaleLowerCase('es-MX').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Inicio de la semana (lunes). */
export function inicioSemana(fecha: Date): Date {
  const d = inicioDelDia(fecha);
  const dow = (d.getDay() + 6) % 7;
  return sumarDias(d, -dow);
}

export interface Rango { desde: Date; hasta: Date; desdeAnt: Date; hastaAnt: Date }

export function rangoPeriodo(periodo: Periodo, ahora: Date): Rango {
  const hoy = inicioDelDia(ahora);
  switch (periodo) {
    case 'hoy':
      return { desde: hoy, hasta: ahora, desdeAnt: sumarDias(hoy, -7), hastaAnt: sumarDias(ahora, -7) };
    case 'ayer': {
      const desde = sumarDias(hoy, -1);
      return { desde, hasta: hoy, desdeAnt: sumarDias(desde, -7), hastaAnt: sumarDias(hoy, -7) };
    }
    case 'semana': {
      const desde = inicioSemana(ahora);
      return { desde, hasta: ahora, desdeAnt: sumarDias(desde, -7), hastaAnt: sumarDias(ahora, -7) };
    }
    case 'semana_pasada': {
      const hasta = inicioSemana(ahora);
      const desde = sumarDias(hasta, -7);
      return { desde, hasta, desdeAnt: sumarDias(desde, -7), hastaAnt: desde };
    }
    case 'mes_pasado': {
      const desde = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
      const hasta = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
      return { desde, hasta, desdeAnt: new Date(ahora.getFullYear(), ahora.getMonth() - 2, 1), hastaAnt: desde };
    }
    case 'mes':
    default: {
      const desde = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
      const desdeAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
      const hastaAnt = new Date(desdeAnt);
      hastaAnt.setDate(Math.min(ahora.getDate(), new Date(ahora.getFullYear(), ahora.getMonth(), 0).getDate()));
      hastaAnt.setHours(ahora.getHours(), ahora.getMinutes());
      return { desde, hasta: ahora, desdeAnt, hastaAnt };
    }
  }
}

function cobradas(d: Datos, desde: Date, hasta: Date, personaId?: string): CitaEj[] {
  return d.citas.filter((c) => c.estado === 'atendida' && c.inicio >= desde && c.fin <= hasta && (!personaId || c.persona_id === personaId));
}

/** Turno de una persona (horas). */
export function turnoDe(d: Datos, nombre: string): [number, number] {
  return d.turnos?.[nombre] ?? [d.abre, d.cierra];
}

export function agenda(d: Datos, dia: Date): VistaAgenda {
  const ini = inicioDelDia(dia);
  const fin = sumarDias(ini, 1);
  const abierto = d.dias.includes(ini.getDay());
  return {
    dia: ini.toISOString(),
    personas: d.personas.map((p) => {
      const [entra, sale] = turnoDe(d, p.nombre);
      const abre = new Date(ini);
      abre.setHours(entra);
      const cierra = new Date(ini);
      cierra.setHours(sale);
      const citas = d.citas.filter((c) => c.persona_id === p.id && c.inicio >= ini && c.inicio < fin);
      const ocupadas = citas.filter((c) => c.estado !== 'cancelada');
      const huecos: { inicio: string; fin: string }[] = [];
      if (abierto) {
        let cursor = abre;
        for (const c of ocupadas) {
          if (c.inicio.getTime() - cursor.getTime() >= 20 * 60000) huecos.push({ inicio: cursor.toISOString(), fin: c.inicio.toISOString() });
          if (c.fin > cursor) cursor = c.fin;
        }
        if (cierra.getTime() - cursor.getTime() >= 20 * 60000) huecos.push({ inicio: cursor.toISOString(), fin: cierra.toISOString() });
      }
      return {
        id: p.id,
        nombre: p.nombre,
        abre: abre.toISOString(),
        cierra: cierra.toISOString(),
        citas: citas.map((c) => ({
          id: c.id,
          inicio: c.inicio.toISOString(),
          fin: c.fin.toISOString(),
          cliente: nombreCliente(d, c.cliente_id),
          servicio: nombreDe(serviciosConBajas(d), c.servicio_id),
          estado: c.estado,
        })),
        huecos,
      };
    }),
  };
}

/** Visitas atendidas por cliente (sin los de paso). */
function visitasPorCliente(d: Datos, ahora: Date) {
  const m = new Map<string, CitaEj[]>();
  for (const c of d.citas) {
    if (c.estado !== 'atendida' || c.fin > ahora || esDePaso(c.cliente_id)) continue;
    const l = m.get(c.cliente_id) ?? [];
    l.push(c);
    m.set(c.cliente_id, l);
  }
  return m;
}

export function clientes(d: Datos, ahora: Date): VistaClientes {
  const mes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const mesAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const hechas = d.citas.filter((c) => c.estado === 'atendida' && c.fin <= ahora && !esDePaso(c.cliente_id));
  const activos = new Set(hechas.filter((c) => c.inicio >= mes).map((c) => c.cliente_id));
  const activosAnt = new Set(hechas.filter((c) => c.inicio >= mesAnt && c.inicio < mes).map((c) => c.cliente_id));
  const filas = [...visitasPorCliente(d, ahora).entries()].map(([id, cs]) => ({ id, nombre: nombreDe(d.clientes, id), visitas: cs.length, ultima: cs[cs.length - 1]!.inicio }));
  const conFuturas = new Set(d.citas.filter((c) => c.estado === 'confirmada').map((c) => c.cliente_id));
  const dias = (f: Date) => Math.floor((ahora.getTime() - f.getTime()) / DIA);
  return {
    activos_mes: activos.size,
    activos_mes_anterior: activosAnt.size,
    frecuentes: filas
      .sort((a, b) => b.visitas - a.visitas || b.ultima.getTime() - a.ultima.getTime())
      .slice(0, 6)
      .map((f) => ({ id: f.id, nombre: f.nombre, visitas: f.visitas, ultima: f.ultima.toISOString() })),
    no_han_vuelto: filas
      .filter((f) => dias(f.ultima) > 30 && !conFuturas.has(f.id))
      .sort((a, b) => a.ultima.getTime() - b.ultima.getTime())
      .slice(0, 6)
      .map((f) => ({ id: f.id, nombre: f.nombre, ultima: f.ultima.toISOString(), dias: dias(f.ultima) })),
  };
}

export function listaEspera(d: Datos): VistaListaEspera {
  return {
    ofertas_pendientes: d.ofertas
      .filter((o) => o.estado === 'pendiente')
      .map((o) => ({
        id: o.id,
        cliente: nombreCliente(d, o.cliente_id),
        persona: nombreDe(personasConBajas(d), o.persona_id),
        servicio: nombreDe(serviciosConBajas(d), o.servicio_id),
        inicio: o.inicio.toISOString(),
        estado: o.estado,
      })),
    personas: d.espera.map((e) => ({
      id: e.id,
      nombre: nombreCliente(d, e.cliente_id),
      servicio: nombreDe(serviciosConBajas(d), e.servicio_id),
      desde: e.desde.toISOString(),
      preferencia: e.preferencia,
    })),
  };
}

/** Etiqueta corta de un día para gráficas ("vie"). */
export const diaCorto = (f: Date) => DIAS_CORTOS[f.getDay()]!;

/**
 * Los últimos `n` días que abrió el negocio terminando en `fecha` (incluida), con lo vendido cada uno.
 * El día `fecha` va con `resaltar: true` (para "¿cuánto vendí ayer?": la semana tenue y ayer encendido).
 */
export function ventasRecientes(d: Datos, fecha: Date, ahora: Date, n = 6, personaId?: string): { etiqueta: string; valor: number; resaltar?: boolean }[] {
  const out: { etiqueta: string; valor: number; resaltar?: boolean }[] = [];
  let dia = inicioDelDia(fecha);
  for (let k = 0; out.length < n && k < 21; k++, dia = sumarDias(dia, -1)) {
    if (k > 0 && !d.dias.includes(dia.getDay())) continue;
    const hasta = sumarDias(dia, 1) < ahora ? sumarDias(dia, 1) : ahora;
    out.unshift({ etiqueta: diaCorto(dia), valor: suma(d, cobradas(d, dia, hasta, personaId)), ...(k === 0 ? { resaltar: true } : {}) });
  }
  return out;
}

const agrupar = <T extends { id: string; nombre: string }>(d: Datos, citas: CitaEj[], lista: T[], clave: (c: CitaEj) => string) =>
  lista
    .map((x) => ({ etiqueta: x.nombre, valor: suma(d, citas.filter((c) => clave(c) === x.id)) }))
    .sort((a, b) => b.valor - a.valor);

/** Ventas de UN día (ayer, el viernes…): cifra del día, contra el mismo día de la semana anterior, y la semana con ese día resaltado. */
export function ventasDeUnDia(d: Datos, fecha: Date, ahora: Date, personaId?: string): VistaVentas {
  const desde = inicioDelDia(fecha);
  const fin = sumarDias(desde, 1);
  const hasta = fin < ahora ? fin : ahora;
  const citas = cobradas(d, desde, hasta, personaId);
  const anteriores = cobradas(d, sumarDias(desde, -7), sumarDias(hasta, -7), personaId);
  const esAyer = desde.getTime() === sumarDias(inicioDelDia(ahora), -1).getTime();
  return {
    periodo: esAyer ? 'ayer' : 'dia',
    fecha: desde.toISOString(),
    moneda: d.negocio.moneda,
    total: suma(d, citas),
    total_anterior: suma(d, anteriores),
    citas: citas.length,
    por_dia: ventasRecientes(d, desde, ahora, 6, personaId),
    por_persona: agrupar(d, citas, d.personas, (c) => c.persona_id),
    por_servicio: agrupar(d, citas, d.servicios, (c) => c.servicio_id),
  };
}

export function ventas(d: Datos, periodo: Periodo, ahora: Date, personaId?: string): VistaVentas {
  if (periodo === 'ayer') return ventasDeUnDia(d, sumarDias(inicioDelDia(ahora), -1), ahora, personaId);
  const r = rangoPeriodo(periodo, ahora);
  const citas = cobradas(d, r.desde, r.hasta, personaId);
  const anteriores = cobradas(d, r.desdeAnt, r.hastaAnt, personaId);

  const porDia: { etiqueta: string; valor: number }[] = [];
  if (periodo === 'hoy') {
    for (let h = d.abre; h < d.cierra; h++) {
      const v = suma(d, citas.filter((c) => c.inicio.getHours() === h));
      porDia.push({ etiqueta: `${h}`, valor: v });
    }
  } else {
    const dias = Math.round((inicioDelDia(r.hasta).getTime() - r.desde.getTime()) / DIA) + (r.hasta.getHours() || r.hasta.getMinutes() ? 1 : 0);
    const semanal = periodo === 'semana' || periodo === 'semana_pasada';
    const total = semanal ? 7 : Math.max(dias, 1);
    for (let i = 0; i < total; i++) {
      const dia = sumarDias(r.desde, i);
      if (dia >= r.hasta && !semanal) break;
      if (!d.dias.includes(dia.getDay())) continue;
      const v = suma(d, citas.filter((c) => inicioDelDia(c.inicio).getTime() === dia.getTime()));
      porDia.push({ etiqueta: semanal ? diaCorto(dia) : String(dia.getDate()), valor: v });
    }
  }
  return {
    periodo,
    moneda: d.negocio.moneda,
    total: suma(d, citas),
    total_anterior: suma(d, anteriores),
    citas: citas.length,
    por_dia: porDia,
    por_persona: agrupar(d, citas, d.personas, (c) => c.persona_id),
    por_servicio: agrupar(d, citas, d.servicios, (c) => c.servicio_id),
  };
}

export interface Cancelaciones { total: number; canceladas: number; no_vinieron: number; anterior: number; perdido: number; filas: { cliente: string; cuando: Date; persona: string; servicio: string; estado: 'cancelada' | 'no_vino' }[] }

function cancelacionesEntre(d: Datos, desde: Date, hasta: Date, desdeAnt: Date, hastaAnt: Date): Cancelaciones {
  const en = (a: Date, b: Date) => d.citas.filter((c) => (c.estado === 'cancelada' || c.estado === 'no_vino') && c.inicio >= a && c.inicio < b);
  const actuales = en(desde, hasta);
  return {
    total: actuales.length,
    canceladas: actuales.filter((c) => c.estado === 'cancelada').length,
    no_vinieron: actuales.filter((c) => c.estado === 'no_vino').length,
    anterior: en(desdeAnt, hastaAnt).length,
    perdido: suma(d, actuales),
    filas: [...actuales].reverse().map((c) => ({ cliente: nombreCliente(d, c.cliente_id), cuando: c.inicio, persona: nombreDe(personasConBajas(d), c.persona_id), servicio: nombreDe(serviciosConBajas(d), c.servicio_id), estado: c.estado as 'cancelada' | 'no_vino' })),
  };
}

export function cancelaciones(d: Datos, periodo: Periodo, ahora: Date): Cancelaciones {
  const r = rangoPeriodo(periodo, ahora);
  // En los periodos que siguen abiertos (hoy, semana, mes) cuenta también lo que ya se canceló para más tarde hoy.
  const abierto = periodo === 'hoy' || periodo === 'semana' || periodo === 'mes';
  const hasta = abierto ? sumarDias(inicioDelDia(ahora), 1) : r.hasta;
  return cancelacionesEntre(d, r.desde, hasta, r.desdeAnt, r.hastaAnt);
}

export function cancelacionesDeUnDia(d: Datos, fecha: Date): Cancelaciones {
  const desde = inicioDelDia(fecha);
  return cancelacionesEntre(d, desde, sumarDias(desde, 1), sumarDias(desde, -7), sumarDias(desde, -6));
}

// ── T-044 · Consultas para que el asistente conteste todo ─────────────────────────────────────────────────

/** Minutos que trabaja una persona en un día abierto. */
const minutosTurno = (d: Datos, nombre: string) => { const [a, b] = turnoDe(d, nombre); return (b - a) * 60; };

/** Qué tan llena estuvo la agenda de cada persona (minutos con cita / minutos de su turno) entre dos fechas. */
export function ocupacion(d: Datos, desde: Date, hasta: Date): { nombre: string; pct: number; citas: number }[] {
  let diasAbiertos = 0;
  for (let dia = inicioDelDia(desde); dia < hasta; dia = sumarDias(dia, 1)) if (d.dias.includes(dia.getDay())) diasAbiertos++;
  return d.personas
    .map((p) => {
      const cs = d.citas.filter((c) => c.persona_id === p.id && c.estado !== 'cancelada' && c.inicio >= desde && c.inicio < hasta);
      const min = cs.reduce((s, c) => s + (c.fin.getTime() - c.inicio.getTime()) / 60000, 0);
      const total = diasAbiertos * minutosTurno(d, p.nombre);
      return { nombre: p.nombre, pct: total ? Math.min(100, Math.round((min / total) * 100)) : 0, citas: cs.length };
    })
    .sort((a, b) => b.pct - a.pct);
}

export interface ServicioInfo { id: string; nombre: string; precio: number; duracion_min: number; quienes: string[]; vendidos_mes: number; dinero_mes: number }
export function servicios(d: Datos, ahora: Date): ServicioInfo[] {
  const r = rangoPeriodo('mes', ahora);
  const mes = cobradas(d, r.desde, r.hasta);
  return d.servicios.map((s) => {
    const cs = mes.filter((c) => c.servicio_id === s.id);
    return {
      id: s.id, nombre: s.nombre, precio: s.precio_centavos, duracion_min: s.duracion_min,
      quienes: d.personas.filter((p) => p.servicios.includes(s.id)).map((p) => p.nombre),
      vendidos_mes: cs.length, dinero_mes: suma(d, cs),
    };
  });
}

/** El servicio que coincide con lo que se dijo (con o sin artículo, singular o plural). */
export function servicioPorNombre(d: Datos, dicho?: string) {
  if (!dicho?.trim()) return undefined;
  const t = sinAcentos(dicho).replace(/\b(?:un|una|el|la|los|las|de)\b/g, ' ').replace(/s\b/g, '').replace(/\s+/g, ' ').trim();
  const norm = (s: string) => sinAcentos(s).replace(/s\b/g, '');
  return d.servicios.find((s) => norm(s.nombre) === t) ?? d.servicios.find((s) => t && norm(s.nombre).startsWith(t)) ?? d.servicios.find((s) => t && t.includes(norm(s.nombre)));
}

export interface PersonaInfo { id: string; nombre: string; entra: number; sale: number; servicios: string[]; ventas_mes: number; citas_mes: number; ocupacion_semana: number; proxima?: { inicio: Date; cliente: string; servicio: string } }
export function equipo(d: Datos, ahora: Date): PersonaInfo[] {
  const r = rangoPeriodo('mes', ahora);
  const ocup = ocupacion(d, inicioSemana(ahora), sumarDias(inicioDelDia(ahora), 1));
  return d.personas
    .map((p) => {
      const [entra, sale] = turnoDe(d, p.nombre);
      const cs = cobradas(d, r.desde, r.hasta, p.id);
      const prox = d.citas.find((c) => c.persona_id === p.id && c.estado === 'confirmada' && c.inicio > ahora);
      return {
        id: p.id, nombre: p.nombre, entra, sale,
        servicios: d.servicios.filter((s) => p.servicios.includes(s.id)).map((s) => s.nombre),
        ventas_mes: suma(d, cs), citas_mes: cs.length,
        ocupacion_semana: ocup.find((o) => o.nombre === p.nombre)?.pct ?? 0,
        ...(prox ? { proxima: { inicio: prox.inicio, cliente: nombreCliente(d, prox.cliente_id), servicio: nombreDe(serviciosConBajas(d), prox.servicio_id) } } : {}),
      };
    })
    .sort((a, b) => b.ventas_mes - a.ventas_mes);
}

/** T-054 · Horas de un día de la semana (0 = domingo): null si ese día no abre. */
export function horarioDelDia(d: Datos, dow: number): [number, number] | null {
  if (!d.dias.includes(dow)) return null;
  return d.horarioDias?.[dow] ?? [d.abre, d.cierra];
}

export interface Horario {
  dias: number[]; abre: number; cierra: number; turnos: { nombre: string; entra: number; sale: number }[]; abierto_ahora: boolean;
  /** T-054 · Los días con horario distinto al de siempre (lunes = 1). */
  distintos: { dia: number; abre: number; cierra: number }[];
}
export function horario(d: Datos, ahora: Date): Horario {
  const h = ahora.getHours() + ahora.getMinutes() / 60;
  const hoy = horarioDelDia(d, ahora.getDay());
  return {
    dias: d.dias, abre: d.abre, cierra: d.cierra,
    turnos: d.personas.map((p) => { const [entra, sale] = turnoDe(d, p.nombre); return { nombre: p.nombre, entra, sale }; }),
    abierto_ahora: !!hoy && h >= hoy[0] && h < hoy[1],
    distintos: d.dias.flatMap((dia) => { const x = d.horarioDias?.[dia]; return x && (x[0] !== d.abre || x[1] !== d.cierra) ? [{ dia, abre: x[0], cierra: x[1] }] : []; }),
  };
}

export interface ClienteInfo {
  id: string; nombre: string; visitas: number; gastado: number; primera?: Date; ultima?: Date; cada_cuanto?: number;
  servicio_favorito?: string; persona_favorita?: string; proxima?: { inicio: Date; servicio: string; persona: string };
  cancelo: number; no_vino: number; nota?: string; en_espera: boolean;
}

/** Busca un cliente por cómo lo dijo el dueño ("Arturo", "José Luis", "Salinas"). Devuelve los que coinciden, el mejor primero. */
export function buscarClientes(d: Datos, dicho?: string): { id: string; nombre: string }[] {
  const t = sinAcentos(dicho ?? '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const pal = t.split(' ').filter((w) => w.length >= 3 && !['don', 'dona', 'senor', 'joven', 'cliente', 'del', 'los', 'las'].includes(w));
  if (!pal.length) return [];
  const puntos = d.clientes.map((c) => {
    const n = sinAcentos(c.nombre);
    const ws = n.split(' ');
    const p = n === t ? 100 : n.startsWith(t) ? 50 : pal.filter((w) => ws.includes(w)).length * 10 + pal.filter((w) => w.length >= 4 && ws.some((x) => x !== w && x.startsWith(w))).length;
    return { c, p };
  });
  return puntos.filter((x) => x.p > 0).sort((a, b) => b.p - a.p).map((x) => ({ id: x.c.id, nombre: x.c.nombre }));
}

export function clienteInfo(d: Datos, id: string, ahora: Date): ClienteInfo | undefined {
  const c = d.clientes.find((x) => x.id === id);
  if (!c) return undefined;
  const suyas = d.citas.filter((x) => x.cliente_id === id);
  const hechas = suyas.filter((x) => x.estado === 'atendida' && x.fin <= ahora);
  const masVeces = (ids: string[]) => {
    const m = new Map<string, number>();
    for (const x of ids) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const primera = hechas[0]?.inicio;
  const ultima = hechas[hechas.length - 1]?.inicio;
  const prox = suyas.find((x) => x.estado === 'confirmada' && x.inicio > ahora);
  const sf = masVeces(hechas.map((x) => x.servicio_id));
  const pf = masVeces(hechas.map((x) => x.persona_id));
  return {
    id, nombre: c.nombre, visitas: hechas.length, gastado: suma(d, hechas), primera, ultima,
    cada_cuanto: hechas.length > 1 && primera && ultima ? Math.round((ultima.getTime() - primera.getTime()) / DIA / (hechas.length - 1)) : undefined,
    servicio_favorito: sf ? nombreDe(serviciosConBajas(d), sf) : undefined,
    persona_favorita: pf ? nombreDe(personasConBajas(d), pf) : undefined,
    proxima: prox ? { inicio: prox.inicio, servicio: nombreDe(serviciosConBajas(d), prox.servicio_id), persona: nombreDe(personasConBajas(d), prox.persona_id) } : undefined,
    cancelo: suyas.filter((x) => x.estado === 'cancelada').length,
    no_vino: suyas.filter((x) => x.estado === 'no_vino').length,
    nota: d.notas?.[id] || undefined,
    en_espera: d.espera.some((e) => e.cliente_id === id),
  };
}

/** Ticket promedio: lo cobrado entre el número de servicios cobrados. */
export function ticketPromedio(d: Datos, periodo: Periodo, ahora: Date): { promedio: number; anterior: number; citas: number; total: number } {
  const v = ventas(d, periodo, ahora);
  const r = rangoPeriodo(periodo === 'ayer' ? 'ayer' : periodo, ahora);
  const ant = cobradas(d, r.desdeAnt, r.hastaAnt);
  // En pesos cerrados ("$161"), como lo diría el dueño.
  const pesos = (c: number) => Math.round(c / 100) * 100;
  return { promedio: v.citas ? pesos(v.total / v.citas) : 0, anterior: ant.length ? pesos(suma(d, ant) / ant.length) : 0, citas: v.citas, total: v.total };
}

/** Mejor y peor día. Con periodo: los días de ese periodo. Sin periodo: el promedio por día de la semana (últimas 8 semanas). */
export function mejorDia(d: Datos, periodo: Periodo | undefined, ahora: Date): { puntos: { etiqueta: string; valor: number; fecha?: Date }[]; mejor: { etiqueta: string; valor: number; fecha?: Date }; peor: { etiqueta: string; valor: number; fecha?: Date }; promedio: boolean } {
  let puntos: { etiqueta: string; valor: number; fecha?: Date }[];
  if (periodo && periodo !== 'hoy' && periodo !== 'ayer') {
    const r = rangoPeriodo(periodo, ahora);
    puntos = [];
    for (let dia = r.desde; dia < r.hasta; dia = sumarDias(dia, 1)) {
      if (!d.dias.includes(dia.getDay()) || dia >= inicioDelDia(ahora)) continue;
      puntos.push({ etiqueta: `${diaCorto(dia)} ${dia.getDate()}`, valor: suma(d, cobradas(d, dia, sumarDias(dia, 1))), fecha: dia });
    }
  } else {
    const hasta = inicioSemana(ahora);
    const desde = sumarDias(hasta, -56);
    puntos = [1, 2, 3, 4, 5, 6, 0].filter((x) => d.dias.includes(x)).map((dow) => {
      let total = 0; let n = 0;
      for (let dia = desde; dia < hasta; dia = sumarDias(dia, 1)) if (dia.getDay() === dow) { total += suma(d, cobradas(d, dia, sumarDias(dia, 1))); n++; }
      return { etiqueta: DIAS_CORTOS[dow]!, valor: n ? Math.round(total / n) : 0 };
    });
  }
  if (!puntos.length) puntos = [{ etiqueta: '—', valor: 0 }];
  const orden = [...puntos].sort((a, b) => b.valor - a.valor);
  return { puntos, mejor: orden[0]!, peor: orden[orden.length - 1]!, promedio: !periodo || periodo === 'hoy' || periodo === 'ayer' };
}

/** Servicios ordenados por cuántas veces se vendieron en el periodo (con lo que dejaron). */
export function serviciosMasVendidos(d: Datos, periodo: Periodo, ahora: Date): { nombre: string; veces: number; dinero: number }[] {
  const r = periodo === 'ayer' ? { desde: sumarDias(inicioDelDia(ahora), -1), hasta: inicioDelDia(ahora) } : rangoPeriodo(periodo, ahora);
  const cs = cobradas(d, r.desde, r.hasta);
  return d.servicios
    .map((s) => { const x = cs.filter((c) => c.servicio_id === s.id); return { nombre: s.nombre, veces: x.length, dinero: suma(d, x) }; })
    .sort((a, b) => b.veces - a.veces || b.dinero - a.dinero);
}

/** Las siguientes citas confirmadas (de una persona o de todos), desde ahora. */
export function proximasCitas(d: Datos, ahora: Date, personaId?: string, n = 8) {
  return d.citas
    .filter((c) => c.estado === 'confirmada' && c.inicio > ahora && (!personaId || c.persona_id === personaId))
    .slice(0, n)
    .map((c) => ({ inicio: c.inicio, cliente: nombreCliente(d, c.cliente_id), servicio: nombreDe(serviciosConBajas(d), c.servicio_id), persona: nombreDe(personasConBajas(d), c.persona_id) }));
}

/** Clientes que llegaron por primera vez en el periodo. */
export function clientesNuevos(d: Datos, desde: Date, ahora: Date): string[] {
  const primera = new Map<string, Date>();
  for (const c of d.citas) if (c.estado === 'atendida' && c.fin <= ahora && !esDePaso(c.cliente_id) && !primera.has(c.cliente_id)) primera.set(c.cliente_id, c.inicio);
  return [...primera.entries()].filter(([, f]) => f >= desde).map(([id]) => nombreDe(d.clientes, id));
}

// ── T-050 · Finanzas: gastos, utilidad, margen y punto de equilibrio ─────────────────────────────────────────
/** Periodos de finanzas: los de siempre + los últimos 30 días ("¿cómo va el negocio en el último mes?"). */
export type PeriodoFin = Periodo | 'ultimos_30';

export function rangoFin(periodo: PeriodoFin, ahora: Date): Rango {
  if (periodo !== 'ultimos_30') return rangoPeriodo(periodo, ahora);
  const desde = sumarDias(inicioDelDia(ahora), -29);
  return { desde, hasta: ahora, desdeAnt: sumarDias(desde, -30), hastaAnt: desde };
}

export interface RubroGasto { rubro: string; categoria: 'fijo' | 'operacion'; monto: number; variable: boolean; detalle?: string }

/** Gastos entre dos fechas, juntos por rubro (de mayor a menor). Comisiones y terminal salen de lo cobrado. */
export function gastosEntre(d: Datos, desde: Date, hasta: Date): RubroGasto[] {
  const f = d.finanzas;
  if (!f) return [];
  const porRubro = new Map<string, RubroGasto>();
  const sumar = (g: Omit<RubroGasto, 'monto'>, monto: number) => {
    const x = porRubro.get(g.rubro) ?? { ...g, monto: 0 };
    x.monto += monto;
    porRubro.set(g.rubro, x);
  };
  const cs = cobradas(d, desde, hasta);
  const conComision = new Set(d.personas.filter((p) => f.comision.personas.includes(p.nombre)).map((p) => p.id));
  const comision = Math.round((suma(d, cs.filter((c) => conComision.has(c.persona_id))) * f.comision.pct) / 100) * 100;
  if (comision) sumar({ rubro: f.comision.rubro, categoria: 'fijo', variable: true, detalle: `${Math.round(f.comision.pct * 100)} % de lo que cobran ${f.comision.personas.join(' y ')}` }, comision);
  for (const g of f.gastos) {
    if (g.fecha >= desde && g.fecha <= hasta) sumar({ rubro: g.rubro, categoria: g.categoria, variable: !!g.variable, ...(g.detalle ? { detalle: g.detalle } : {}) }, g.monto_centavos);
  }
  const terminal = Math.round((suma(d, cs) * f.terminal.tarjeta * f.terminal.pct) / 100) * 100;
  if (terminal) sumar({ rubro: f.terminal.rubro, categoria: 'operacion', variable: true, detalle: `${(f.terminal.pct * 100).toLocaleString('es-MX')} % de lo cobrado con tarjeta` }, terminal);
  return [...porRubro.values()].sort((a, b) => b.monto - a.monto);
}

/** Margen en % con un decimal (null si no hubo ventas). */
const margenDe = (v: number, utilidad: number) => (v > 0 ? Math.round((utilidad / v) * 1000) / 10 : null);

export interface Finanzas {
  periodo: PeriodoFin;
  ventas: number;
  gastos: number;
  fijos: number;
  operacion: number;
  utilidad: number;
  /** % (un decimal); null si no hubo ventas. */
  margen: number | null;
  por_rubro: RubroGasto[];
  mas_alto?: RubroGasto;
  anterior: { ventas: number; gastos: number; utilidad: number; margen: number | null };
  tendencia: 'sube' | 'baja' | 'igual';
}

export function finanzas(d: Datos, periodo: PeriodoFin, ahora: Date): Finanzas {
  const r = rangoFin(periodo, ahora);
  const por_rubro = gastosEntre(d, r.desde, r.hasta);
  const v = suma(d, cobradas(d, r.desde, r.hasta));
  const gastos = por_rubro.reduce((s, g) => s + g.monto, 0);
  const fijos = por_rubro.filter((g) => g.categoria === 'fijo').reduce((s, g) => s + g.monto, 0);
  const vAnt = suma(d, cobradas(d, r.desdeAnt, r.hastaAnt));
  const gAnt = gastosEntre(d, r.desdeAnt, r.hastaAnt).reduce((s, g) => s + g.monto, 0);
  const utilidad = v - gastos;
  const uAnt = vAnt - gAnt;
  const umbral = Math.max(Math.abs(uAnt) * 0.03, 50000);
  return {
    periodo, ventas: v, gastos, fijos, operacion: gastos - fijos, utilidad, margen: margenDe(v, utilidad), por_rubro, ...(por_rubro[0] ? { mas_alto: por_rubro[0] } : {}),
    anterior: { ventas: vAnt, gastos: gAnt, utilidad: uAnt, margen: margenDe(vAnt, uAnt) },
    tendencia: utilidad - uAnt > umbral ? 'sube' : uAnt - utilidad > umbral ? 'baja' : 'igual',
  };
}

/**
 * Punto de equilibrio (al mes): cuánto hay que vender para cubrir los gastos. Sale del último mes completo:
 * gastos que no se mueven con las ventas ÷ (1 − lo que se llevan los gastos que sí se mueven por cada peso vendido).
 */
export function puntoEquilibrio(d: Datos, ahora: Date): { mensual: number; servicios: number; llevas_mes: number; falta: number; alcanzado: boolean } {
  const base = finanzas(d, 'mes_pasado', ahora);
  const fijosPuros = base.por_rubro.filter((g) => !g.variable).reduce((s, g) => s + g.monto, 0);
  const variables = base.gastos - fijosPuros;
  const contribucion = base.ventas > 0 ? 1 - variables / base.ventas : 0;
  const mensual = contribucion > 0 ? Math.round(fijosPuros / contribucion / 100) * 100 : 0;
  const tk = ticketPromedio(d, 'mes_pasado', ahora).promedio || 1;
  const llevas_mes = ventas(d, 'mes', ahora).total;
  return { mensual, servicios: Math.ceil(mensual / tk), llevas_mes, falta: Math.max(0, mensual - llevas_mes), alcanzado: llevas_mes >= mensual };
}

/** Lo que se dijo ("luz", "la renta", "cuánto le pago al equipo") → el rubro. */
const SINONIMOS_RUBRO: [RegExp, RegExp][] = [
  [/\b(?:luz|cfe|electricidad|energia)\b/, /^luz/],
  [/\brenta\b|\balquiler\b/, /^renta/],
  [/\bagua\b/, /^agua/],
  [/\bgas\b|\bboiler\b/, /^gas/],
  [/\binternet\b|\btelefono\b|\bwifi\b/, /^internet/],
  [/\bcontador\b|\bcontabilidad\b/, /^contador/],
  [/\bsoftware\b|\bsuscripcion|\byakedo\b|\bapps?\b|\bsistema\b/, /^software/],
  [/\binsumos?\b|\bnavajas?\b|\bcera\b|\bshampoo\b|\btoallas?\b|\bmaterial\b|\besmaltes?\b/, /^insumos/],
  [/\blimpieza\b|\bcloro\b/, /^limpieza/],
  [/\bmantenimiento\b|\bmaquinas?\b|\bcuchillas?\b|\breparacion/, /^mantenimiento/],
  [/\bpublicidad\b|\banuncios?\b|\bredes\b|\bfacebook\b|\binstagram\b|\bmarketing\b/, /^publicidad/],
  [/\bimss\b|\bseguro social\b|\bcuotas\b/, /^imss/],
  [/\bterminal\b|\btarjeta\b|\bbanco\b/, /^comision de la terminal/],
  [/\bcomision(?:es)?\b|\bsueldos?\b|\bnomina\b|\bequipo\b|\b(?:le|les) pago\b/, /^comisiones/],
];
export function rubroPorNombre(d: Datos, dicho?: string): string | undefined {
  if (!dicho?.trim() || !d.finanzas) return undefined;
  const t = sinAcentos(dicho);
  const rubros = [...new Set([...d.finanzas.gastos.map((g) => g.rubro), d.finanzas.comision.rubro, d.finanzas.terminal.rubro])];
  // Palabra completa: "gasté" no es "Gas".
  const directo = rubros.find((r) => sinAcentos(r) === t || ` ${t.replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${sinAcentos(r).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `));
  if (directo) return directo;
  for (const [dice, rubro] of SINONIMOS_RUBRO) {
    if (!dice.test(t)) continue;
    const r = rubros.find((x) => rubro.test(sinAcentos(x)));
    if (r) return r;
  }
  // "¿Cuánto les pago a mis (personas del giro)?" → comisiones.
  const v = d.negocio.vocabulario;
  if (new RegExp(`\\b(?:${sinAcentos(v.personas)}|${sinAcentos(v.persona)})\\b`).test(t)) return d.finanzas.comision.rubro;
  return undefined;
}

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** Mes por mes (los últimos `n`, el actual al final): ventas, gastos, utilidad y margen. */
export function finanzasPorMes(d: Datos, ahora: Date, n = 4): { etiqueta: string; ventas: number; gastos: number; utilidad: number; margen: number | null; actual: boolean }[] {
  const out: { etiqueta: string; ventas: number; gastos: number; utilidad: number; margen: number | null; actual: boolean }[] = [];
  for (let k = n - 1; k >= 0; k--) {
    const desde = new Date(ahora.getFullYear(), ahora.getMonth() - k, 1);
    const hasta = k === 0 ? ahora : new Date(ahora.getFullYear(), ahora.getMonth() - k + 1, 1);
    const v = suma(d, cobradas(d, desde, hasta));
    const g = gastosEntre(d, desde, hasta).reduce((s, x) => s + x.monto, 0);
    out.push({ etiqueta: MESES_CORTOS[desde.getMonth()]!, ventas: v, gastos: g, utilidad: v - g, margen: margenDe(v, v - g), actual: k === 0 });
  }
  return out;
}
