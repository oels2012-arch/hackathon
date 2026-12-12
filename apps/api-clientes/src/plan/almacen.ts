/**
 * Dónde vive el plan de cada negocio (y sus créditos de IA). Puerto + dos implementaciones:
 * - `almacenMemoria`: sin base (local y pruebas). Ojo: en el Worker se borra cuando Cloudflare recicla la instancia.
 * - `almacenNeon`: la base (0801 + 0803 planes finales). plan/index.ts lo usa solo cuando hay base.
 *   Leer, gastar y paquete: como app_clientes con la sesión del dueño (porNegocio; las funciones se amarran a ella).
 *   Activar, activar prueba, bajar y reiniciar: SOLO con el rol app_stripe (DATABASE_URL_STRIPE). Sin esa cadena → 500.
 * Idempotencia: una sesión de pago, un aviso de Stripe o un paquete extra solo cuentan UNA vez. Una prueba por negocio.
 * Tope de gasto: los créditos de IA no pasan del tope (del plan + extra; en la prueba, creditosEnPrueba y sin extra).
 */
import type { Context } from 'hono';
import { FalloApi, porNegocio, type ConstruirConsultas, type Entorno, type SqlTx } from '../base';
import { clienteSql } from '../base/db';
import { CREDITOS_POR_PLAN, MENSAJES_POR_PLAN, creditosEnPrueba, type Plan, type PlanPaga } from './precios';

export type EstadoCobro = 'activa' | 'prueba';
export interface Creditos { incluidos: number; extra: number; usados: number; restantes: number; pausado: boolean }
export interface EstadoPlan {
  plan: Plan;
  /** 'prueba' = 14 días de Pro sin cobrar aún; 'activa' = ya paga. null en Gratis. */
  estado: EstadoCobro | null;
  desde: string | null;
  /** Fin de la prueba (ISO). null si no está en prueba. */
  pruebaHasta: string | null;
  /** ¿Puede empezar su prueba de 14 días? (una por negocio, y solo desde Gratis). */
  pruebaDisponible: boolean;
  /** Créditos de IA del mes (null en Gratis). */
  creditos: Creditos | null;
  /** Mensajes del chatbot WhatsApp/Instagram del mes (solo Negocio; null si no lo tiene). */
  mensajes: { incluidos: number; usados: number } | null;
}

export interface Activacion {
  negocioId: string;
  plan: PlanPaga;
  sesionPago: string;
  eventoId: string | null;
  cliente: string | null;
  suscripcion: string | null;
}

export interface ActivacionPrueba {
  negocioId: string;
  sesionPago: string;
  eventoId: string | null;
  cliente: string;
  suscripcion: string;
  hasta: Date;
}

/**
 * Resultado de activar un plan pagado (stripe_activar_plan, 0804). Si el negocio ya tenía OTRA suscripción vigente:
 *   'sobrante'               → queda la de antes; hay que cancelar en Stripe LA NUEVA.
 *   'reemplazado:<sub_vieja>' → queda la nueva; hay que cancelar en Stripe LA VIEJA.
 * Regla: lo pagado gana a la prueba; entre dos de paga queda el plan más alto (Negocio > Pro); mismo plan, la primera.
 * 'cancelada' = esa suscripción ya se dio de baja o ya sobró (un aviso tardío no revive el plan).
 */
export type ResultadoActivar = 'activado' | 'repetido' | 'cancelada' | 'sobrante' | `reemplazado:${string}`;
const RANGO: Record<PlanPaga, number> = { pro: 1, negocio: 2 };

export interface AlmacenPlan {
  leer(negocioId: string): Promise<EstadoPlan>;
  activar(a: Activacion): Promise<ResultadoActivar>;
  /** Prueba de Pro (estado 'prueba'). 'prueba_usada' = ese negocio ya tuvo su prueba (una por negocio). */
  activarPrueba(a: ActivacionPrueba): Promise<'activado' | 'repetido' | 'cancelada' | 'prueba_usada' | 'ya_paga'>;
  bajarAGratis(p: { eventoId: string; suscripcion: string }): Promise<'bajado' | 'repetido' | 'sin_cambio'>;
  /** Cliente y suscripción de Stripe (para sumar a la factura). null si no paga. */
  datosCobro(negocioId: string): Promise<{ cliente: string; suscripcion: string } | null>;
  /** Gasta créditos de IA. false = no alcanza (tope) o es Gratis: lo de IA queda en pausa. */
  gastarCreditos(negocioId: string, n: number): Promise<boolean>;
  /** Suma un paquete extra al tope. `clave` única por compra (no se suma dos veces). No en Gratis ni en prueba. */
  agregarPaquete(negocioId: string, p: { clave: string; creditos: number }): Promise<'agregado' | 'repetido'>;
  /** Factura del ciclo pagada: créditos y mensajes a cero; si venía de la prueba, pasa a 'activa'. */
  reiniciarMes(p: { eventoId: string; suscripcion: string }): Promise<'reiniciado' | 'repetido' | 'sin_cambio'>;
}

