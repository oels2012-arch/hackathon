/**
 * Aviso de "Actualizar lista de espera" (R24–R27). El agente lo hace Diego; aquí solo se pinta y se contesta.
 * T-038: corto y entendible, una línea sin caja: "Toño quedó libre mañana a las 4 pm. Luis está en lista de espera. ¿Se lo doy?"
 * En /pro el asistente además lo dice en voz (App.tsx). Nunca se dice "huecos".
 */
import type { Oferta } from '../datos/esquemas';
import { cuando, horaHablada } from '../palabras';

interface Props { oferta: Oferta | null; confirmacion: string | null; onContestar: (o: Oferta, si: boolean) => void }

/** "4 pm", "4:30 pm". */
function horaCorta(iso: string | Date): string {
  const h = new Date(iso).getHours();
  return `${horaHablada(iso)} ${h < 12 ? 'am' : 'pm'}`;
}

/** El texto del aviso (el mismo que se dice en voz en /pro). */
export function textoAviso(o: Oferta): string {
  const persona = o.persona.split(' ')[0];
  const cliente = o.cliente.split(' ')[0];
  return `${persona} quedó libre ${cuando(o.inicio)} a las ${horaCorta(o.inicio)}. ${cliente} está en lista de espera. ¿Se lo doy?`;
}

export function Aviso({ oferta, confirmacion, onContestar }: Props) {
  return (
    <div className="aviso-zona" aria-live="polite">
      {oferta ? (
        <div className="aviso" role="region" aria-label="Actualizar lista de espera">
          <span className="aviso__icono" aria-hidden="true" />
          <p className="aviso__texto">{textoAviso(oferta)}</p>
          <div className="aviso__botones">
            <button type="button" className="boton boton--principal" onClick={() => onContestar(oferta, true)}>Sí, dáselo</button>
            <button type="button" className="boton boton--claro" onClick={() => onContestar(oferta, false)}>No</button>
          </div>
        </div>
      ) : confirmacion ? (
        <p className="aviso aviso--hecho">{confirmacion}</p>
      ) : null}
    </div>
  );
}
