/**
 * Pantalla del alta platicada (/alta, T-021 + T-041 onboarding con IA, plan Pro).
 * El orbe es el protagonista: arriba, grande; tocarlo = platicar por voz (voz IQUORA, demo Pro con tope).
 * Abajo, UNA pregunta que se arma palabra por palabra (insight corto) con sus botones y su campo para escribir.
 * La plática va de lo general a lo particular (guion de la API); la IA entiende y se salta lo ya contestado.
 * Subir la lista → el Lector la lee → LoQueLei la arma como motion graphics → revisión → publicar con un sí.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { DatoAlta, SiguienteAlta, TemaAlta, Vocabulario } from '@deskathon/shared';
import { Logo } from '../app/Logo';
import { Tema } from '../app/Tema';
import { useGastoDemo } from '../asistente/useGastoDemo';
import { abrirPaywall } from '../plan';
import { OrbeParticulas } from '../orbe/OrbeParticulas';
import { palabras } from '../palabras';
import { ACEPTA } from './archivo';
import { preguntaVigente } from './flujo';
import { opcionesVisibles } from './interpretar';
import { LoQueLei } from './LoQueLei';
import { Pregunta } from './Pregunta';
import { Publicado } from './Publicado';
import { Revision } from './Revision';
import { useAlta } from './useAlta';
import { hayOido, useVozPlatica } from './useVozPlatica';
import './alta.css';

/** Negocio de ejemplo de la demo: empezar sin cuenta con un toque. */
export const NEGOCIO_DEMO = 'El Güero Barbería';

function etiquetaTema(t: TemaAlta | null | undefined, v: Vocabulario): string {
  switch (t) {
    case 'nombre': case 'giro': return 'Tu negocio';
    case 'sucursales': return 'Dónde atiendes';
    case 'equipo': return `Tus ${v.personas}`;
    case 'servicios': return `Tus ${v.servicios}`;
    case 'horarios': return 'Tus horarios';
    case 'cobro': return 'Cómo cobras';
    case 'faltas': case 'agenda': return 'Tu día a día';
    case 'algo_mas': return 'Para cerrar';
    default: return 'Armemos tu negocio';
  }
}

/** Ejemplo del campo cuando la API es vieja (sin guion). */
function ejemploViejo(s: SiguienteAlta | null, v: Vocabulario): string {
  if (s?.faltante?.tipo === 'confirmar') return 'Sí o no';
  switch (s?.pregunta?.campo) {
    case 'nombre': return 'El nombre de tu negocio';
    case 'personas': return s.responder_con?.campo === 'persona' ? 'Ej. Ana, Luis y Beto' : 'Ej. Todos';
    case 'servicios': return `Nombre, precio y minutos de cada ${v.servicio}`;
    case 'precio_centavos': return 'Ej. 150';
    case 'duracion_min': return 'Ej. 30 min';
    case 'horario': return 'Ej. lunes a sábado de 10 a 8';
    default: return 'Escribe tu respuesta';
  }
}

/** Avance: un punto por tema que falta (se acortan cuando una respuesta contesta varios). */
function Avance({ quedan, total }: { quedan: number; total: number }) {
  const hechos = Math.max(0, total - quedan);
  return (
    <div className="avance" role="progressbar" aria-label="Avance del alta" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechos}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="avance__punto" data-estado={i < hechos ? 'hecho' : i === hechos ? 'actual' : 'falta'} aria-hidden="true" />
      ))}
    </div>
  );
}

