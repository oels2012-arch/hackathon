/**
 * Ganchos de Reservas hacia otros productos. Corren en segundo plano (`enSegundoPlano`): nunca hacen esperar a
 * quien reserva o cancela (R12, R15). Log + aviso a interno (puerto AvisoInterno) + Llenahuecos
 * (`llenahuecos/flujo.ts → abrirHueco`), este en un `finally` para que corra aunque el aviso a interno falle.
 */
import type { Context } from 'hono';
import { fuenteDe, puertosDe, registrarEn, type Entorno } from '../base';
import { consultarComoNegocio } from '../base/db';
import { abrirHueco } from '../llenahuecos/flujo';

/**
 * Lo que va a interno es SOLO lo del contrato (`AvisoEvento` de shared, `.strict()`): ids, día, monto y moneda.
 * Cualquier campo de más (persona, horas, quién canceló, rastreo…) hace que el emisor real NO mande el aviso
 * (T-090: así se perdían todas las cancelaciones y los huecos llenados). El detalle completo se queda en el log.
 */
export const diaEn = (instante: Date, zona: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(instante);

/** Zona horaria del negocio (en segundo plano no hay sesión: se fija el negocio del evento). */
async function zonaDe(c: Context<Entorno>, negocioId: string): Promise<string> {
  const [[f] = []] = await consultarComoNegocio(fuenteDe(c), negocioId, (sql) => [sql`select zona_horaria from negocio where id = ${negocioId}`]);
  return String(f?.zona_horaria ?? 'America/Mexico_City');
}

export interface CitaCreadaEvento {
  cita_id: string;
  negocio_id: string;
  servicio_id: string;
  precio_centavos: number;
  /** Si ya se sabe (la ruta pública la trae); si no, se lee. */
  zona?: string;
}

/** Cita nueva (liga pública, panel o llenahuecos) → aviso `cita_creada` a interno. Día = hoy en la zona del negocio. */
export async function alCrear(c: Context<Entorno>, cita: CitaCreadaEvento): Promise<void> {
  const ahora = puertosDe(c).reloj.ahora();
  const zona = cita.zona ?? (await zonaDe(c, cita.negocio_id));
  await puertosDe(c).avisoInterno.avisar({
    tipo: 'cita_creada', negocio_id: cita.negocio_id,
    datos: {
      cita_id: cita.cita_id, servicio_id: cita.servicio_id, monto_centavos: Number(cita.precio_centavos), moneda: 'MXN',
      ocurrio_en: ahora.toISOString(), dia: diaEn(ahora, zona),
    },
  });
}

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
    const ahora = puertosDe(c).reloj.ahora();
    const dia = diaEn(ahora, await zonaDe(c, cita.negocio_id));
    await puertosDe(c).avisoInterno.avisar({
      tipo: 'cita_cancelada', negocio_id: cita.negocio_id,
      datos: { cita_id: cita.cita_id, servicio_id: cita.servicio_id, ocurrio_en: ahora.toISOString(), dia },
    });
  } finally {
    await abrirHueco(c, cita); // Llenahuecos (T-040): corre aunque falle el aviso a interno
  }
}
