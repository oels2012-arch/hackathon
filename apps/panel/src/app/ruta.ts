import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

export const RUTAS = ['/', '/agenda', '/clientes', '/lista-espera', '/ventas', '/respuesta'] as const;
export type Ruta = (typeof RUTAS)[number];

const leer = (): Ruta => {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  return (RUTAS as readonly string[]).includes(p) ? (p as Ruta) : '/';
};

/** Cambia de pantalla con transición (View Transitions si existe). Con reduced motion, el CSS la deja en fundido. */
export function transicion(cambiar: () => void) {
  const doc = document as Document & { startViewTransition?: (f: () => void) => unknown };
  if (doc.startViewTransition) doc.startViewTransition(() => flushSync(cambiar));
  else cambiar();
}

export function useRuta() {
  const [ruta, setRuta] = useState<Ruta>(leer);
  useEffect(() => {
    const f = () => transicion(() => setRuta(leer()));
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);
  const ir = useCallback((r: Ruta, antes?: () => void) => {
    transicion(() => {
      antes?.();
      if (r !== leer()) history.pushState(null, '', r + location.search);
      setRuta(r);
    });
  }, []);
  return { ruta, ir };
}