interface Fila {
  plan: Plan; estado: EstadoCobro; desde: string | null; cliente: string | null; suscripcion: string | null;
  pruebaHasta: string | null; pruebaUsada: boolean;
  creditosUsados: number; creditosExtra: number; mensajesUsados: number;
}

/** Tope de créditos del mes. En la prueba: creditosEnPrueba (min($40/$0.10, plan)) y sin paquetes extra. */
export function topeCreditos(plan: PlanPaga, estado: EstadoCobro, extra: number): { incluidos: number; extra: number } {
  return estado === 'prueba' ? { incluidos: creditosEnPrueba(plan), extra: 0 } : { incluidos: CREDITOS_POR_PLAN[plan], extra };
}

/**
 * ¿Prueba vencida? Una fila en 'prueba' cuyo fin ya pasó CUENTA COMO GRATIS (aquí, al gastar créditos y en la voz;
 * igual en la base, 0804). El plan solo sale de lo cobrado: si Stripe no cobró al día 15 (tarjeta rechazada, past_due)
 * y no avisó, la prueba no sigue dando Pro. Si llega la factura pagada, reiniciarMes la pasa a 'activa'.
 */
export function pruebaVencida(f: Pick<Fila, 'estado' | 'pruebaHasta'>, ahora: Date): boolean {
  return f.estado === 'prueba' && (!f.pruebaHasta || Date.parse(f.pruebaHasta) <= ahora.getTime());
}

export function estadoDe(f: Fila | undefined, ahora: Date = new Date()): EstadoPlan {
  if (!f || f.plan === 'gratis' || pruebaVencida(f, ahora)) {
    return { plan: 'gratis', estado: null, desde: f?.desde ?? null, pruebaHasta: null, pruebaDisponible: !f?.pruebaUsada, creditos: null, mensajes: null };
  }
  const t = topeCreditos(f.plan, f.estado, f.creditosExtra);
  const restantes = Math.max(0, t.incluidos + t.extra - f.creditosUsados);
  const mensajes = MENSAJES_POR_PLAN[f.plan];
  return {
    plan: f.plan,
    estado: f.estado,
    desde: f.desde,
    pruebaHasta: f.estado === 'prueba' ? f.pruebaHasta : null,
    pruebaDisponible: false,
    creditos: { incluidos: t.incluidos, extra: t.extra, usados: f.creditosUsados, restantes, pausado: restantes === 0 },
    mensajes: mensajes === null ? null : { incluidos: mensajes, usados: f.mensajesUsados },
  };
}

