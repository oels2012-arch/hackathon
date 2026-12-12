/** Aviso de "Actualizar lista de espera" (R24–R27). El agente lo hace Diego; aquí solo se pinta y se contesta. */
import type { Oferta } from '../datos/esquemas';
import { cuando, hora } from '../palabras';

interface Props { oferta: Oferta | null; confirmacion: string | null; onContestar: (o: Oferta, si: boolean) => void }

export function Aviso({ oferta, confirmacion, onContestar }: Props) {
  return (
    <div className="aviso-zona" aria-live="polite">
      {oferta ? (
        <div className="aviso" role="region" aria-label="Aviso de reagendamiento">
          <span className="aviso__icono" aria-hidden="true" />
          <p className="aviso__texto">
            <span className="aviso__etiqueta">Lista de espera:</span> se liberó un lugar {cuando(oferta.inicio)} a las {hora(oferta.inicio)} con {oferta.persona}. <strong>{oferta.cliente.split(' ')[0]}</strong> lo estaba esperando. ¿Actualizo la lista de espera?
          </p>
          <div className="aviso__botones">
            <button type="button" className="boton boton--principal" onClick={() => onContestar(oferta, true)}>Sí, actualizar</button>
            <button type="button" className="boton boton--claro" onClick={() => onContestar(oferta, false)}>No</button>
          </div>
        </div>
      ) : confirmacion ? (
        <p className="aviso aviso--hecho">{confirmacion}</p>
      ) : null}
    </div>
  );
}
