/**
 * Logo ¡YAKéDO! del panel, con el dibujo del manual de marca (design-system/brand-id.html, 14 dic):
 * dos manos que dicen "ya quedó" en lugar de ¡ y !, y la é es el reloj verde. Con `gira` sus manecillas dan vueltas.
 */

export function Mano({ espejo = false, className = '' }: { espejo?: boolean; className?: string }) {
  return (
    <svg className={`mano${espejo ? ' mano--espejo' : ''} ${className}`} viewBox="9 1 100 80" aria-hidden="true" focusable="false">
      <path className="mano__palma" d="M56 28 L96 28 C106 28 106 44 96 44 L66 44 C75 44 75 55 66 55 C73 56 72 66 64 66 C70 67 69 76 61 76 L44 76 C26 76 14 66 14 51 C14 38 22 30 32 27 C36 18 42 9 49 7 C56 5 60 11 57 17 C55 21 53 25 56 28 Z" />
      <path className="mano__dedos" d="M66 44 L55 45M66 55 L54 55.5M64 66 L53 66.5M40 33 C44 36 46 40 46 45" />
    </svg>
  );
}

export function ERelo({ gira = false, className = '' }: { gira?: boolean; className?: string }) {
  return (
    <svg className={`erelo${gira ? ' erelo--gira' : ''} ${className}`} viewBox="8 13 84 84" aria-hidden="true" focusable="false">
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
