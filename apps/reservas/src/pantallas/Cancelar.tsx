/**
 * R13, R16: cancelar con la liga privada. Primero se muestra QUÉ cita es ("Corte con Toño, lunes 14 a las 11:15")
 * y luego se pide confirmar (un clic), para que abrir la liga por error no cancele. La API solo entrega negocio,
 * servicio, persona, hora y estado: nada del cliente.
 */
import { useEffect, useRef, useState } from 'react';
import type { CitaPublica } from '@deskathon/shared';
import { api, FalloReserva } from '../datos/api';
import { almacenDelNavegador, olvidarCita } from '../datos/misCitas';
import { diaYHora } from '../datos/tiempo';
import { Aviso, Cargador, Marco, Problema } from './comunes';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'sin-cita'; f: FalloReserva }
  | { tipo: 'pregunta' }
  | { tipo: 'cancelando' }
  | { tipo: 'hecho' }
  | { tipo: 'fallo'; f: FalloReserva };

const comoFallo = (e: unknown) => (e instanceof FalloReserva ? e : new FalloReserva(500, 'INTERNO', 'Algo salió mal. Intenta de nuevo.'));

export function Cancelar({ token }: { token: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [cita, setCita] = useState<CitaPublica | null>(null);
  const [intento, setIntento] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = 'Cancelar tu cita · ¡YAKéDO!'; }, []);
  useEffect(() => {
    let vivo = true;
    setEstado({ tipo: 'cargando' });
    api.verCita(token).then(
      (c) => { if (vivo) { setCita(c); setEstado({ tipo: 'pregunta' }); } },
      (e: unknown) => { if (vivo) setEstado({ tipo: 'sin-cita', f: comoFallo(e) }); },
    );
    return () => { vivo = false; };
  }, [token, intento]);
  useEffect(() => { if (estado.tipo === 'hecho' || estado.tipo === 'fallo' || estado.tipo === 'pregunta') titulo.current?.focus(); }, [estado.tipo]);

  const cancelar = async () => {
    setEstado({ tipo: 'cancelando' });
    try {
      await api.cancelar(token);
      const alm = almacenDelNavegador();
      if (alm) olvidarCita(alm, token);
      setEstado({ tipo: 'hecho' });
    } catch (e) {
      setEstado({ tipo: 'fallo', f: comoFallo(e) });
    }
  };

  if (estado.tipo === 'cargando') return <Marco rotulo="Tu cita"><Cargador texto="Buscando tu cita…" /></Marco>;
  if (estado.tipo === 'sin-cita') {
    const f = estado.f;
    return (
      <Marco rotulo="Tu cita">
        {f.estado === 404 ? (
          <Problema titulo="Esta liga no es válida" texto="Revisa que esté completa. Si la copiaste, puede que le falte un pedazo." />
        ) : (
          <Problema titulo={f.sinRed ? 'Sin conexión' : 'No pudimos abrir tu cita'}
            texto={f.sinRed ? 'Tu cita sigue en pie. Revisa tu internet.' : f.message}
            accion={{ texto: 'Intentar de nuevo', hacer: () => setIntento((i) => i + 1) }} />
        )}
      </Marco>
    );
  }

  const c = cita!;
  const zona = c.negocio.zona_horaria;
  const cuandoEs = diaYHora(c.inicio, zona);
  const yaPaso = Date.parse(c.inicio) <= Date.now() || c.estado === 'atendida' || c.estado === 'no_vino';
  const definitivo = estado.tipo === 'fallo' && !estado.f.sinRed && estado.f.estado !== 500;
  const ficha = (
    <p className="cita-ver">
      <span className="cita-ver__que">{c.servicio} con {c.persona}</span>
      <span className="cita-ver__cuando">{cuandoEs.charAt(0).toUpperCase() + cuandoEs.slice(1)}</span>
      <span className="cita-ver__donde">{c.negocio.nombre}</span>
    </p>
  );

  return (
    <Marco rotulo="Tu cita">
      <section className="paso" aria-labelledby="titulo-cancelar">
        {estado.tipo === 'hecho' ? (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo titulo--grande">Cita cancelada</h1>
            {ficha}
            <p className="bajada" role="status">Listo. Tu hora quedó libre para alguien más.</p>
          </>
        ) : c.estado === 'cancelada' ? (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo">Esta cita ya está cancelada</h1>
            {ficha}
            <p className="bajada">No tienes que hacer nada más.</p>
          </>
        ) : yaPaso ? (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo">Esta cita ya pasó</h1>
            {ficha}
            <p className="bajada">Ya no se puede cancelar.</p>
          </>
        ) : definitivo ? (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo">No se pudo cancelar</h1>
            {ficha}
            <p className="bajada" role="alert">{estado.f.estado === 404 ? 'Esta liga no es válida. Revisa que esté completa.' : estado.f.message}</p>
          </>
        ) : (
          <>
            <h1 id="titulo-cancelar" ref={titulo} tabIndex={-1} className="titulo">¿Cancelar tu cita?</h1>
            {ficha}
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
