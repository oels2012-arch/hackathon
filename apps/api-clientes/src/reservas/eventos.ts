/**
 * Ganchos de Reservas hacia otros productos. Corren en segundo plano (`enSegundoPlano`): nunca hacen esperar a
 * quien reserva o cancela (R12, R15). Log + aviso a interno (puerto AvisoInterno) + Llenahuecos
 * (`llenahuecos/flujo.ts → abrirHueco`), este en un `finally` para que corra aunque el aviso a interno falle.
 */
import type { Context } from 'hono';
import { puertosDe, registrarEn, type Entorno } from '../base';
import { abrirHueco } from '../llenahuecos/flujo';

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
  try {
    registrarEn(c, 'info', 'cita_cancelada', { ...cita });
    const { negocio_id, ...datos } = cita;
    await puertosDe(c).avisoInterno.avisar({ tipo: 'cita_cancelada', negocio_id, datos: { ...datos, rastreo: c.get('rastreo') } });
  } finally {
    await abrirHueco(c, cita); // Llenahuecos (T-040): corre aunque falle el aviso a interno
  }
}
