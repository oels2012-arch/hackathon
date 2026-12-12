/**
 * T-031 · Cambio de sección = cambio de toma: un barrido del color de la sección cruza la pantalla
 * mientras el escenario entra con zoom. Con "reducir movimiento" no hay barrido (el escenario solo funde).
 */
import { useEffect, useRef, useState } from 'react';
import type { IdSeccion } from './secciones';

export function Barrido({ seccion }: { seccion: IdSeccion }) {
  const [barrido, setBarrido] = useState<{ n: number; seccion: IdSeccion } | null>(null);
  const previa = useRef(seccion);

  useEffect(() => {
    if (previa.current === seccion) return;
    previa.current = seccion;
    setBarrido((c) => ({ n: (c?.n ?? 0) + 1, seccion }));
  }, [seccion]);

  if (!barrido) return null;
  return <div key={barrido.n} className="barrido" data-seccion={barrido.seccion} aria-hidden="true" onAnimationEnd={() => setBarrido(null)} />;
}
