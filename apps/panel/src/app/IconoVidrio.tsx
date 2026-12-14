/**
 * Íconos de vidrio del manual de marca (design-system/brand-id.html, 14 dic).
 * Receta: atrás una forma de color · adelante una forma de vidrio que la deja ver borrosa · un solo dibujo blanco.
 * Cada ícono lleva un color, nunca dos. El color sale de los tokens (--icono-<sección>), nunca suelto.
 */
import { useId, type CSSProperties, type ReactNode } from 'react';

const rr = (x: number, y: number, w: number, h: number, r: number, g = 0) => (
  <rect x={x} y={y} width={w} height={h} rx={r} transform={g ? `rotate(${g} ${x + w / 2} ${y + h / 2})` : undefined} />
);
const ci = (x: number, y: number, r: number) => <circle cx={x} cy={y} r={r} />;
const ln = (d: string) => <path className="gi-ln" d={d} />;

interface Dibujo { atras: ReactNode; frente: ReactNode; trazo: ReactNode; color: string }

/* Mismas formas que el manual; "equipo" y "config" se arman con la misma receta. */
const DIBUJOS = {
  hoy: { color: '--icono-hoy', atras: ci(76, 44, 28), frente: ci(50, 68, 33), trazo: ln('M35 68l11 11 20-22') },
  citas: { color: '--icono-citas', atras: rr(42, 16, 58, 58, 16, 12), frente: rr(20, 36, 70, 68, 19), trazo: ln('M41 44v9M69 44v9M33 66h44') },
  clientes: {
    color: '--icono-clientes',
    atras: <path d="M24 102c0-20 16-34 36-34s36 14 36 34a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6z" />,
    frente: ci(60, 46, 27),
    trazo: <><ellipse cx="51" cy="47" rx="3.8" ry="5.4" transform="rotate(-12 51 47)" /><ellipse cx="68" cy="44" rx="4.8" ry="6.4" transform="rotate(-8 68 44)" /></>,
  },
  ventas: { color: '--icono-ventas', atras: rr(70, 16, 28, 80, 11), frente: rr(18, 44, 64, 58, 17), trazo: ln('M36 88v-8M50 88v-18M64 88v-28') },
  equipo: {
    color: '--icono-equipo',
    atras: <>{ci(88, 34, 17)}<path d="M18 104c0-18 18-30 42-30s42 12 42 30a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6z" /></>,
    frente: ci(52, 48, 26),
    trazo: <><ellipse cx="44" cy="49" rx="3.8" ry="5.4" transform="rotate(-12 44 49)" /><ellipse cx="60" cy="46" rx="4.6" ry="6.2" transform="rotate(-8 60 46)" /></>,
  },
  config: { color: '--icono-config', atras: rr(48, 14, 52, 52, 16, -12), frente: ci(54, 66, 38), trazo: <>{ln('M34 56h40M34 76h40')}{ci(46, 56, 6)}{ci(64, 76, 6)}</> },
  reloj: { color: '--icono-historico', atras: rr(40, 14, 60, 60, 18, -14), frente: rr(24, 34, 70, 70, 24), trazo: ln('M59 55v16l11 7') },
} satisfies Record<string, Dibujo>;

export type NombreVidrio = keyof typeof DIBUJOS;
export const esVidrio = (n: string): n is NombreVidrio => n in DIBUJOS;

export function IconoVidrio({ nombre, className = '' }: { nombre: NombreVidrio; className?: string }) {
  const d: Dibujo = DIBUJOS[nombre];
  // Ids únicos por ícono (la máscara y el desenfoque se nombran por id)
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className={`gi ${className}`} viewBox="0 0 120 120" style={{ '--c': `var(${d.color})` } as CSSProperties} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`gc${id}`}>{d.frente}</clipPath>
        <filter id={`gf${id}`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4" /></filter>
        <linearGradient id={`gg${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="gi-brillo-1" />
          <stop offset="1" className="gi-brillo-2" />
        </linearGradient>
      </defs>
      <g className="gi-b gi-a">{d.atras}</g>
      <g className="gi-t">{d.frente}</g>
      <g className="gi-v" clipPath={`url(#gc${id})`}><g className="gi-b gi-a" filter={`url(#gf${id})`}>{d.atras}</g></g>
      <g className="gi-o">{d.frente}</g>
      <g className="gi-borde" stroke={`url(#gg${id})`}>{d.frente}</g>
      <g className="gi-g">{d.trazo}</g>
    </svg>
  );
}
