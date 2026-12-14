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

const MANO = 'M56 28 L96 28 C106 28 106 44 96 44 L66 44 C75 44 75 55 66 55 C73 56 72 66 64 66 C70 67 69 76 61 76 L44 76 C26 76 14 66 14 51 C14 38 22 30 32 27 C36 18 42 9 49 7 C56 5 60 11 57 17 C55 21 53 25 56 28 Z';
const DEDOS = 'M66 44 L55 45M66 55 L54 55.5M64 66 L53 66.5M40 33 C44 36 46 40 46 45';

function Mano({ lado }: { lado: 'izq' | 'der' }) {
  return (
    <svg className={`lr__mano lr__mano--${lado}`} viewBox="9 1 100 80" aria-hidden="true" focusable="false">
      {/* La derecha se voltea dentro del dibujo (no con CSS) para que el giro de la muñeca use su propia caja. */}
      <g transform={lado === 'der' ? 'matrix(-1 0 0 1 118 0)' : undefined}>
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
          <svg className="lr__reloj" viewBox="8 13 84 84" focusable="false">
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
