import { useEffect, useState } from 'react';

export function useSinMovimiento(): boolean {
  const q = '(prefers-reduced-motion: reduce)';
  const [v, setV] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const f = () => setV(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return v;
}

/** Cuenta de 0 al valor (ritmo medio). Sin movimiento: aparece directo. */
export function useConteo(valor: number, ms = 900): number {
  const quieto = useSinMovimiento();
  const [x, setX] = useState(quieto ? valor : 0);
  useEffect(() => {
    if (quieto) { setX(valor); return; }
    let raf = 0;
    const t0 = performance.now();
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setX(valor * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [valor, ms, quieto]);
  return x;
}
