/**
 * Flujo del Llenahuecos con base (sin IA, adr/0006). Patrón de lotes (specs/backend.md §2):
 *   1. UNA lectura (lote): la cita cancelada + la lista de espera que podría llenarla.
 *   2. TS puro decide: `elegirCandidatos` ordena y `redactarTextos` pone los textos de plantilla.
 *   3. UNA escritura atómica en SQL: `proponer_hueco` (0401) abre el hueco (idempotente) y crea la oferta del
 *      primer candidato que siga valiendo. Si otro proceso se adelantó, la función no duplica nada.
 * Plan (T-111): la lista automática es de Pro, Negocio y Prueba Pro. En Gratis (o plan ilegible) NO se buscan
 * candidatos: `proponer_hueco` recibe la lista vacía y el hueco queda 'sin_candidatos', sin oferta. Ese hueco es el
 * registro "no se ofreció por plan" que GET /llenahuecos/avisos devuelve en `no_ofrecido_por_plan`.
 * Regla de oro: aquí NUNCA se le escribe al cliente; el único lugar que lo hace es "avisar" (index.ts).
 */
import type { Context } from 'hono';
import type { AvisoHueco } from '@deskathon/shared';
import { fuenteDe, puertosDe, registrarEn, type ConstruirConsultas, type Entorno, type Fila, type SqlTx } from '../base';
import { consultarComoNegocio } from '../base/db';
import { elegirCandidatos, type EntradaLista } from './candidatos';
import { leerPlanLista } from './plan';
import { redactarTextos } from './textos';

type Ctx = Context<Entorno>;
const iso = (v: unknown) => new Date(v as string | Date).toISOString();
const primerNombre = (n: string) => n.trim().split(/\s+/)[0] ?? n;

/** La cita que se canceló (viene de reservas/eventos.ts). */
export interface CitaCanceladaLlenahuecos {
  cita_id: string;
  negocio_id: string;
}

/** Como porNegocio, pero con el negocio del evento (en segundo plano o en rutas públicas no hay sesión). */
export function conNegocio(c: Ctx, negocioId: string, construir: ConstruirConsultas): Promise<Fila[][]> {
  return consultarComoNegocio(fuenteDe(c), negocioId, construir);
}

// ── Lectura ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** La cita cancelada (con nombres) y su lista de espera posible: activos, que la persona haga el servicio y sin oferta previa. */
function leerHueco(sql: SqlTx, citaId: string) {
  return [
    sql`select c.id, c.persona_id, c.inicio, c.fin, p.nombre as persona, n.nombre as negocio, n.zona_horaria as zona
          from cita c join persona p on p.id = c.persona_id join negocio n on n.id = c.negocio_id
         where c.id = ${citaId} and c.estado = 'cancelada'`,
    sql`select l.id, l.persona_id, l.dias_semana, to_char(l.hora_desde, 'HH24:MI') as hora_desde,
               to_char(l.hora_hasta, 'HH24:MI') as hora_hasta, l.hasta_fecha::text as hasta_fecha, l.estado, l.creado,
               s.id as s_id, s.nombre as s_nombre, s.duracion_min as s_duracion, k.nombre as k_nombre
          from cita c
          join lista_espera l on l.estado = 'activa' and l.cliente_id <> c.cliente_id
                             and (l.persona_id is null or l.persona_id = c.persona_id)
          join servicio s on s.id = l.servicio_id and s.activo
          join persona_servicio ps on ps.persona_id = c.persona_id and ps.servicio_id = l.servicio_id
          join cliente k on k.id = l.cliente_id
         where c.id = ${citaId}
           and not exists (select 1 from oferta o join hueco h on h.id = o.hueco_id
                            where h.cita_cancelada_id = c.id and o.lista_espera_id = l.id)
         order by l.creado, l.id`,
  ];
}

interface Plan { listas: string[]; razones: string[]; dueno: string[]; cliente: string[] }

