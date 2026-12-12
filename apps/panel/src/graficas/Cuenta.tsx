import { useEffect, useRef } from 'react';
import { useSinMovimiento } from './movimiento';

/**
 * T-049 · Número que cuenta SIN volver a pintar React en cada cuadro: escribe el texto directo en el nodo.
 * Curva: arranca rápido y frena (expo), como los contadores de motion graphics. Sin movimiento: el valor final.
 */
export function NumeroQueCuenta({ valor, desde = 0, retraso = 0, ms = 1100, formato, entero, paso = 1 }: {
  valor: number; desde?: number; retraso?: number; ms?: number; formato: (n: number) => string; entero?: boolean;
  /** Mientras cuenta, redondea a este paso (100 = pesos enteros si el valor viene en centavos). */
  paso?: number;
}) {
  const quieto = useSinMovimiento();
  const nodo = useRef<HTMLSpanElement>(null);
  const redondo = entero ?? Number.isInteger(valor);
  const texto = (n: number) => formato(n === valor ? n : paso > 1 ? Math.round(n / paso) * paso : redondo ? Math.round(n) : n);
  useEffect(() => {
    const el = nodo.current;
    if (!el) return;
    if (quieto) { el.textContent = texto(valor); return; }
    let raf = 0;
    el.textContent = texto(desde);
    const espera = setTimeout(() => {
      const t0 = performance.now();
      let ultimo = '';
      const paso = (t: number) => {
        const k = Math.min(1, (t - t0) / ms);
        const e = k === 1 ? 1 : 1 - Math.pow(2, -10 * k);
        const s = texto(desde + (valor - desde) * e);
        if (s !== ultimo) { el.textContent = s; ultimo = s; }
        if (k < 1) raf = requestAnimationFrame(paso);
      };
      raf = requestAnimationFrame(paso);
    }, retraso * 1000);
    return () => { clearTimeout(espera); cancelAnimationFrame(raf); };
  }, [valor, desde, retraso, ms, quieto]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={nodo}>{texto(quieto ? valor : desde)}</span>;
}

