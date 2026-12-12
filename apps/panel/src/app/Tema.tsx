/** Modo día / noche. Respeta lo que pide el sistema; la elección se recuerda en este navegador. */
import { useEffect, useState } from 'react';

type Tema = 'dia' | 'noche';

function inicial(): Tema {
  try {
    const t = localStorage.getItem('yakedo-tema');
    if (t === 'dia' || t === 'noche') return t;
  } catch { /* sin almacenamiento */ }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'noche' : 'dia';
}

export function Tema() {
  const [tema, setTema] = useState<Tema>(inicial);
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    try { localStorage.setItem('yakedo-tema', tema); } catch { /* sin almacenamiento */ }
  }, [tema]);
  const noche = tema === 'noche';
  return (
    <button type="button" className="tema" onClick={() => setTema(noche ? 'dia' : 'noche')} aria-label={noche ? 'Cambiar a modo día' : 'Cambiar a modo noche'}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {noche
          ? <path d="M12 4V2M12 22v-2M4 12H2M22 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />
          : <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />}
      </svg>
    </button>
  );
}
