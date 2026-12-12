/**
 * T-048 · Logo reveal de ¡YAKéDO!, AUTOCONTENIDO (este archivo + logoReveal.css; no depende de nada más del panel).
 * Se puede llevar igual a la web (apps/web): copiar los dos archivos (o pasar el marcado a .astro) y montarlo.
 *
 * Qué hace (~1.55 s, ritmo medio):
 *   1. Las letras Y-A-K-é-D-O suben escalonadas con un rebote suave.
 *   2. La é (el reloj de la marca) dibuja su aro, sus manecillas dan vuelta y caen en su hora; luego un acento.
 *   3. Las manitas en pistolita entran desde los lados y "apuntan" al logo: 3 golpecitos de muñeca de arriba hacia
 *      abajo (giro corto con pivote en la muñeca + bajadita), alternando izquierda, derecha, izquierda; al final
 *      se quedan quietas apuntando a las letras.
 * Con prefers-reduced-motion: aparece con un fundido corto, sin rebotes ni gesto.
 *
 * Variables que toma de la página (todas con respaldo): --letra-logo, --color-texto, --color-acento,
 * --tinta-clara, --tinta-oscura. Tamaño = font-size del contenedor. `animar={false}` lo pinta quieto.
 */
import type { CSSProperties } from 'react';
import './logoReveal.css';

/** Lo que dura el reveal completo (ms): para encadenar lo que sigue. */
export const LOGO_REVEAL_MS = 1550;

const MANO = 'M8 48 C8 30 20 20 38 19 L66 10 C74 8 80 15 74 21 L58 31 L110 31 C119 31 119 44 110 44 L64 44 C70 47 68 55 61 55 C67 58 65 66 58 66 C63 70 59 77 52 76 L30 76 C16 76 8 64 8 48 Z';
const DEDOS = 'M44 44 L56 44 M46 55 L56 55 M44 66 L52 66';

function Mano({ lado }: { lado: 'izq' | 'der' }) {
  return (
    <svg className={`lr__mano lr__mano--${lado}`} viewBox="0 0 124 84" aria-hidden="true" focusable="false">
      {/* La derecha se voltea dentro del dibujo (no con CSS) para que el giro de la muñeca use su propia caja. */}
      <g transform={lado === 'der' ? 'matrix(-1 0 0 1 124 0)' : undefined}>
        <path className="lr__palma" d={MANO} />
        <path className="lr__dedos" d={DEDOS} />
      </g>
    </svg>
  );
}

const letra = (l: string, i: number) => <span key={i} className="lr__letra" style={{ '--lr-i': i } as CSSProperties}>{l}</span>;

export function LogoReveal({ animar = true, className = '' }: { animar?: boolean; className?: string }) {
  return (
    <span className={`lr${animar ? ' lr--anima' : ''} ${className}`} role="img" aria-label="¡YAKéDO!">
      <Mano lado="izq" />
      <span className="lr__palabra" aria-hidden="true">
        {[...'YAK'].map((l, i) => letra(l, i))}
        <span className="lr__e" style={{ '--lr-i': 3 } as CSSProperties}>
          <svg className="lr__reloj" viewBox="0 0 100 100" focusable="false">
            <path className="lr__aro" pathLength={1} d="M84 55 A34 34 0 1 0 76 76.9" />
            <line className="lr__horas" x1="50" y1="55" x2="78" y2="55" />
            <line className="lr__minutos" x1="50" y1="55" x2="50" y2="31" />
            <circle className="lr__centro" cx="50" cy="55" r="5.5" />
          </svg>
        </span>
        {[...'DO'].map((l, i) => letra(l, 4 + i))}
      </span>
      <Mano lado="der" />
    </span>
  );
}
