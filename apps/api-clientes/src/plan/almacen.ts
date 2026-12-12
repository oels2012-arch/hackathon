/**
 * Dónde vive el plan de cada negocio (y sus créditos de IA). Puerto + dos implementaciones:
 * - `almacenMemoria`: HOY (y en pruebas). Ojo: en el Worker se borra cuando Cloudflare recicla la instancia.
 * - `almacenNeon`: cuando infraestructura aplique `specs/T-032/migracion-propuesta.sql` (T-033).
 *   Para encenderlo: en plan/index.ts cambiar `almacenPorDefecto` por `almacenNeon`.
 * Idempotencia: una sesión de pago, un aviso de Stripe o un paquete extra solo cuentan UNA vez.
 * Tope de gasto: los créditos de IA no pasan del tope (incluidos + extra). Al llegar, lo de IA se pausa; lo gratis sigue.
 */
import type { Context } from 'hono';
import { porNegocio, sinSesion, type ConstruirConsultas, type Entorno, type SqlTx } from '../base';
import { CREDITOS_INCLUIDOS, MENSAJES_INCLUIDOS, type Plan } from './precios';

export interface Creditos { incluidos: number; extra: number; usados: number; restantes: number; pausado: boolean }
export interface EstadoPlan {
  plan: Plan;
  desde: string | null;
  /** Créditos de IA del mes (null en Gratis). */
  creditos: Creditos | null;
  /** Mensajes de la Recepcionista del mes (null si no la tiene). */
  mensajes: { incluidos: number; usados: number } | null;
}

export interface Activacion {
  negocioId: string;
  plan: Exclude<Plan, 'gratis'>;
  sesionPago: string;
  eventoId: string | null;
  cliente: string | null;
  suscripcion: string | null;
}

export interface AlmacenPlan {
  leer(negocioId: string): Promise<EstadoPlan>;
  activar(a: Activacion): Promise<'activado' | 'repetido'>;
  bajarAGratis(p: { eventoId: string; suscripcion: string }): Promise<'bajado' | 'repetido' | 'sin_cambio'>;
  /** Cliente y suscripción de Stripe (para sumar a la factura). null si no paga. */
  datosCobro(negocioId: string): Promise<{ cliente: string; suscripcion: string } | null>;
  /** Gasta créditos de IA. false = no alcanza (tope) o es Gratis: lo de IA queda en pausa. */
  gastarCreditos(negocioId: string, n: number): Promise<boolean>;
  /** Suma un paquete extra al tope. `clave` única por compra (no se suma dos veces). */
  agregarPaquete(negocioId: string, p: { clave: string; creditos: number }): Promise<'agregado' | 'repetido'>;
  /** Nuevo mes de la suscripción (factura pagada): créditos y mensajes vuelven a cero. */
  reiniciarMes(p: { eventoId: string; suscripcion: string }): Promise<'reiniciado' | 'repetido' | 'sin_cambio'>;
}

interface Fila {
  plan: Plan; desde: string | null; cliente: string | null; suscripcion: string | null;
  creditosUsados: number; creditosExtra: number; mensajesUsados: number;
}

export function estadoDe(f: Fila | undefined): EstadoPlan {
  if (!f || f.plan === 'gratis') return { plan: 'gratis', desde: f?.desde ?? null, creditos: null, mensajes: null };
  const tope = CREDITOS_INCLUIDOS + f.creditosExtra;
  const restantes = Math.max(0, tope - f.creditosUsados);
  return {
    plan: f.plan,
    desde: f.desde,
    creditos: { incluidos: CREDITOS_INCLUIDOS, extra: f.creditosExtra, usados: f.creditosUsados, restantes, pausado: restantes === 0 },
    mensajes: f.plan === 'pro_recepcionista' ? { incluidos: MENSAJES_INCLUIDOS, usados: f.mensajesUsados } : null,
  };
}

