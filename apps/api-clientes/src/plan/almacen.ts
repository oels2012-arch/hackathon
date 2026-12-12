/**
 * Dónde vive el plan de cada negocio. Puerto + dos implementaciones:
 * - `almacenMemoria`: HOY (y en pruebas). Ojo: en el Worker se borra cuando Cloudflare recicla la instancia.
 * - `almacenNeon`: cuando infraestructura aplique `specs/T-032/migracion-propuesta.sql` (T-033).
 *   Para encenderlo: en plan/index.ts cambiar `almacenPorDefecto` por `almacenNeon`.
 * Idempotencia: una sesión de pago o un aviso de Stripe solo cuentan UNA vez.
 */
import type { Context } from 'hono';
import { porNegocio, sinSesion, type Entorno } from '../base';
import type { Plan } from './precios';

export interface EstadoPlan { plan: Plan; desde: string | null }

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
}

export function almacenMemoria(ahora: () => Date = () => new Date()): AlmacenPlan & { activaciones: number } {
  const planes = new Map<string, EstadoPlan & { suscripcion: string | null }>();
  const procesado = new Set<string>();
  const memoria = {
    activaciones: 0,
    async leer(negocioId: string): Promise<EstadoPlan> {
      const p = planes.get(negocioId);
      return p ? { plan: p.plan, desde: p.desde } : { plan: 'gratis', desde: null };
    },
    async activar(a: Activacion): Promise<'activado' | 'repetido'> {
      const claveSesion = `sesion:${a.sesionPago}`;
      const repetido = procesado.has(claveSesion);
      procesado.add(claveSesion);
      if (a.eventoId) procesado.add(`evento:${a.eventoId}`);
      if (repetido) return 'repetido';
      planes.set(a.negocioId, { plan: a.plan, desde: ahora().toISOString(), suscripcion: a.suscripcion });
      memoria.activaciones++;
      return 'activado';
    },
    async bajarAGratis({ eventoId, suscripcion }: { eventoId: string; suscripcion: string }): Promise<'bajado' | 'repetido' | 'sin_cambio'> {
      const clave = `evento:${eventoId}`;
      if (procesado.has(clave)) return 'repetido';
      procesado.add(clave);
      for (const [id, p] of planes) {
        if (p.suscripcion === suscripcion) {
          planes.set(id, { plan: 'gratis', desde: ahora().toISOString(), suscripcion });
          return 'bajado';
        }
      }
      return 'sin_cambio';
    },
  };
  return memoria;
}

/** Con la base (requiere la migración propuesta). `leer` usa la sesión del dueño (RLS); escribir, funciones SECURITY DEFINER. */
export function almacenNeon(c: Context<Entorno>): AlmacenPlan {
  return {
    async leer() {
      const [filas] = await porNegocio(c, (sql) => [sql`select plan, desde from plan_negocio`]);
      const f = filas?.[0];
      return f ? { plan: f.plan as Plan, desde: new Date(f.desde as string).toISOString() } : { plan: 'gratis', desde: null };
    },
    async activar(a) {
      const [[f]] = await sinSesion(c, (sql) => [
        sql`select stripe_activar_plan(${a.eventoId}, ${a.sesionPago}, ${a.negocioId}::uuid, ${a.plan}, ${a.cliente}, ${a.suscripcion}) as r`,
      ]) as [[{ r: 'activado' | 'repetido' }]];
      return f.r;
    },
    async bajarAGratis({ eventoId, suscripcion }) {
      const [[f]] = await sinSesion(c, (sql) => [sql`select stripe_bajar_plan(${eventoId}, ${suscripcion}) as r`]) as [[{ r: 'bajado' | 'repetido' | 'sin_cambio' }]];
      return f.r;
    },
  };
}
