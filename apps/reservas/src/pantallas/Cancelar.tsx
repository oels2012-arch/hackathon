/**
 * R13, R16: cancelar con la liga privada. La API no revela datos de la cita, así que aquí tampoco se muestran.
 * Se pide confirmar (un clic) para que abrir la liga por error no cancele.
 */
import { useEffect, useRef, useState } from 'react';
import { api, FalloReserva } from '../datos/api';
import { Aviso, Cargador, Marco } from './comunes';

type Estado = { tipo: 'pregunta' } | { tipo: 'cancelando' } | { tipo: 'hecho' } | { tipo: 'fallo'; f: FalloReserva };

export function Cancelar({ token }: { token: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'pregunta' });
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = 'Cancelar tu cita · ¡YAKéDO!'; }, []);
  useEffect(() => { if (estado.tipo === 'hecho' || estado.tipo === 'fallo') titulo.current?.focus(); }, [estado.tipo]);

  const cancelar = async () => {
    setEstado({ tipo: 'cancelando' });
    try {
      await api.cancelar(token);
      setEstado({ tipo: 'hecho' });
    } catch (e) {
      setEstado({ tipo: 'fallo', f: e instanceof FalloReserva ? e : new FalloReserva(500, 'INTERNO', 'Algo salió mal. Intenta de nuevo.') });
    }
  };

  const definitivo = estado.tipo === 'fallo' && !estado.f.sinRed && estado.f.estado !== 500;

  return (
    <Marco rotulo="Tu cita">
      <section className="paso" aria-labelledby="titulo-cancelar">
        {estado.tipo === 'hecho' ? (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo titulo--grande">Cita cancelada</h1>
            <p className="bajada" role="status">Listo. Tu hora quedó libre para alguien más.</p>
          </>
        ) : definitivo ? (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo">No se pudo cancelar</h1>
            <p className="bajada" role="alert">{estado.f.estado === 404 ? 'Esta liga no es válida. Revisa que esté completa.' : estado.f.message}</p>
          </>
        ) : (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo">¿Cancelar tu cita?</h1>
            <p className="bajada">Tu hora se libera para alguien más. No hay vuelta atrás.</p>
            {estado.tipo === 'fallo' && (
              <Aviso texto={estado.f.sinRed ? 'No hay conexión y tu cita sigue en pie. Revisa tu internet.' : estado.f.message} />
            )}
            {estado.tipo === 'cancelando' ? (
              <Cargador texto="Cancelando…" />
            ) : (
              <div className="acciones">
                <button type="button" className="boton boton--peligro boton--ancho" onClick={cancelar}>Sí, cancelar mi cita</button>
                <p className="nota">Si cambiaste de idea, solo cierra esta página: tu cita sigue en pie.</p>
              </div>
            )}
          </>
        )}
      </section>
    </Marco>
  );
}
