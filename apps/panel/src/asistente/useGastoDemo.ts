/**
 * Estado del tope de gasto de la demo Pro: pregunta a la API cada 30 s (y después de cada respuesta)
 * y junta lo que mide el navegador. `activo=false` (fuera de /pro) no hace nada.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { combinar, guardarLocal, leerLocal, pedirGastoServidor, type Gasto, type GastoLocal, type GastoServidor } from './gastoDemo';

const CADA_MS = 30_000;

export function useGastoDemo(activo: boolean) {
  const [servidor, setServidor] = useState<GastoServidor | null>(null);
  const [local, setLocal] = useState<GastoLocal>(() => (activo ? leerLocal() : { vozSegundos: 0, respuestas: 0 }));
  const localRef = useRef(local);
  localRef.current = local;

  const refrescar = useCallback(async () => {
    if (!activo) return;
    setServidor(await pedirGastoServidor());
  }, [activo]);

  useEffect(() => {
    if (!activo) return;
    void refrescar();
    const t = setInterval(() => void refrescar(), CADA_MS);
    return () => clearInterval(t);
  }, [activo, refrescar]);

  const sumar = useCallback((cambio: Partial<GastoLocal>) => {
    if (!activo) return;
    const n = { vozSegundos: localRef.current.vozSegundos + (cambio.vozSegundos ?? 0), respuestas: localRef.current.respuestas + (cambio.respuestas ?? 0) };
    localRef.current = n;
    setLocal(n);
    guardarLocal(n);
  }, [activo]);

  const gasto: Gasto = combinar(servidor, local);
  return { gasto, sumar, refrescar };
}
