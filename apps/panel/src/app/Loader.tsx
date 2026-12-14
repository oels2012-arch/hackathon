/**
 * T-048 · Entrada del panel (~2 s), en tres tiempos y de un jalón:
 *   1. Logo reveal: ¡YAKéDO! se arma al centro (letras que suben con rebote, la é dibuja su aro y da un acento,
 *      las manitas entran y apuntan al logo con golpecitos de muñeca). Autocontenido: LogoReveal.tsx + logoReveal.css.
 *   2. El orbe se arma: avisa `alOrbe` y el orbe REAL de la pantalla de inicio (ya montado debajo) junta sus
 *      partículas en su lugar definitivo. Este loader no dibuja otro orbe: no hay cambio de uno a otro.
 *   3. El logo vuela a su lugar en la barra (mismo tamaño y posición que el de la barra) y `alTerminar` deja que
 *      el resto de la pantalla entre alrededor del orbe.
 * El loader es una capa transparente encima del panel: no tapa nada (el panel esconde lo suyo con data-cargando).
 * Tocar o una tecla lo salta. Con "reducir movimiento": el logo aparece con un fundido corto, sin rebotes ni vuelo.
 */
import { useEffect, useRef, useState } from 'react';
import { useSinMovimiento } from '../graficas/movimiento';
import { LogoReveal, LOGO_REVEAL_MS } from './LogoReveal';
import { fuentesListas } from './useCarga';

/** Tiempos desde que la letra del logo está lista (ms). */
const ORBE_MS = 1250;
const VUELO_MS = LOGO_REVEAL_MS + 40;
/** Lo que dura el vuelo (igual que --dur-vuelo-logo en tokens.css) + margen por si el navegador no avisa. */
const VUELO_DURA_MS = 640;
/** Tope para esperar las letras (la del logo primero; las del saludo antes de armar el orbe, para que no se mueva). */
const TOPE_LOGO_MS = 350;
const TOPE_SALUDO_MS = 600;
/** Reducir movimiento: el logo se ve quieto este rato y se funde. */
const QUIETO_MS = 900;

/** Espera la letra del logo (Dosis 800, del manual de marca) con tope: así el reveal no arranca con otra letra y cambia a media animación. */
function letraLogo(tope: number): Promise<void> {
  const f = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!f?.load) return Promise.resolve();
  const fam = getComputedStyle(document.documentElement).getPropertyValue('--letra-logo').trim() || 'Dosis';
  return Promise.race([f.load(`800 1em ${fam}`, 'YAKDO').then(() => undefined, () => undefined), new Promise<void>((r) => setTimeout(r, tope))]);
}

interface Props {
  /** Ya puede armarse el orbe (sus partículas llegan a su lugar). */
  alOrbe: () => void;
  /** Terminó la entrada; `saltado` = la persona la brincó (todo aparece ya). */
  alTerminar: (saltado: boolean) => void;
}

export function Loader({ alOrbe, alTerminar }: Props) {
  const quieto = useSinMovimiento();
  const logo = useRef<HTMLSpanElement>(null);
  const [fase, setFase] = useState<'espera' | 'revela' | 'vuela' | 'sale'>('espera');
  const avisos = useRef({ alOrbe, alTerminar });
  avisos.current = { alOrbe, alTerminar };

  useEffect(() => {
    let vivo = true;
    let terminado = false;
    const tiempos: ReturnType<typeof setTimeout>[] = [];
    const despues = (ms: number, f: () => void) => tiempos.push(setTimeout(() => { if (vivo) f(); }, ms));
    const terminar = (saltado: boolean) => {
      if (terminado || !vivo) return;
      terminado = true;
      avisos.current.alTerminar(saltado);
    };
    const saltar = () => terminar(true);
    addEventListener('keydown', saltar, { once: true });

    void letraLogo(TOPE_LOGO_MS).then(() => {
      if (!vivo) return;
      setFase('revela');
      if (quieto) {
        despues(QUIETO_MS, () => setFase('sale'));
        despues(QUIETO_MS + 700, () => terminar(false)); // por si el navegador no avisa el fin del fundido
        return;
      }
      despues(ORBE_MS, () => { void fuentesListas(TOPE_SALUDO_MS).then(() => { if (vivo) avisos.current.alOrbe(); }); });
      despues(VUELO_MS, () => {
        const el = logo.current;
        const destino = document.querySelector('.barra__marca .logo')?.getBoundingClientRect();
        if (!el || !destino || destino.width === 0) { terminar(false); return; }
        const r = (el.querySelector('.lr') ?? el).getBoundingClientRect();
        el.style.setProperty('--vuelo-x', `${destino.left + destino.width / 2 - (r.left + r.width / 2)}px`);
        el.style.setProperty('--vuelo-y', `${destino.top + destino.height / 2 - (r.top + r.height / 2)}px`);
        el.style.setProperty('--vuelo-s', String(destino.width / r.width));
        setFase('vuela');
        despues(VUELO_DURA_MS + 80, () => terminar(false));
      });
    });
    return () => { vivo = false; tiempos.forEach(clearTimeout); removeEventListener('keydown', saltar); };
  }, [quieto]);

  return (
    <div
      className="loader"
      data-fase={fase}
      role="status"
      aria-label="Cargando tu panel"
      onPointerDown={() => avisos.current.alTerminar(true)}
      onAnimationEnd={(e) => { if (fase === 'sale' && e.target === e.currentTarget) avisos.current.alTerminar(false); }}
      onTransitionEnd={(e) => { if (fase === 'vuela' && e.target === logo.current) avisos.current.alTerminar(false); }}
    >
      {fase !== 'espera' && <span ref={logo} className="loader__logo"><LogoReveal /></span>}
    </div>
  );
}