export function almacenMemoria(ahora: () => Date = () => new Date()): AlmacenPlan & { activaciones: number; filas: Map<string, Fila> } {
  const filas = new Map<string, Fila>();
  const procesado = new Set<string>();
  const bajas = new Set<string>();
  const reemplazos = new Map<string, string>();
  const porSuscripcion = (s: string) => [...filas.entries()].find(([, f]) => f.suscripcion === s);
  const memoria = {
    activaciones: 0,
    filas,
    async leer(negocioId: string) { return estadoDe(filas.get(negocioId), ahora()); },
    async activar(a: Activacion): Promise<ResultadoActivar> {
      // Mismo orden y regla que stripe_activar_plan (0804).
      const claveSesion = `sesion:${a.sesionPago}`;
      if (a.eventoId) procesado.add(`evento:${a.eventoId}`);
      if (procesado.has(claveSesion)) { const v = reemplazos.get(a.sesionPago); return v ? `reemplazado:${v}` : 'repetido'; }
      if (a.suscripcion && bajas.has(a.suscripcion)) return 'cancelada';
      const antes = filas.get(a.negocioId);
      let previa: string | null = null;
      if (antes && antes.plan !== 'gratis' && antes.suscripcion && antes.suscripcion !== a.suscripcion) {
        if (antes.estado === 'activa' && RANGO[a.plan] <= RANGO[antes.plan]) {
          if (a.suscripcion) bajas.add(a.suscripcion);
          return 'sobrante';
        }
        previa = antes.suscripcion;
        bajas.add(previa);
        reemplazos.set(a.sesionPago, previa);
      }
      procesado.add(claveSesion);
      const sigue = antes !== undefined && antes.plan !== 'gratis' && antes.estado === 'activa';
      filas.set(a.negocioId, {
        plan: a.plan, estado: 'activa', desde: ahora().toISOString(), cliente: a.cliente, suscripcion: a.suscripcion,
        pruebaHasta: null, pruebaUsada: antes?.pruebaUsada ?? false,
        // Pago nuevo desde Gratis o desde la prueba → ciclo en cero. De Pro a Negocio se conserva lo usado.
        ...(sigue
          ? { creditosUsados: antes.creditosUsados, creditosExtra: antes.creditosExtra, mensajesUsados: antes.mensajesUsados }
          : { creditosUsados: 0, creditosExtra: 0, mensajesUsados: 0 }),
      });
      memoria.activaciones++;
      return previa ? `reemplazado:${previa}` : 'activado';
    },
    async activarPrueba(a: ActivacionPrueba): Promise<'activado' | 'repetido' | 'cancelada' | 'prueba_usada' | 'ya_paga'> {
      // Mismo orden que stripe_activar_prueba (0803): una sesión rechazada NO queda marcada como procesada.
      const claveSesion = `sesion:${a.sesionPago}`;
      if (procesado.has(claveSesion)) { if (a.eventoId) procesado.add(`evento:${a.eventoId}`); return 'repetido'; }
      if (bajas.has(a.suscripcion)) return 'cancelada';
      const antes = filas.get(a.negocioId);
      if (antes?.pruebaUsada) return 'prueba_usada';
      if (antes && antes.plan !== 'gratis') return 'ya_paga';
      procesado.add(claveSesion);
      if (a.eventoId) procesado.add(`evento:${a.eventoId}`);
      filas.set(a.negocioId, {
        plan: 'pro', estado: 'prueba', desde: ahora().toISOString(), cliente: a.cliente, suscripcion: a.suscripcion,
        pruebaHasta: a.hasta.toISOString(), pruebaUsada: true,
        creditosUsados: 0, creditosExtra: 0, mensajesUsados: 0,
      });
      memoria.activaciones++;
      return 'activado';
    },
    async bajarAGratis({ eventoId, suscripcion }: { eventoId: string; suscripcion: string }) {
      const clave = `evento:${eventoId}`;
      if (procesado.has(clave)) return 'repetido' as const;
      procesado.add(clave);
      bajas.add(suscripcion);
      const e = porSuscripcion(suscripcion);
      if (!e || e[1].plan === 'gratis') return 'sin_cambio' as const;
      filas.set(e[0], { ...e[1], plan: 'gratis', estado: 'activa', pruebaHasta: null, desde: ahora().toISOString() });
      return 'bajado' as const;
    },
    async datosCobro(negocioId: string) {
      const f = filas.get(negocioId);
      // Una prueba vencida sin cobro cuenta como Gratis también al comprar (no bloquea pagar Pro/Negocio).
      return f && f.plan !== 'gratis' && !pruebaVencida(f, ahora()) && f.cliente && f.suscripcion ? { cliente: f.cliente, suscripcion: f.suscripcion } : null;
    },
    async gastarCreditos(negocioId: string, n: number) {
      const f = filas.get(negocioId);
      if (!f || f.plan === 'gratis' || pruebaVencida(f, ahora()) || n <= 0) return false;
      const t = topeCreditos(f.plan, f.estado, f.creditosExtra);
      if (f.creditosUsados + n > t.incluidos + t.extra) return false;
      f.creditosUsados += n;
      return true;
    },
    async agregarPaquete(negocioId: string, { clave, creditos }: { clave: string; creditos: number }) {
      const k = `paquete:${clave}`;
      if (procesado.has(k)) return 'repetido' as const;
      const f = filas.get(negocioId);
      if (!f || f.plan === 'gratis' || f.estado === 'prueba') throw new FalloApi('PROHIBIDO', { mensaje: 'Los créditos extra son para planes de paga.' });
      procesado.add(k);
      f.creditosExtra += creditos;
      return 'agregado' as const;
    },
    async reiniciarMes({ eventoId, suscripcion }: { eventoId: string; suscripcion: string }) {
      const clave = `evento:${eventoId}`;
      if (procesado.has(clave)) return 'repetido' as const;
      procesado.add(clave);
      const e = porSuscripcion(suscripcion);
      if (!e) return 'sin_cambio' as const;
      if (e[1].plan === 'gratis') return 'sin_cambio' as const;
      Object.assign(e[1], { estado: 'activa', pruebaHasta: null, creditosUsados: 0, creditosExtra: 0, mensajesUsados: 0 });
      return 'reiniciado' as const;
    },
  };
  return memoria;
}

