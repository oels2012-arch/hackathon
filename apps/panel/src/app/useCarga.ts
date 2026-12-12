import { useEffect, useState } from 'react';

/** Carga asíncrona simple con estado. `clave` cambia → vuelve a cargar. */
export function useCarga<T>(cargar: () => Promise<T>, clave: unknown[]): { datos: T | null; error: boolean } {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true;
    setError(false);
    cargar().then((d) => vivo && setDatos(d), () => vivo && setError(true));
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, clave);
  return { datos, error };
}
