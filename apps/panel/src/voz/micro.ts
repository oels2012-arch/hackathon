/**
 * T-043 · Cómo está MI micrófono (el del dueño), para que el orbe lo pinte:
 *   'apagado'    = no hay plática abierta (el orbe se ve normal)
 *   'abierto'    = me escucha (o me va a escuchar en cuanto termine de hablar): partículas "prendidas"
 *   'silenciado' = la plática sigue pero mi micrófono está en mute: partículas tenues
 * Un solo micrófono en el panel → un solo valor. useAsistente (/pro) y useCerebro (/gratis) lo escriben;
 * el orbe lo lee con useMicro() (re-render) y OrbeParticulas con leerMicro() en cada cuadro.
 */
import { useSyncExternalStore } from 'react';

export type EstadoMicro = 'apagado' | 'abierto' | 'silenciado';

let actual: EstadoMicro = 'apagado';
const oyentes = new Set<() => void>();

export function ponerMicro(e: EstadoMicro) {
  if (e === actual) return;
  actual = e;
  oyentes.forEach((o) => o());
}

export const leerMicro = (): EstadoMicro => actual;

function suscribir(o: () => void) {
  oyentes.add(o);
  return () => { oyentes.delete(o); };
}

export function useMicro(): EstadoMicro {
  return useSyncExternalStore(suscribir, leerMicro, leerMicro);
}

/**
 * Volumen con detalle: además del nivel combinado (0..1) puede decir por separado
 * cuánto se oye MI voz (entrada) y cuánto la del asistente (salida). Así el orbe usa una onda para cada quien.
 */
export type Volumen = (() => number) & { entrada?: () => number; salida?: () => number };

export function conDetalle(total: () => number, entrada: () => number, salida: () => number): Volumen {
  return Object.assign(total, { entrada, salida });
}
