/**
 * Ganchos de Reservas hacia otros productos. Corren en segundo plano (`enSegundoPlano`): nunca hacen esperar a
 * quien reserva o cancela (R12, R15). Hoy: log + aviso a interno (puerto AvisoInterno).
 * FASE 2: aquí se engancha el Llenahuecos (`llenahuecos/flujo.ts` → alCancelar), en un `finally` para que
 * corra aunque el aviso a interno falle.
 */
import type { Context } from 'hono';
import { puertosDe, registrarEn, type Entorno } from '../base';

export interface CitaCanceladaEvento {
  cita_id: string;
  negocio_id: string;
  persona_id: string;
  servicio_id: string;
  /** ISO UTC. */
  inicio: string;
  fin: string;
  cancelada_por: 'cliente' | 'dueno';
}

export async function alCancelar(c: Context<Entorno>, cita: CitaCanceladaEvento): Promise<void> {
  registrarEn(c, 'info', 'cita_cancelada', { ...cita });
  const { negocio_id, ...datos } = cita;
  await puertosDe(c).avisoInterno.avisar({ tipo: 'cita_cancelada', negocio_id, datos: { ...datos, rastreo: c.get('rastreo') } });
}
