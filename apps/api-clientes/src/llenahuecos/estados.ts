// Máquinas de estado de llenahuecos (oferta y hueco). Puras, sin BD.
// En la BD el cambio se hace con `UPDATE … WHERE estado = <esperado>` para que dos clics no avancen dos veces.

export type EstadoOferta =
  | 'propuesta' | 'enviada' | 'aceptada' | 'rechazada' | 'vencida' | 'perdida' | 'saltada' | 'descartada';
export type EventoOferta = 'avisar' | 'otro' | 'dejar_libre' | 'acepta' | 'rechaza' | 'vence' | 'hora_ocupada';

export type EstadoHueco = 'buscando' | 'con_candidatos' | 'sin_candidatos' | 'lleno' | 'cerrado';
export type EventoHueco = 'hay_candidatos' | 'sin_candidatos' | 'llenar' | 'cerrar';

export class ErrorTransicion extends Error {
  readonly codigo = 'transicion_invalida' as const;
  constructor(readonly estado: string, readonly evento: string) {
    super(`No se puede "${evento}" cuando está en "${estado}".`);
    this.name = 'ErrorTransicion';
  }
}

export const TRANSICIONES: Record<EstadoOferta, Partial<Record<EventoOferta, EstadoOferta>>> = {
  propuesta: { avisar: 'enviada', otro: 'saltada', dejar_libre: 'descartada', vence: 'vencida' },
  enviada: { acepta: 'aceptada', rechaza: 'rechazada', vence: 'vencida', hora_ocupada: 'perdida' },
  aceptada: {},
  rechazada: {},
  vencida: {},
  perdida: {},
  saltada: {},
  descartada: {},
};

export const TRANSICIONES_HUECO: Record<EstadoHueco, Partial<Record<EventoHueco, EstadoHueco>>> = {
  buscando: { hay_candidatos: 'con_candidatos', sin_candidatos: 'sin_candidatos' },
  con_candidatos: { llenar: 'lleno', cerrar: 'cerrado', sin_candidatos: 'sin_candidatos' },
  sin_candidatos: {},
  lleno: {},
  cerrado: {},
};

function paso<E extends string, V extends string>(
  tabla: Record<string, Partial<Record<string, string>>>, estado: E, evento: V,
): string {
  const siguiente = Object.prototype.hasOwnProperty.call(tabla, estado)
    ? tabla[estado]?.[evento]
    : undefined;
  if (!siguiente || !Object.prototype.hasOwnProperty.call(tabla[estado], evento)) {
    throw new ErrorTransicion(estado, evento);
  }
  return siguiente;
}

/** Nuevo estado de la oferta, o lanza `ErrorTransicion` (código `transicion_invalida`). */
export function mover(estado: EstadoOferta, evento: EventoOferta): EstadoOferta {
  return paso(TRANSICIONES, estado, evento) as EstadoOferta;
}

export function moverHueco(estado: EstadoHueco, evento: EventoHueco): EstadoHueco {
  return paso(TRANSICIONES_HUECO, estado, evento) as EstadoHueco;
}
