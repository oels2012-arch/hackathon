// T-030 · GET /panel/datos: los números que respaldan `responder_en_pantalla` (adr/0006). El back NO interpreta preguntas:
// el asistente elige {consulta, periodo, agrupar_por} y aquí salen las cifras. 5 consultas × 3 periodos × agrupar por día,
// persona o servicio. El periodo se resuelve en SQL con la zona del negocio (hoy / lunes–domingo / mes calendario).
//   ventas          suma de venta.monto_centavos (T-108: automáticas de citas atendidas + las que registra el dueño)
//   citas           citas que no están canceladas (confirmada, atendida, no_vino) con inicio en el periodo
//   cancelaciones   citas canceladas con inicio en el periodo (las reagendadas no cuentan)
//   clientes_nuevos clientes dados de alta en el periodo (por persona/servicio: los de su primera cita; sin cita = "Sin cita")
//   ocupacion       minutos agendados (no canceladas) / minutos de horario de las personas activas, en % entero 0–100+
import { PanelDatosEsquema, type AgruparPorPanel, type PanelDatos, type PanelDatosEntrada } from '@deskathon/shared';
import { porNegocio, validarSalida, type Fila } from '../base';
import { ahoraDe, leerContexto, negocioDe, num, type Ctx } from './comun';
import { diasDelRango } from './fechas';
import { fraseDatos } from './frases';
import { consultaContexto, paramsRango, RANGO } from './sql';

type Dimension = AgruparPorPanel | null;
interface Punto { clave: string; etiqueta: string; valor: number; n: number }

/** Cómo se saca (clave, etiqueta) de cada dimensión según de qué tabla viene la fila. */
const DIM_CITA: Record<AgruparPorPanel, { clave: string; etiqueta: string; joins: string }> = {
  dia: { clave: `to_char(c.inicio AT TIME ZONE rr.zona, 'YYYY-MM-DD')`, etiqueta: `to_char(c.inicio AT TIME ZONE rr.zona, 'YYYY-MM-DD')`, joins: '' },
  persona: { clave: 'p.id::text', etiqueta: 'p.nombre', joins: 'JOIN persona p ON p.negocio_id = c.negocio_id AND p.id = c.persona_id' },
  servicio: { clave: 's.id::text', etiqueta: 's.nombre', joins: 'JOIN servicio s ON s.negocio_id = c.negocio_id AND s.id = c.servicio_id' },
};

/** Agrupa filas (clave, etiqueta, valor, n) con un total, o solo el total si no hay dimensión. */
const cierre = (dim: Dimension) => ({
  g: dim ? 'GROUPING(x.clave)' : '1',
  clave: dim ? 'x.clave' : 'NULL::text',
  etiqueta: dim ? 'max(x.etiqueta)' : 'NULL::text',
  grupo: dim ? 'GROUP BY GROUPING SETS ((), (x.clave))' : '',
});

/** ventas: sobre `venta` (T-108). Sueltas sin persona/servicio salen como "Sin persona" / "Sin servicio". */
function sqlVentas(dim: Dimension): string {
  const por = {
    dia: { clave: `to_char(v.fecha AT TIME ZONE rr.zona, 'YYYY-MM-DD')`, etiqueta: `to_char(v.fecha AT TIME ZONE rr.zona, 'YYYY-MM-DD')`, joins: '' },
    persona: { clave: `coalesce(p.id::text, '')`, etiqueta: `coalesce(p.nombre, 'Sin persona')`, joins: 'LEFT JOIN persona p ON p.negocio_id = v.negocio_id AND p.id = v.persona_id' },
    servicio: { clave: `coalesce(s.id::text, '')`, etiqueta: `coalesce(s.nombre, 'Sin servicio')`, joins: 'LEFT JOIN servicio s ON s.negocio_id = v.negocio_id AND s.id = v.servicio_id' },
  } as const;
  const d = dim ? por[dim] : null;
  const k = cierre(dim);
  return `
    WITH ${RANGO}
    SELECT ${k.g} AS g, ${k.clave} AS clave, ${k.etiqueta} AS etiqueta, coalesce(sum(x.precio), 0)::bigint AS valor, count(*)::int AS n
      FROM (
        SELECT ${d ? `${d.clave} AS clave, ${d.etiqueta} AS etiqueta,` : ''} v.monto_centavos AS precio
          FROM rr
          JOIN venta v ON v.negocio_id = $1::uuid AND v.fecha >= rr.ini AND v.fecha < rr.fin
          ${d?.joins ?? ''}
      ) x
      ${k.grupo}`;
}

