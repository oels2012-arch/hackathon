/**
 * T-038 · Logo ¡YAKéDO! del panel: las dos manos en pistolita van en lugar de ¡ y ! (como en la web,
 * apps/web/src/components/Logo.astro + Mano.astro). La é es el reloj de la marca; con `gira` sus manecillas dan vueltas.
 */

export function Mano({ espejo = false, className = '' }: { espejo?: boolean; className?: string }) {
  return (
    <svg className={`mano${espejo ? ' mano--espejo' : ''} ${className}`} viewBox="0 0 124 84" aria-hidden="true" focusable="false">
      <path className="mano__palma" d="M8 48 C8 30 20 20 38 19 L66 10 C74 8 80 15 74 21 L58 31 L110 31 C119 31 119 44 110 44 L64 44 C70 47 68 55 61 55 C67 58 65 66 58 66 C63 70 59 77 52 76 L30 76 C16 76 8 64 8 48 Z" />
      <path className="mano__dedos" d="M44 44 L56 44 M46 55 L56 55 M44 66 L52 66" />
    </svg>
  );
}

export function ERelo({ gira = false, className = '' }: { gira?: boolean; className?: string }) {
  return (
    <svg className={`erelo${gira ? ' erelo--gira' : ''} ${className}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <path className="erelo__anillo" d="M84 55 A34 34 0 1 0 76 76.9" />
      <g className="erelo__horas"><line x1="50" y1="55" x2="78" y2="55" /></g>
      <g className="erelo__minutos"><line x1="50" y1="55" x2="50" y2="31" /></g>
      <circle className="erelo__centro" cx="50" cy="55" r="5.5" />
    </svg>
  );
}

export function Logo({ gira = false, className = '' }: { gira?: boolean; className?: string }) {
  return (
    <span className={`logo ${className}`}>
      <Mano className="logo__mano" />
      <span className="logo__palabra">YAK<span className="logo__e"><ERelo gira={gira} /></span>DO</span>
      <Mano espejo className="logo__mano" />
    </span>
  );
}
