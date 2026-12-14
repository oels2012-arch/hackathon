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
  /* 14 dic · Opciones de Configuración y escenas de Citas: misma receta (atrás color · vidrio · dibujo blanco) */
  negocio: { color: '--icono-negocio', atras: rr(58, 14, 44, 44, 14, 10), frente: rr(18, 42, 72, 62, 18), trazo: ln('M31 60q7.5 8 15 0q7.5 8 15 0q7.5 8 15 0M47 94V80h14v14') },
  servicios: { color: '--icono-servicios', atras: ci(84, 36, 22), frente: rr(27, 40, 56, 56, 16, 45), trazo: <>{ci(55, 47, 6)}{ln('M43 70h24M47 82h16')}</> },
  reservas: { color: '--icono-reservas', atras: rr(56, 14, 46, 46, 16, -12), frente: ci(52, 68, 36), trazo: ln('M45 75l14-14M42 66l-5 5a8 8 0 0 0 11 11l5-5M62 70l5-5a8 8 0 0 0-11-11l-5 5') },
  alma: {
    color: '--icono-alma', atras: ci(82, 38, 24), frente: ci(54, 66, 38),
    trazo: <><ellipse cx="44" cy="60" rx="4" ry="5.6" /><ellipse cx="64" cy="60" rx="4" ry="5.6" />{ln('M42 77q12 10 24 0')}</>,
  },
  conexiones: { color: '--icono-conexiones', atras: rr(60, 62, 42, 42, 14, 12), frente: rr(18, 22, 72, 72, 22), trazo: ln('M44 40v12M64 40v12M38 56h32v4a16 16 0 0 1-32 0zM54 76v8') },
  plan: { color: '--icono-plan', atras: ci(84, 34, 22), frente: <path d="M54 24L65.8 49.8L94 53L73 72.2L78.7 100L54 86L29.3 100L35 72.2L14 53L42.2 49.8Z" />, trazo: ln('M54 60v12M48 66h12') },
  agendar: { color: '--icono-citas', atras: rr(42, 16, 58, 58, 16, 12), frente: rr(20, 36, 70, 68, 19), trazo: ln('M41 44v9M69 44v9M40 78l10 10 20-20') },
  cancelar: { color: '--icono-cancelar', atras: rr(42, 16, 58, 58, 16, 12), frente: rr(20, 36, 70, 68, 19), trazo: ln('M41 44v9M69 44v9M45 68l20 20M65 68L45 88') },
  espera: { color: '--icono-espera', atras: ci(82, 38, 24), frente: rr(24, 30, 64, 76, 22), trazo: ln('M42 46h28M42 90h28M45 48c0 12 22 12 22 20s-22 8-22 20M67 48c0 12-22 12-22 20s22 8 22 20') },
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
