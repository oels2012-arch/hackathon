/** Estado del alta para React: el FlujoAlta (sin React) + useSyncExternalStore. */
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { crearApiAlta } from './api';
import { FlujoAlta } from './flujo';

export function useAlta() {
  const flujo = useMemo(() => new FlujoAlta(crearApiAlta()), []);
  const estado = useSyncExternalStore((f) => flujo.oir(f), () => flujo.estado);
  useEffect(() => { void flujo.iniciar(); }, [flujo]);
  return { flujo, estado };
}
