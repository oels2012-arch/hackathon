/**
 * Escenario: monta una escena con su entrada y hace la salida de la anterior.
 * T-042 · Sin hueco vacío: la escena nueva EMPALMA su entrada con la salida de la anterior (ambas viven en la
 * misma celda de la rejilla). La anterior empieza a desarmarse al instante y la nueva se monta EMPALME_MS después,
 * ≈ 300 ms antes de que la anterior termine de irse. Así nunca hay un cuadro sin escena.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import type { IdEscena } from './ids';
import { VocabularioEscenas } from './piezas';
import { ESCENAS } from './index';
import { EMPALME_MS } from './coreografia';
import { Capa3D } from '../tres/Capa3D';

/** T-055 · La escena que está entrando (la que sale sigue en el árbol mientras se desarma). */
const escenaQueEntra = (base: HTMLElement) => [...base.querySelectorAll<HTMLElement>('.escena[data-fase="entra"]')].at(-1) ?? null;

interface Montada { id: IdEscena; datos?: unknown; llave: string }

/**
 * Monta la escena pedida. Al cambiar de `id` (o de `clave`), la anterior hace su salida y, empalmada, entra la nueva.
 * `clave` sirve para repetir la misma escena con datos nuevos (p. ej. otra venta registrada).
 * `alEntrar` avisa cuándo EMPIEZA la entrada de la nueva (para cambiar las pestañas en ese momento, no antes).
 */
export function Escenario({ id, datos, vocabulario, clave, alEntrar }: {
  id: IdEscena; datos?: unknown; vocabulario?: Vocabulario; clave?: string | number; alEntrar?: (id: IdEscena) => void;
}) {
  const llave = `${id}-${clave ?? ''}`;
  const [montada, setMontada] = useState<Montada | null>({ id, datos, llave });
  const aviso = useRef(alEntrar);
  aviso.current = alEntrar;
  // La primera escena entra sin empalme: avisa de una vez.
  useEffect(() => { aviso.current?.(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (montada?.llave === llave) {
      // Misma escena con datos nuevos sin cambiar la llave: se actualiza en su lugar.
      if (montada.datos !== datos) setMontada({ id, datos, llave });
      return;
    }
    // La anterior sale YA (se quita del árbol → AnimatePresence corre su salida) …
    setMontada(null);
    // … y la nueva entra empalmada antes de que la anterior termine.
    const t = setTimeout(() => { setMontada({ id, datos, llave }); aviso.current?.(id); }, EMPALME_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave, datos]);

  const Componente = montada ? ESCENAS[montada.id] : null;
  return (
    <MotionConfig reducedMotion="user">
      <VocabularioEscenas.Provider value={vocabulario ?? null}>
        <div className="escenario">
          {/* T-055 · Capa 3D detrás de la escena: cada cambio de sección entra con una coreografía distinta. */}
          <Capa3D llave={montada?.llave ?? ''} plan={montada ? undefined : null} pista={{ tema: (montada?.id ?? id).split('.')[0] }} buscar={escenaQueEntra} salida={260} />
          <AnimatePresence>
            {Componente && montada && <Componente key={montada.llave} datos={montada.datos} />}
          </AnimatePresence>
        </div>
      </VocabularioEscenas.Provider>
    </MotionConfig>
  );
}