/** citas / cancelaciones: sobre `cita`. */
function sqlCitas(consulta: 'citas' | 'cancelaciones', dim: Dimension): string {
  const estados = consulta === 'citas' ? `c.estado <> 'cancelada'` : `c.estado = 'cancelada' AND c.reagendada_a IS NULL`;
  const d = dim ? DIM_CITA[dim] : null;
  const k = cierre(dim);
  return `
    WITH ${RANGO}
    SELECT ${k.g} AS g, ${k.clave} AS clave, ${k.etiqueta} AS etiqueta,
           count(*)::bigint AS valor, count(*)::int AS n
      FROM (
        SELECT ${d ? `${d.clave} AS clave, ${d.etiqueta} AS etiqueta,` : ''} c.precio_centavos AS precio
          FROM rr
          JOIN cita c ON c.negocio_id = $1::uuid AND ${estados} AND c.inicio >= rr.ini AND c.inicio < rr.fin
          ${d?.joins ?? ''}
      ) x
      ${k.grupo}`;
}

/** clientes_nuevos: sobre `cliente.creado`. Por persona/servicio: los de su primera cita no cancelada. */
function sqlClientesNuevos(dim: Dimension): string {
  const k = cierre(dim);
  const por = {
    dia: { clave: `to_char(cl.creado AT TIME ZONE rr.zona, 'YYYY-MM-DD')`, etiqueta: `to_char(cl.creado AT TIME ZONE rr.zona, 'YYYY-MM-DD')`, joins: '' },
    persona: {
      clave: `coalesce(f.persona_id::text, '')`, etiqueta: `coalesce(p.nombre, 'Sin cita')`,
      joins: `LEFT JOIN LATERAL (SELECT c.persona_id, c.servicio_id FROM cita c WHERE c.negocio_id = cl.negocio_id AND c.cliente_id = cl.id AND c.estado <> 'cancelada' ORDER BY c.inicio, c.id LIMIT 1) f ON true
              LEFT JOIN persona p ON p.negocio_id = cl.negocio_id AND p.id = f.persona_id`,
    },
    servicio: {
      clave: `coalesce(f.servicio_id::text, '')`, etiqueta: `coalesce(s.nombre, 'Sin cita')`,
      joins: `LEFT JOIN LATERAL (SELECT c.persona_id, c.servicio_id FROM cita c WHERE c.negocio_id = cl.negocio_id AND c.cliente_id = cl.id AND c.estado <> 'cancelada' ORDER BY c.inicio, c.id LIMIT 1) f ON true
              LEFT JOIN servicio s ON s.negocio_id = cl.negocio_id AND s.id = f.servicio_id`,
    },
  } as const;
  const d = dim ? por[dim] : null;
  return `
    WITH ${RANGO}
    SELECT ${k.g} AS g, ${k.clave} AS clave, ${k.etiqueta} AS etiqueta, count(*)::bigint AS valor, count(*)::int AS n
      FROM (
        SELECT ${d ? `${d.clave} AS clave, ${d.etiqueta} AS etiqueta,` : ''} cl.id
          FROM rr
          JOIN cliente cl ON cl.negocio_id = $1::uuid AND cl.creado >= rr.ini AND cl.creado < rr.fin
          ${d?.joins ?? ''}
      ) x
      ${k.grupo}`;
}

/** ocupacion, parte 1: minutos de horario (capacidad) de las personas activas, por día de la semana de cada fecha del periodo. */
function sqlCapacidad(dim: Dimension): string {
  // Por servicio no hay capacidad propia: solo el total (cada servicio se compara contra la capacidad total).
  const d = dim === 'dia'
    ? { clave: `to_char(dd.dia, 'YYYY-MM-DD')`, etiqueta: `to_char(dd.dia, 'YYYY-MM-DD')` }
    : dim === 'persona' ? { clave: 'p.id::text', etiqueta: 'p.nombre' } : null;
  const k = cierre(d ? dim : null);
  return `
    WITH ${RANGO}
    SELECT ${k.g} AS g, ${k.clave} AS clave, ${k.etiqueta} AS etiqueta, coalesce(sum(x.minutos), 0)::bigint AS valor, 0::int AS n
      FROM (
        SELECT ${d ? `${d.clave} AS clave, ${d.etiqueta} AS etiqueta,` : ''} extract(epoch FROM (h.cierra - h.abre)) / 60 AS minutos
          FROM rr
          CROSS JOIN LATERAL generate_series(rr.desde::timestamp, rr.hasta::timestamp, interval '1 day') AS dd(dia)
          JOIN horario h ON h.negocio_id = $1::uuid AND h.dia_semana = extract(dow FROM dd.dia)::int
          JOIN persona p ON p.negocio_id = h.negocio_id AND p.id = h.persona_id AND p.activo
      ) x
      ${k.grupo}`;
}