/** Decide en TS (puro): candidatos ordenados con sus textos de plantilla. */
function planear(cita: Fila | undefined, lista: Fila[], ahora: Date): Plan {
  const plan: Plan = { listas: [], razones: [], dueno: [], cliente: [] };
  if (!cita) return plan;
  const inicio = new Date(cita.inicio as string);
  const zona = String(cita.zona);
  const candidatos = elegirCandidatos({
    hueco: { persona_id: String(cita.persona_id), persona_nombre: String(cita.persona), inicio, fin: new Date(cita.fin as string) },
    lista: lista.map((f) => ({
      id: String(f.id),
      persona_id: (f.persona_id as string | null) ?? null,
      dias_semana: (f.dias_semana as unknown[]).map(Number),
      hora_desde: String(f.hora_desde),
      hora_hasta: String(f.hora_hasta),
      hasta_fecha: (f.hasta_fecha as string | null) ?? null,
      estado: f.estado as EntradaLista['estado'],
      creado: new Date(f.creado as string),
      servicio: { id: String(f.s_id), nombre: String(f.s_nombre), duracionMin: Number(f.s_duracion) },
      cliente: { nombre: String(f.k_nombre) },
    })),
    zona,
    ahora,
  });
  for (const k of candidatos) {
    const t = redactarTextos({
      nombre: primerNombre(k.cliente.nombre), servicio: k.servicio.nombre, negocio: String(cita.negocio),
      persona: String(cita.persona), inicio, zona,
    });
    plan.listas.push(k.lista_espera_id);
    plan.razones.push(k.razon);
    plan.dueno.push(t.texto_dueno);
    plan.cliente.push(t.texto_cliente);
  }
  return plan;
}

export interface ResultadoPropuesta {
  hueco: string | null;
  oferta: string | null;
  nuevo: boolean;
  /** true = el plan no trae la lista automática (Gratis o ilegible): no se buscaron candidatos. */
  porPlan: boolean;
  /** Filas de las consultas extra (`antes` y `despues`) del lote de escritura, en orden. */
  antes: Fila[][];
  despues: Fila[][];
}

/**
 * Lee → decide en TS → UNA escritura atómica (`proponer_hueco`). `antes`/`despues` van en el MISMO lote de
 * escritura (p. ej. "otro" marca la oferta actual como saltada antes de proponer al siguiente).
 */
export async function proponerPara(
  c: Ctx, negocioId: string, citaId: string,
  extra: { antes?: ConstruirConsultas; despues?: ConstruirConsultas } = {},
): Promise<ResultadoPropuesta> {
  const { automatica } = await leerPlanLista(c, negocioId);
  const vacio: Plan = { listas: [], razones: [], dueno: [], cliente: [] };
  let plan = vacio;
  if (automatica) {
    const [[cita] = [], lista = []] = await conNegocio(c, negocioId, (sql) => leerHueco(sql, citaId));
    plan = planear(cita, lista, puertosDe(c).reloj.ahora());
  }
  let nAntes = 0;
  const filas = await conNegocio(c, negocioId, (sql) => {
    const antes = extra.antes?.(sql) ?? [];
    nAntes = antes.length;
    return [
      ...antes,
      sql`select * from proponer_hueco(${citaId}, ${plan.listas}::uuid[], ${plan.razones}::text[], ${plan.dueno}::text[], ${plan.cliente}::text[])`,
      ...(extra.despues?.(sql) ?? []),
    ];
  });
  const r = filas[nAntes]?.[0];
  return {
    hueco: (r?.r_hueco as string | null) ?? null,
    oferta: (r?.r_oferta as string | null) ?? null,
    nuevo: r?.r_nuevo === true,
    porPlan: !automatica,
    antes: filas.slice(0, nAntes),
    despues: filas.slice(nAntes + 1),
  };
}

/** Se llama (en segundo plano) cuando se cancela una cita. Idempotente: el mismo aviso dos veces no duplica. */
export async function abrirHueco(c: Ctx, cita: CitaCanceladaLlenahuecos): Promise<void> {
  const r = await proponerPara(c, cita.negocio_id, cita.cita_id);
  if (r.porPlan) {
    registrarEn(c, 'info', 'llenahuecos_no_ofrecido_por_plan', { negocio_id: cita.negocio_id, cita_id: cita.cita_id, hueco_id: r.hueco });
    return;
  }
  registrarEn(c, 'info', 'llenahuecos_hueco', {
    cita_id: cita.cita_id, hueco_id: r.hueco, repetido: r.hueco !== null && !r.nuevo, oferta_id: r.oferta,
  });
}

