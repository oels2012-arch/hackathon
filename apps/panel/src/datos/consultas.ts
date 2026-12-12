/**
 * Consultas del panel sobre los datos. Son funciones puras: hoy corren con los datos de ejemplo
 * en el navegador; cuando existan las tablas, el cajón `panel/` de la API hace lo mismo en SQL.
 * Ventas = citas "atendida" (lo cobrado). Cancelaciones y "no vino" no suman.
 */
import { inicioDelDia, sumarDias, type CitaEj, type Datos } from './ejemplo';
import type { Periodo, VistaAgenda, VistaClientes, VistaListaEspera, VistaVentas } from './esquemas';

const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

function nombreDe<T extends { id: string; nombre: string }>(lista: T[], id: string): string {
  return lista.find((x) => x.id === id)?.nombre ?? '—';
}

function precio(d: Datos, c: CitaEj): number {
  return d.servicios.find((s) => s.id === c.servicio_id)?.precio_centavos ?? 0;
}

/** Inicio de la semana (lunes). */
export function inicioSemana(fecha: Date): Date {
  const d = inicioDelDia(fecha);
  const dow = (d.getDay() + 6) % 7;
  return sumarDias(d, -dow);
}

export function rangoPeriodo(periodo: Periodo, ahora: Date): { desde: Date; hasta: Date; desdeAnt: Date; hastaAnt: Date } {
  if (periodo === 'hoy') {
    const desde = inicioDelDia(ahora);
    return { desde, hasta: ahora, desdeAnt: sumarDias(desde, -7), hastaAnt: sumarDias(ahora, -7) };
  }
  if (periodo === 'semana') {
    const desde = inicioSemana(ahora);
    return { desde, hasta: ahora, desdeAnt: sumarDias(desde, -7), hastaAnt: sumarDias(ahora, -7) };
  }
  const desde = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const desdeAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const hastaAnt = new Date(desdeAnt);
  hastaAnt.setDate(Math.min(ahora.getDate(), new Date(ahora.getFullYear(), ahora.getMonth(), 0).getDate()));
  hastaAnt.setHours(ahora.getHours(), ahora.getMinutes());
  return { desde, hasta: ahora, desdeAnt, hastaAnt };
}

function cobradas(d: Datos, desde: Date, hasta: Date, personaId?: string): CitaEj[] {
  return d.citas.filter((c) => c.estado === 'atendida' && c.inicio >= desde && c.fin <= hasta && (!personaId || c.persona_id === personaId));
}

export function agenda(d: Datos, dia: Date): VistaAgenda {
  const ini = inicioDelDia(dia);
  const fin = sumarDias(ini, 1);
  const abre = new Date(ini);
  abre.setHours(d.abre);
  const cierra = new Date(ini);
  cierra.setHours(d.cierra);
  const abierto = d.dias.includes(ini.getDay());
  return {
    dia: ini.toISOString(),
    personas: d.personas.map((p) => {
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
          cliente: nombreDe(d.clientes, c.cliente_id),
          servicio: nombreDe(d.servicios, c.servicio_id),
          estado: c.estado,
        })),
        huecos,
      };
    }),
  };
}

export function clientes(d: Datos, ahora: Date): VistaClientes {
  const mes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const mesAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const hechas = d.citas.filter((c) => c.estado === 'atendida' && c.fin <= ahora);
  const activos = new Set(hechas.filter((c) => c.inicio >= mes).map((c) => c.cliente_id));
  const activosAnt = new Set(hechas.filter((c) => c.inicio >= mesAnt && c.inicio < mes).map((c) => c.cliente_id));
  const porCliente = new Map<string, { visitas: number; ultima: Date }>();
  for (const c of hechas) {
    const x = porCliente.get(c.cliente_id) ?? { visitas: 0, ultima: c.inicio };
    x.visitas++;
    if (c.inicio > x.ultima) x.ultima = c.inicio;
    porCliente.set(c.cliente_id, x);
  }
  const conFuturas = new Set(d.citas.filter((c) => c.estado === 'confirmada').map((c) => c.cliente_id));
  const filas = [...porCliente.entries()].map(([id, x]) => ({ id, nombre: nombreDe(d.clientes, id), ...x }));
  const dias = (f: Date) => Math.floor((ahora.getTime() - f.getTime()) / 86400000);
  return {
    activos_mes: activos.size,
    activos_mes_anterior: activosAnt.size,
    frecuentes: filas
      .sort((a, b) => b.visitas - a.visitas)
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
        cliente: nombreDe(d.clientes, o.cliente_id),
        persona: nombreDe(d.personas, o.persona_id),
        servicio: nombreDe(d.servicios, o.servicio_id),
        inicio: o.inicio.toISOString(),
        estado: o.estado,
      })),
    personas: d.espera.map((e) => ({
      id: e.id,
      nombre: nombreDe(d.clientes, e.cliente_id),
      servicio: nombreDe(d.servicios, e.servicio_id),
      desde: e.desde.toISOString(),
      preferencia: e.preferencia,
    })),
  };
}

export function ventas(d: Datos, periodo: Periodo, ahora: Date, personaId?: string): VistaVentas {
  const r = rangoPeriodo(periodo, ahora);
  const citas = cobradas(d, r.desde, r.hasta, personaId);
  const anteriores = cobradas(d, r.desdeAnt, r.hastaAnt, personaId);
  const suma = (cs: CitaEj[]) => cs.reduce((s, c) => s + precio(d, c), 0);

  const porDia: { etiqueta: string; valor: number }[] = [];
  if (periodo === 'hoy') {
    for (let h = d.abre; h < d.cierra; h++) {
      const v = suma(citas.filter((c) => c.inicio.getHours() === h));
      porDia.push({ etiqueta: `${h}`, valor: v });
    }
  } else {
    const dias = periodo === 'semana' ? 7 : new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
    for (let i = 0; i < dias; i++) {
      const dia = sumarDias(r.desde, i);
      if (!d.dias.includes(dia.getDay())) continue;
      const v = suma(citas.filter((c) => inicioDelDia(c.inicio).getTime() === dia.getTime()));
      porDia.push({ etiqueta: periodo === 'semana' ? DIAS_CORTOS[dia.getDay()]! : String(dia.getDate()), valor: v });
    }
  }
  const agrupar = <T extends { id: string; nombre: string }>(lista: T[], clave: (c: CitaEj) => string) =>
    lista
      .map((x) => ({ etiqueta: x.nombre, valor: suma(citas.filter((c) => clave(c) === x.id)) }))
      .sort((a, b) => b.valor - a.valor);

  return {
    periodo,
    moneda: d.negocio.moneda,
    total: suma(citas),
    total_anterior: suma(anteriores),
    citas: citas.length,
    por_dia: porDia,
    por_persona: agrupar(d.personas, (c) => c.persona_id),
    por_servicio: agrupar(d.servicios, (c) => c.servicio_id),
  };
}

export function cancelaciones(d: Datos, periodo: Periodo, ahora: Date): { total: number; anterior: number; perdido: number } {
  const r = rangoPeriodo(periodo, ahora);
  const en = (a: Date, b: Date) => d.citas.filter((c) => (c.estado === 'cancelada' || c.estado === 'no_vino') && c.inicio >= a && c.inicio < b);
  const actuales = en(r.desde, sumarDias(inicioDelDia(ahora), 1));
  return { total: actuales.length, anterior: en(r.desdeAnt, r.hastaAnt).length, perdido: actuales.reduce((s, c) => s + precio(d, c), 0) };
}
