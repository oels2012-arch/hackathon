// Máquina de estados del alta (R4, R7, R8). Pura, sin BD.
// En la BD el cambio se hace con `UPDATE alta … WHERE version = <la leída>` (R9); aquí solo se decide si es válido.
import { PASOS_ALTA, type PasoAlta } from './tipos';

export type EventoAlta =
  | { tipo: 'avanzar' }
  | { tipo: 'saltar' }
  | { tipo: 'publicar' }
  | { tipo: 'volver'; paso: PasoAlta };

export class ErrorTransicionAlta extends Error {
  readonly codigo = 'transicion_invalida' as const;
  constructor(readonly paso: PasoAlta, readonly evento: EventoAlta) {
    const que = evento.tipo === 'volver' ? `volver a "${evento.paso}"` : `"${evento.tipo}"`;
    super(`No se puede ${que} desde el paso "${paso}".`);
    this.name = 'ErrorTransicionAlta';
  }
}

/** Lo permitido además de "volver" (que se calcula: solo a un paso anterior, nunca desde publicado). */
export const TRANSICIONES: Record<PasoAlta, Partial<Record<'avanzar' | 'saltar' | 'publicar', PasoAlta>>> = {
  negocio: { avanzar: 'equipo' },
  equipo: { avanzar: 'servicios' },
  servicios: { avanzar: 'horarios' },
  horarios: { avanzar: 'clientes' },
  clientes: { avanzar: 'revision', saltar: 'revision' },
  revision: { publicar: 'publicado' },
  publicado: {},
};

export const indicePaso = (p: PasoAlta): number => PASOS_ALTA.indexOf(p);

export function mover(paso: PasoAlta, evento: EventoAlta): PasoAlta {
  if (evento.tipo === 'volver') {
    if (paso === 'publicado' || indicePaso(evento.paso) >= indicePaso(paso)) throw new ErrorTransicionAlta(paso, evento);
    return evento.paso;
  }
  const destino = TRANSICIONES[paso][evento.tipo];
  if (!destino) throw new ErrorTransicionAlta(paso, evento);
  return destino;
}