/** Tras un rechazo del candidato: el siguiente de la lista (en segundo plano). */
export async function proponerSiguiente(c: Ctx, negocioId: string, huecoId: string): Promise<void> {
  const [[h] = []] = await conNegocio(c, negocioId, (sql) => [sql`select cita_cancelada_id from hueco where id = ${huecoId}`]);
  if (!h) return;
  const r = await proponerPara(c, negocioId, String(h.cita_cancelada_id));
  registrarEn(c, 'info', 'llenahuecos_siguiente', { hueco_id: huecoId, oferta_id: r.oferta });
}

// ── Vencer y leer avisos (forma de apps/shared/src/llenahuecos.ts) ──────────────────────────────────────────────

/** Vencimiento al leer: lo vivo de un hueco que ya empezó vence y el hueco se cierra. Va al inicio de cada lote. */
export function vencer(sql: SqlTx, ahora: Date) {
  const t = ahora.toISOString();
  return [
    sql`update oferta o set estado = 'vencida', cambiado = now()
          from hueco h
         where h.id = o.hueco_id and o.estado in ('propuesta', 'enviada') and h.inicio <= ${t}`,
    sql`update hueco set estado = 'cerrado', cambiado = now() where estado = 'con_candidatos' and inicio <= ${t}`,
  ];
}

/** Avisos por id de oferta, por el hueco de una oferta, o los recientes (desde). Uno solo de los tres. */
export function leerAvisos(sql: SqlTx, f: { id?: string; huecoDe?: string; desde?: Date }) {
  return sql`
    select o.id, o.estado, o.razon, o.texto_dueno, o.token, h.inicio, h.fin, p.nombre as persona,
           k.nombre as cliente, s.nombre as servicio
      from oferta o
      join hueco h        on h.id = o.hueco_id
      join persona p      on p.id = h.persona_id
      join lista_espera l on l.id = o.lista_espera_id
      join servicio s     on s.id = l.servicio_id
      join cliente k      on k.id = l.cliente_id
     where (${f.id ?? null}::uuid is null or o.id = ${f.id ?? null}::uuid)
       and (${f.huecoDe ?? null}::uuid is null or o.hueco_id = (select x.hueco_id from oferta x where x.id = ${f.huecoDe ?? null}::uuid))
       and (${f.desde?.toISOString() ?? null}::timestamptz is null
            or (h.fin > ${f.desde?.toISOString() ?? null}::timestamptz and o.estado not in ('saltada', 'descartada')))
     order by h.inicio, o.orden, o.id`;
}

/**
 * T-111: huecos a los que no se les buscó candidato por plan (sin ninguna oferta), liberados desde que el negocio
 * está en su plan actual (`desde`; null = todos). Mismo filtro de tiempo que los avisos recientes.
 */
export function leerNoOfrecidos(sql: SqlTx, f: { desde: Date; planDesde: string | null }) {
  return sql`
    select h.inicio, h.fin, p.nombre as persona
      from hueco h
      join persona p on p.id = h.persona_id
     where h.fin > ${f.desde.toISOString()}::timestamptz
       and (${f.planDesde}::timestamptz is null or h.creado >= ${f.planDesde}::timestamptz)
       and not exists (select 1 from oferta o where o.hueco_id = h.id)
     order by h.inicio, h.id`;
}

const ACCIONES_PROPUESTA: AvisoHueco['acciones'] = ['avisar', 'otro', 'dejar-libre'];
/** Sin WhatsApp real: la liga que se manda (y se muestra en el panel para la demo). */
export const ligaDemo = (token: string) => `/oferta/${token}`;

export function aAvisos(filas: Fila[]): AvisoHueco[] {
  return filas.map((x) => ({
    id: String(x.id),
    hueco: { inicio: iso(x.inicio), fin: iso(x.fin), persona: String(x.persona) },
    candidato: { nombre: String(x.cliente), servicio: String(x.servicio) },
    razon: String(x.razon),
    texto: String(x.texto_dueno),
    estado: x.estado as AvisoHueco['estado'],
    acciones: x.estado === 'propuesta' ? ACCIONES_PROPUESTA : [],
    ...(x.token ? { liga_demo: ligaDemo(String(x.token)) } : {}),
  }));
}
