/**
 * T-031 · La dirección del navegador dice qué escena está en el escenario: /citas/semana, /ventas/dia…
 * "/" = reposo (orbe grande al centro, sin escena). Atrás / adelante del navegador funcionan.
 */
import { useCallback, useEffect, useState } from 'react';
import { ID_ESCENAS, type IdEscena } from './secciones';
import { PREFIJO, sinPrefijo } from './demo';

export const ESCENA_INICIO: IdEscena = 'hoy.resumen';

/** null = reposo. */
export const rutaDe = (e: IdEscena | null) => (e === null ? PREFIJO || '/' : PREFIJO + '/' + e.replace('.', '/'));

export function escenaDe(path: string): IdEscena | null {
  const p = sinPrefijo(path).replace(/^\/+|\/+$/g, '');
  if (!p) return null;
  const id = p.replace('/', '.');
  if ((ID_ESCENAS as readonly string[]).includes(id)) return id as IdEscena;
  // "/citas" sola → la primera escena de esa sección
  return ID_ESCENAS.find((x) => x.startsWith(p + '.')) ?? null;
}

export function useRuta() {
  const [escena, setEscena] = useState<IdEscena | null>(() => escenaDe(location.pathname));
  useEffect(() => {
    const f = () => setEscena(escenaDe(location.pathname));
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);
  const ir = useCallback((e: IdEscena | null) => {
    const r = rutaDe(e);
    if (r !== location.pathname) history.pushState(null, '', r + location.search);
    setEscena(e);
  }, []);
  return { escena, ir };
}
