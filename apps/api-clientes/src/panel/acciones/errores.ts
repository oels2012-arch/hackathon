// T-108 · SQLSTATE de 0502 (y de Postgres) → error de la API en español. Otro error pasa tal cual (→ 500 con rastreo).
import { FalloApi } from '../../base';

type Destino = readonly [ConstructorParameters<typeof FalloApi>[0], string];

const MENSAJES: Record<string, Destino> = {
  MV404: ['NO_ENCONTRADO', 'Esa cita no existe.'],
  MV409: ['CONFLICTO', 'Esa cita ya no se puede mover (está cancelada, ya se marcó o ya empezó).'],
  MV001: ['DATOS_INVALIDOS', 'La cita ya está a esa hora con esa persona.'],
  RS002: ['DATOS_INVALIDOS', 'Esa persona no hace ese servicio.'],
  RS003: ['DATOS_INVALIDOS', 'Esa hora está fuera del horario.'],
  RS004: ['DATOS_INVALIDOS', 'Esa hora ya pasó. Elige otra.'],
  RS409: ['CONFLICTO', 'Esa hora ya se ocupó. Elige otra.'],
  LG404: ['NO_ENCONTRADO', 'Esa silla no existe o está apagada.'],
  LG409: ['CONFLICTO', 'Esa silla ya está ocupada a esa hora.'],
  VT400: ['DATOS_INVALIDOS', 'El monto tiene que ser mayor a cero y de hasta $50,000.'],
  VT404: ['NO_ENCONTRADO', 'Esa cita no existe.'],
  VT409: ['CONFLICTO', 'Esa cita está cancelada; no se le puede cobrar.'],
  VT410: ['CONFLICTO', 'Esa cita todavía no empieza.'],
  VT411: ['CONFLICTO', 'Esa cita ya tiene su venta registrada.'],
  VT40C: ['NO_ENCONTRADO', 'Ese cliente no es de tu negocio.'],
  VT40P: ['NO_ENCONTRADO', 'Esa persona no es de tu negocio.'],
  VT40S: ['NO_ENCONTRADO', 'Ese servicio no es de tu negocio.'],
};

export function errorDeAccion(e: unknown, extra: Record<string, Destino> = {}): unknown {
  const code = (e as { code?: unknown } | null)?.code;
  const m = typeof code === 'string' ? (extra[code] ?? MENSAJES[code]) : undefined;
  return m ? new FalloApi(m[0], { mensaje: m[1] }) : e;
}