/** ocupacion, parte 2: minutos agendados (citas no canceladas del periodo). */
function sqlAgendado(dim: Dimension): string {
  const d = dim ? DIM_CITA[dim] : null;
  const k = cierre(dim);
  return `
    WITH ${RANGO}
    SELECT ${k.g} AS g, ${k.clave} AS clave, ${k.etiqueta} AS etiqueta, coalesce(sum(x.minutos), 0)::bigint AS valor, 0::int AS n
      FROM (
        SELECT ${d ? `${d.clave} AS clave, ${d.etiqueta} AS etiqueta,` : ''} extract(epoch FROM (c.fin - c.inicio)) / 60 AS minutos
          FROM rr
          JOIN cita c ON c.negocio_id = $1::uuid AND c.estado <> 'cancelada' AND c.inicio >= rr.ini AND c.inicio < rr.fin
          ${d?.joins ?? ''}
      ) x
      ${k.grupo}`;
}

const puntos = (filas: Fila[] | undefined, total: boolean): Punto[] =>
  (filas ?? []).filter((f) => (num(f.g) === 1) === total).map((f) => ({
    clave: String(f.clave ?? ''), etiqueta: String(f.etiqueta ?? ''), valor: num(f.valor), n: num(f.n),
  }));

const porValor = (a: { valor: number; etiqueta: string }, b: { valor: number; etiqueta: string }) => b.valor - a.valor || a.etiqueta.localeCompare(b.etiqueta);

export async function verDatos(c: Ctx, q: PanelDatosEntrada): Promise<PanelDatos> {
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c);
  const v = { periodo: q.periodo };
  const dim: Dimension = q.agrupar_por ?? null;
  const p = paramsRango(negocio, ahora, v);

  const [ctxFilas, a, b] = await porNegocio(c, (sql) => [
    consultaContexto(sql, negocio, ahora, v),
    ...(q.consulta === 'ocupacion'
      ? [sql.query(sqlCapacidad(dim), p), sql.query(sqlAgendado(dim), p)]
      : [sql.query(q.consulta === 'clientes_nuevos' ? sqlClientesNuevos(dim) : q.consulta === 'ventas' ? sqlVentas(dim) : sqlCitas(q.consulta, dim), p)]),
  ]);
  const ctx = leerContexto(ctxFilas);
  const base = {
    consulta: q.consulta, periodo: q.periodo, agrupar_por: dim, desde: ctx.desde, hasta: ctx.hasta,
    zona_horaria: ctx.zona, moneda: ctx.moneda,
  };
  const dias = dim === 'dia' ? diasDelRango(ctx.desde, ctx.hasta) : [];

  if (q.consulta !== 'ocupacion') {
    const total = puntos(a, true)[0] ?? { valor: 0, n: 0 };
    let serie = puntos(a, false).map(({ n: _n, ...s }) => s);
    if (dim === 'dia') serie = dias.map((d) => serie.find((s) => s.clave === d) ?? { clave: d, etiqueta: d, valor: 0 });
    else serie.sort(porValor);
    return validarSalida(PanelDatosEsquema, {
      ...base,
      unidad: q.consulta === 'ventas' ? 'centavos' : 'cantidad',
      total: total.valor,
      serie,
      frase_resumen: fraseDatos({ consulta: q.consulta, periodo: q.periodo, total: total.valor, citas: total.n }),
    });
  }

  // Ocupación: % = agendado / disponible. Cada punto trae los dos minutos para que la pantalla pueda explicarlo.
  const cap = new Map(puntos(a, false).map((x) => [x.clave, x]));
  const oc = new Map(puntos(b, false).map((x) => [x.clave, x]));
  const capTotal = puntos(a, true)[0]?.valor ?? 0;
  const ocTotal = puntos(b, true)[0]?.valor ?? 0;
  const pct = (ocupados: number, disponibles: number) => (disponibles > 0 ? Math.round((100 * ocupados) / disponibles) : 0);
  const claves = dim === 'dia' ? dias : [...new Set([...cap.keys(), ...oc.keys()])];
  let serie = claves.map((k) => {
    const o = oc.get(k)?.valor ?? 0;
    const d = dim === 'servicio' ? capTotal : (cap.get(k)?.valor ?? 0);
    return { clave: k, etiqueta: oc.get(k)?.etiqueta || cap.get(k)?.etiqueta || k, valor: pct(o, d), ocupados_min: o, disponibles_min: d };
  });
  if (dim !== 'dia') serie = serie.sort(porValor);
  const total = pct(ocTotal, capTotal);
  return validarSalida(PanelDatosEsquema, {
    ...base, unidad: 'porcentaje', total, serie, ocupados_min: ocTotal, disponibles_min: capTotal,
    frase_resumen: fraseDatos({ consulta: 'ocupacion', periodo: q.periodo, total }),
  });
}
