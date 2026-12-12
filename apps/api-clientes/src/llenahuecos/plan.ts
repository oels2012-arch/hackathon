/**
 * T-111 · ¿El negocio tiene la lista de espera automática? (PRODUCT.md "Cómo gana dinero": Pro, Negocio y Prueba Pro
 * sí; Gratis no). Lee `plan_negocio` (0801) con el negocio fijado (RLS: solo ve SU fila). Funciona sin sesión
 * (la cancelación corre en segundo plano o por liga pública), por eso no usa plan/almacen.ts (`porNegocio`).
 * Sin fila = Gratis. Si no se puede leer: Gratis + log (sin datos personales); nunca rompe la cancelación.
 */
import type { Context } from 'hono';
import { fuenteDe, registrarEn, type Entorno } from '../base';
import { consultarComoNegocio } from '../base/db';
import { pruebaVencida } from '../plan/almacen';

/** Todo plan que no sea Gratis trae la lista automática (igual que 0801: `plan <> 'gratis'` = de paga). */
export const tieneListaAutomatica = (plan: unknown): boolean => typeof plan === 'string' && plan !== '' && plan !== 'gratis';

export interface PlanLista {
  automatica: boolean;
  /** Desde cuándo está en ese plan (ISO). null = sin fila o ilegible. */
  desde: string | null;
}

export async function leerPlanLista(c: Context<Entorno>, negocioId: string): Promise<PlanLista> {
  try {
    const [[f] = []] = await consultarComoNegocio(fuenteDe(c), negocioId, (sql) => [sql`select plan, estado, prueba_hasta, desde from plan_negocio`]);
    // Misma regla que plan/almacen.ts (0804): una prueba vencida sin cobro cuenta como Gratis.
    const vencida = !!f && pruebaVencida({ estado: f.estado as never, pruebaHasta: f.prueba_hasta ? new Date(f.prueba_hasta as string).toISOString() : null }, new Date());
    return { automatica: !vencida && tieneListaAutomatica(f?.plan), desde: f?.desde ? new Date(f.desde as string).toISOString() : null };
  } catch (e) {
    const codigo = (e as { code?: unknown } | null)?.code;
    registrarEn(c, 'aviso', 'llenahuecos_plan_ilegible', { negocio_id: negocioId, codigo: typeof codigo === 'string' ? codigo : null });
    return { automatica: false, desde: null };
  }
}
