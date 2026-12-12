/**
 * T-031 · El escenario: monta la escena real de `ESCENAS` (escenas/index.ts) con sus datos.
 * Al cambiar de escena (o de `clave`, misma escena con datos nuevos) la anterior hace su salida y entra la nueva.
 */
import type { Vocabulario } from '@deskathon/shared';
import { Escenario as EscenarioEscenas } from '../escenas';
import type { IdEscena, Seccion } from './secciones';

interface Props {
  escena: IdEscena;
  seccion: Seccion;
  datos?: unknown;
  clave: number;
  vocabulario: Vocabulario;
  /** Cuándo EMPIEZA la entrada de la escena (T-042: las pestañas cambian ahí, no antes). */
  alEntrar?: (id: IdEscena) => void;
}

export function Escenario({ escena, seccion, datos, clave, vocabulario, alEntrar }: Props) {
  return (
    <section className="escenario-marco" data-seccion={seccion.id} aria-label={seccion.nombre}>
      <EscenarioEscenas id={escena} datos={datos} vocabulario={vocabulario} clave={clave} alEntrar={alEntrar as ((id: string) => void) | undefined} />
    </section>
  );
}
