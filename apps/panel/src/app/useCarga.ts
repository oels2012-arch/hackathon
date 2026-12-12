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

/**
 * T-042 · Las letras del panel ya cargadas (document.fonts.ready), con tope: si tardan más de `topeMs`, se sigue.
 * El loader espera esto antes de irse, para que la letra no cambie de golpe al aparecer el panel.
 */
export function fuentesListas(topeMs = 1500): Promise<void> {
  const fuentes = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fuentes || fuentes.status === 'loaded') return Promise.resolve();
  return Promise.race([fuentes.ready.then(() => undefined, () => undefined), new Promise<void>((r) => setTimeout(r, topeMs))]);
}