/**
 * Con la base (0801 + 0803). `leer`, `datosCobro`, `gastarCreditos` y `agregarPaquete` van con la sesión del dueño (RLS +
 * funciones amarradas a app.negocio_id: pedir por otro negocio falla). Lo que viene de Stripe va por app_stripe.
 */
export function almacenNeon(c: Context<Entorno>): AlmacenPlan {
  /** Una consulta como app_stripe (sin sesión). La cadena es otra: app_clientes NO puede activar planes. */
  const comoStripe = async <T>(q: (sql: SqlTx) => ReturnType<ConstruirConsultas>[number]): Promise<T> => {
    const fuente = c.get('sqlStripe') ?? c.env.DATABASE_URL_STRIPE;
    if (!fuente) throw new FalloApi('INTERNO', { causa: 'Falta DATABASE_URL_STRIPE' });
    const [[f]] = (await clienteSql(fuente).transaction((tx) => [q(tx)])) as [[{ r: T }]];
    return f.r;
  };
  /** Una consulta con la sesión del dueño; el negocio pedido debe ser el de la sesión (la base lo revisa otra vez). */
  const comoDueno = async <T>(negocioId: string, q: (sql: SqlTx) => ReturnType<ConstruirConsultas>[number]): Promise<T> => {
    if (c.get('negocioId') !== negocioId) throw new FalloApi('PROHIBIDO');
    const [[f]] = (await porNegocio(c, (sql) => [q(sql)])) as [[{ r: T }]];
    return f.r;
  };
  return {
    async leer() {
      const [filas] = await porNegocio(c, (sql) => [sql`select plan, estado, desde, prueba_hasta, prueba_usada_en, stripe_cliente, stripe_suscripcion, creditos_usados, creditos_extra, mensajes_usados from plan_negocio`]);
      const f = filas?.[0];
      return estadoDe(f ? {
        plan: f.plan as Plan, estado: f.estado as EstadoCobro, desde: new Date(f.desde as string).toISOString(),
        pruebaHasta: f.prueba_hasta ? new Date(f.prueba_hasta as string).toISOString() : null, pruebaUsada: f.prueba_usada_en != null,
        cliente: f.stripe_cliente as string | null, suscripcion: f.stripe_suscripcion as string | null,
        creditosUsados: Number(f.creditos_usados), creditosExtra: Number(f.creditos_extra), mensajesUsados: Number(f.mensajes_usados),
      } : undefined, new Date());
    },
    async datosCobro() {
      const [filas] = await porNegocio(c, (sql) => [sql`select stripe_cliente, stripe_suscripcion from plan_negocio where plan <> 'gratis' and not (estado = 'prueba' and (prueba_hasta is null or prueba_hasta <= now()))`]);
      const f = filas?.[0];
      return f?.stripe_cliente && f.stripe_suscripcion ? { cliente: String(f.stripe_cliente), suscripcion: String(f.stripe_suscripcion) } : null;
    },
    activar: (a) => comoStripe((sql) => sql`select stripe_activar_plan(${a.eventoId}, ${a.sesionPago}, ${a.negocioId}::uuid, ${a.plan}, ${a.cliente}, ${a.suscripcion}) as r`),
    activarPrueba: (a) => comoStripe((sql) => sql`select stripe_activar_prueba(${a.eventoId}, ${a.sesionPago}, ${a.negocioId}::uuid, ${a.cliente}, ${a.suscripcion}, ${a.hasta.toISOString()}::timestamptz) as r`),
    bajarAGratis: ({ eventoId, suscripcion }) => comoStripe((sql) => sql`select stripe_bajar_plan(${eventoId}, ${suscripcion}) as r`),
    reiniciarMes: ({ eventoId, suscripcion }) => comoStripe((sql) => sql`select stripe_reiniciar_mes(${eventoId}, ${suscripcion}) as r`),
    gastarCreditos: (negocioId, n) => comoDueno(negocioId, (sql) => sql`select plan_gastar_creditos(${negocioId}::uuid, ${n}::int) as r`),
    agregarPaquete: (negocioId, { clave, creditos }) => comoDueno(negocioId, (sql) => sql`select plan_agregar_paquete(${negocioId}::uuid, ${clave}, ${creditos}::int) as r`),
  };
}
