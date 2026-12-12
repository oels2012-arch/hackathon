/**
 * T-031 · La dirección del navegador dice qué escena está en el escenario: /citas/semana, /ventas/dia…
 * "/" = Hoy · Resumen. Atrás / adelante del navegador funcionan.
 */
import { useCallback, useEffect, useState } from 'react';
import { ID_ESCENAS, type IdEscena } from './secciones';

export const ESCENA_INICIO: IdEscena = 'hoy.resumen';

export const rutaDe = (e: IdEscena) => (e === ESCENA_INICIO ? '/' : '/' + e.replace('.', '/'));

export function escenaDe(path: string): IdEscena {
  const p = path.replace(/^\/+|\/+$/g, '');
  if (!p) return ESCENA_INICIO;
  const id = p.replace('/', '.');
  if ((ID_ESCENAS as readonly string[]).includes(id)) return id as IdEscena;
  // "/citas" sola → la primera escena de esa sección
  return ID_ESCENAS.find((x) => x.startsWith(p + '.')) ?? ESCENA_INICIO;
}

export function useRuta() {
  const [escena, setEscena] = useState<IdEscena>(() => escenaDe(location.pathname));
  useEffect(() => {
    const f = () => setEscena(escenaDe(location.pathname));
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);
  const ir = useCallback((e: IdEscena) => {
    const r = rutaDe(e);
    if (r !== location.pathname) history.pushState(null, '', r + location.search);
    setEscena(e);
  }, []);
  return { escena, ir };
}
