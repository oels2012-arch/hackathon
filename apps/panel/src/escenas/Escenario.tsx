/** Escenario: monta una escena con su entrada y hace la salida de la anterior (AnimatePresence, modo espera). */
import { AnimatePresence, MotionConfig } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import type { IdEscena } from './ids';
import { VocabularioEscenas } from './piezas';
import { ESCENAS } from './index';

/**
 * Monta la escena pedida. Al cambiar de `id` (o de `clave`), la anterior hace su salida y luego entra la nueva.
 * `clave` sirve para repetir la misma escena con datos nuevos (p. ej. otra venta registrada).
 */
export function Escenario({ id, datos, vocabulario, clave }: { id: IdEscena; datos?: unknown; vocabulario?: Vocabulario; clave?: string | number }) {
  const Componente = ESCENAS[id];
  return (
    <MotionConfig reducedMotion="user">
      <VocabularioEscenas.Provider value={vocabulario ?? null}>
        <div className="escenario">
          <AnimatePresence mode="wait">
            <Componente key={`${id}-${clave ?? ''}`} datos={datos} />
          </AnimatePresence>
        </div>
      </VocabularioEscenas.Provider>
    </MotionConfig>
  );
}