export function PantallaAlta() {
  const { flujo, estado: e } = useAlta();
  const archivo = useRef<HTMLInputElement>(null);
  const gasto = useGastoDemo(true);
  const v = palabras(e.avance?.vocabulario);
  const g = e.guion;
  const s = e.siguiente;
  const ocupado = e.ocupado !== false;
  const paso = e.avance?.paso ?? 'negocio';
  const totalTemas = useRef(0);
  if (g && g.quedan > totalTemas.current) totalTemas.current = g.quedan;

  const pregunta = e.fase === 'empezar' ? '¿Cómo se llama tu negocio?'
    : e.ocupado === 'leyendo' ? 'Leyendo tu lista…'
    : (!g || !g.pregunta) && s?.accion === 'avanzar' ? (paso === 'clientes' ? `¿Quieres subir tu lista de ${v.clientes}?` : 'Este paso quedó listo.')
    : preguntaVigente(e);
  const opciones = e.fase === 'empezar' ? [NEGOCIO_DEMO]
    : e.fase !== 'platica' ? []
    : g ? g.opciones
    : s?.accion === 'preguntar' ? opcionesVisibles(s) : [];
  const etiqueta = e.fase === 'empezar' ? 'Armemos tu negocio' : e.dicho ?? etiquetaTema(g?.tema, v);
  const ejemplo = e.fase === 'empezar' ? 'O escribe el nombre del tuyo' : g ? (g.ejemplo ?? (g.accion === 'confirmar' ? 'Sí o no' : 'Escribe tu respuesta')) : ejemploViejo(s, v);

  const contestar = (t: string): Promise<unknown> => (e.fase === 'empezar' ? flujo.empezar(t) : flujo.responder(t));

  // Lo que la voz dice: la pregunta vigente (con la reacción de la IA) o, al final, cómo publicar.
  const frase = () => {
    const x = flujo.estado;
    if (x.fase === 'revision') return 'Revisa tu resumen. Si todo está bien, toca Sí, publicar.';
    if (x.fase === 'publicado') return '¡Listo! Ya recibes citas.';
    if (x.fase === 'empezar') return '¿Cómo se llama tu negocio?';
    const q = preguntaVigente(x);
    return x.dicho ? `${x.dicho} ${q}` : q;
  };
  const voz = useVozPlatica({
    frase,
    escuchar: () => flujo.estado.fase === 'platica' || flujo.estado.fase === 'empezar',
    alOir: (t) => (flujo.estado.fase === 'empezar' ? flujo.empezar(t) : flujo.responder(t)),
    bloqueado: gasto.gasto.agotado,
    alGastarVoz: (segundos) => gasto.sumar({ vozSegundos: segundos }),
  });

  // Foco al título nuevo al cambiar de fase (Tab en orden, lectores de pantalla).
  useEffect(() => {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-enfocar]')?.focus({ preventScroll: true }));
  }, [e.fase]);

  const leidos: DatoAlta[] = useMemo(
    () => (e.leido ? (e.avance?.datos ?? []).filter((d) => e.leido!.nuevas.includes(d.id) && d.estado === 'propuesto') : []),
    [e.leido, e.avance],
  );
  const enPregunta = (e.fase === 'platica' || e.fase === 'empezar') && !leidos.length;
  /** Límite del plan: abre los planes (Negocio = 10 personas). Si cambió de plan, puede volver a publicar. */
  const verPlanes = async () => {
    const plan = await abrirPaywall(e.limitePlan ?? 'Más personas en tu equipo', { recomendado: 'negocio' });
    if (plan && plan !== 'gratis') flujo.cerrarLimite();
  };
  const elegirArchivo = (f: File | undefined) => { if (f) void flujo.subir(f); if (archivo.current) archivo.current.value = ''; };

  const estadoOrbe = voz.activa ? voz.estado : e.fase === 'cargando' || e.ocupado === 'pensando' || e.ocupado === 'leyendo' ? 'pensando' : 'reposo';
  const ayudaOrbe = voz.activa
    ? (voz.estado === 'escuchando' ? (voz.oido ? `“${voz.oido}”` : 'Te escucho…') : voz.estado === 'conectando' ? 'Conectando…' : voz.estado === 'pensando' ? 'Pensando…' : '')
    : e.ocupado === 'pensando' ? 'Pensando…' : '';
  const puedeVoz = e.fase !== 'publicado' && e.fase !== 'cargando';

  return (
    <div className="panel alta" data-fase={e.fase} data-voz={voz.activa ? 'si' : 'no'}>
      <a className="saltar" href="#principal">Saltar al contenido</a>
      <header className="barra">
        <span className="barra__marca" role="img" aria-label="¡YAKéDO!"><Logo /></span>
        <div className="barra__der">
          {e.avance && <p className="barra__negocio">{e.avance.negocio.nombre}</p>}
          <span className="alta__plan">Pro</span>
          <Tema />
        </div>
      </header>

      <main id="principal" className="alta__principal">
        {g && e.fase === 'platica' && totalTemas.current > 1 && <Avance quedan={g.quedan} total={totalTemas.current} />}

        {e.fase !== 'publicado' && e.fase !== 'revision' && !leidos.length && (
          <div className="alta__orbe" data-estado={estadoOrbe}>
            <button
              type="button"
              className="alta__bola"
              aria-label={voz.activa ? 'Terminar la plática por voz' : 'Platicar por voz'}
              aria-pressed={voz.activa}
              disabled={!puedeVoz}
              onClick={() => void voz.alternar()}
            >
              <OrbeParticulas estado={estadoOrbe} volumen={voz.volumen} />
              {voz.activa && <span className="orbe__vivo" aria-hidden="true" />}
            </button>
            <p className="alta__ayuda" role="status" aria-live="polite">
              {ayudaOrbe || voz.aviso || (puedeVoz && !voz.activa ? (hayOido() ? 'Toca el orbe para hablar' : 'Escribe tu respuesta') : '')}
            </p>
          </div>
        )}

        {enPregunta && (
          <div className="alta__centro">
            <Pregunta pregunta={pregunta} etiqueta={etiqueta} opciones={opciones} ocupado={ocupado} ejemplo={ejemplo} onResponder={(t) => void contestar(t)} />
          </div>
        )}

        {leidos.length > 0 && e.avance && (
          <LoQueLei datos={leidos} vocabulario={e.avance.vocabulario} ocupado={ocupado} onDecidir={(d) => flujo.decidir(d)} onCerrar={() => flujo.cerrarLeido()} />
        )}

        {e.fase === 'platica' && !leidos.length && (
          <div className="alta__acciones">
            {(!g || g.accion === 'publicar') && s?.accion === 'avanzar' && (
              <button type="button" className="boton boton--principal boton--grande" disabled={ocupado} onClick={() => void flujo.avanzar()}>
                {paso === 'clientes' ? 'Seguir sin lista' : 'Seguir'}
              </button>
            )}
            {!g && paso === 'clientes' && s?.accion !== 'avanzar' && (
              <button type="button" className="boton boton--grande" disabled={ocupado} onClick={() => void flujo.saltar()}>Saltar por ahora</button>
            )}
            <button type="button" className="boton boton--grande alta__subir" disabled={ocupado} onClick={() => archivo.current?.click()}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
              Subir foto o Excel de mi lista
            </button>
          </div>
        )}

        {e.fase === 'revision' && e.revision && (
          <Revision revision={e.revision} guion={g} ocupado={ocupado} onPublicar={() => void flujo.publicar(true)} />
        )}

        {e.fase === 'revision' && e.limitePlan && (
          <section className="alta__limite" aria-labelledby="alta-limite">
            <p id="alta-limite" className="alta__limite-texto" role="alert">{e.limitePlan}</p>
            <div className="alta__acciones">
              <button type="button" className="boton boton--principal boton--grande" disabled={ocupado} onClick={() => void verPlanes()}>Ver planes</button>
              <button type="button" className="boton boton--grande" disabled={ocupado} onClick={() => void flujo.quitarPersonas()}>Quitar {v.personas}</button>
            </div>
          </section>
        )}

        {e.fase === 'publicado' && e.publicado && (
          <Publicado nombre={e.avance?.negocio.nombre ?? ''} liga={e.publicado.liga} />
        )}

        <p className="alta__aviso" role="status" aria-live="polite">{e.aviso ?? ''}</p>

        <input ref={archivo} type="file" accept={ACEPTA} className="visually-hidden" tabIndex={-1} aria-hidden="true"
          onChange={(ev) => elegirArchivo(ev.target.files?.[0])} />
      </main>
    </div>
  );
}

export default PantallaAlta;