export function almacenMemoria(ahora: () => Date = () => new Date()): AlmacenPlan & { activaciones: number; filas: Map<string, Fila> } {
  const filas = new Map<string, Fila>();
  const procesado = new Set<string>();
  const porSuscripcion = (s: string) => [...filas.entries()].find(([, f]) => f.suscripcion === s);
  const memoria = {
    activaciones: 0,
    filas,
    async leer(negocioId: string) { return estadoDe(filas.get(negocioId)); },
    async activar(a: Activacion): Promise<'activado' | 'repetido'> {
      const claveSesion = `sesion:${a.sesionPago}`;
      const repetido = procesado.has(claveSesion);
      procesado.add(claveSesion);
      if (a.eventoId) procesado.add(`evento:${a.eventoId}`);
      if (repetido) return 'repetido';
      const antes = filas.get(a.negocioId);
      filas.set(a.negocioId, {
        plan: a.plan, desde: ahora().toISOString(), cliente: a.cliente, suscripcion: a.suscripcion,
        creditosUsados: antes?.creditosUsados ?? 0, creditosExtra: antes?.creditosExtra ?? 0, mensajesUsados: antes?.mensajesUsados ?? 0,
      });
      memoria.activaciones++;
      return 'activado';
    },
    async bajarAGratis({ eventoId, suscripcion }: { eventoId: string; suscripcion: string }) {
      const clave = `evento:${eventoId}`;
      if (procesado.has(clave)) return 'repetido' as const;
      procesado.add(clave);
      const e = porSuscripcion(suscripcion);
      if (!e) return 'sin_cambio' as const;
      filas.set(e[0], { ...e[1], plan: 'gratis', desde: ahora().toISOString() });
      return 'bajado' as const;
    },
    async datosCobro(negocioId: string) {
      const f = filas.get(negocioId);
      return f && f.plan !== 'gratis' && f.cliente && f.suscripcion ? { cliente: f.cliente, suscripcion: f.suscripcion } : null;
    },
    async gastarCreditos(negocioId: string, n: number) {
      const f = filas.get(negocioId);
      if (!f || f.plan === 'gratis' || n <= 0) return false;
      if (f.creditosUsados + n > CREDITOS_INCLUIDOS + f.creditosExtra) return false;
      f.creditosUsados += n;
      return true;
    },
    async agregarPaquete(negocioId: string, { clave, creditos }: { clave: string; creditos: number }) {
      const k = `paquete:${clave}`;
      if (procesado.has(k)) return 'repetido' as const;
      const f = filas.get(negocioId);
      if (!f) throw new Error('sin plan');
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
      Object.assign(e[1], { creditosUsados: 0, creditosExtra: 0, mensajesUsados: 0 });
      return 'reiniciado' as const;
    },
  };
  return memoria;
}

/** Con la base (requiere la migración propuesta). `leer` usa la sesión del dueño (RLS); escribir, funciones SECURITY DEFINER. */
export function almacenNeon(c: Context<Entorno>): AlmacenPlan {
  const una = async <T>(q: (sql: SqlTx) => ReturnType<ConstruirConsultas>[number]): Promise<T> => {
    const [[f]] = (await sinSesion(c, (sql) => [q(sql)])) as [[{ r: T }]];
    return f.r;
  };
  return {
    async leer() {
      const [filas] = await porNegocio(c, (sql) => [sql`select plan, desde, stripe_cliente, stripe_suscripcion, creditos_usados, creditos_extra, mensajes_usados from plan_negocio`]);
      const f = filas?.[0];
      return estadoDe(f ? {
        plan: f.plan as Plan, desde: new Date(f.desde as string).toISOString(), cliente: f.stripe_cliente as string | null,
        suscripcion: f.stripe_suscripcion as string | null, creditosUsados: Number(f.creditos_usados), creditosExtra: Number(f.creditos_extra),
        mensajesUsados: Number(f.mensajes_usados),
      } : undefined);
    },
    async datosCobro() {
      const [filas] = await porNegocio(c, (sql) => [sql`select stripe_cliente, stripe_suscripcion from plan_negocio where plan <> 'gratis'`]);
      const f = filas?.[0];
      return f?.stripe_cliente && f.stripe_suscripcion ? { cliente: String(f.stripe_cliente), suscripcion: String(f.stripe_suscripcion) } : null;
    },
    activar: (a) => una((sql) => sql`select stripe_activar_plan(${a.eventoId}, ${a.sesionPago}, ${a.negocioId}::uuid, ${a.plan}, ${a.cliente}, ${a.suscripcion}) as r`),
    bajarAGratis: ({ eventoId, suscripcion }) => una((sql) => sql`select stripe_bajar_plan(${eventoId}, ${suscripcion}) as r`),
    gastarCreditos: (negocioId, n) => una((sql) => sql`select plan_gastar_creditos(${negocioId}::uuid, ${n}) as r`),
    agregarPaquete: (negocioId, { clave, creditos }) => una((sql) => sql`select plan_agregar_paquete(${negocioId}::uuid, ${clave}, ${creditos}) as r`),
    reiniciarMes: ({ eventoId, suscripcion }) => una((sql) => sql`select stripe_reiniciar_mes(${eventoId}, ${suscripcion}) as r`),
  };
}
