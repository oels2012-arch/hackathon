/**
 * Pantalla del alta platicada (/alta, T-021). UNA pregunta a la vez (la de /alta/siguiente), en dos modos:
 *  - Texto: la pregunta grande y centrada con su campo para escribir. Sin orbe.
 *  - Voz: el orbe del panel habla y escucha (rama "modo alta" del agente).
 * El botón de la esquina cambia de modo en cualquier momento; voz y pantalla leen el mismo avance (/alta), así que
 * la pregunta se queda donde está (o avanza si ya se contestó). Nunca se repite ni se pierde un dato.
 * Subir la lista → el Lector la lee → LoQueLei la arma como motion graphics → revisión → publicar con un sí.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { PASOS_ALTA, type DatoAlta, type PasoAlta, type SiguienteAlta, type Vocabulario } from '@deskathon/shared';
import { OrbeAlta as Orbe } from './OrbeAlta';
import { Tema } from '../app/Tema';
import { abrirPaywall } from '../plan';
import { palabras } from '../palabras';
import { ACEPTA } from './archivo';
import { opcionesVisibles } from './interpretar';
import { LoQueLei } from './LoQueLei';
import { Pregunta } from './Pregunta';
import { Publicado } from './Publicado';
import { Revision } from './Revision';
import { useAlta } from './useAlta';
import { useVozAlta } from './useVozAlta';
import './alta.css';

type Modo = 'texto' | 'voz';
const CLAVE_MODO = 'yakedo-alta-modo';
const PASOS_VISIBLES = PASOS_ALTA.filter((p) => p !== 'publicado' && p !== 'revision');

function modoGuardado(): Modo {
  try { return localStorage.getItem(CLAVE_MODO) === 'voz' ? 'voz' : 'texto'; } catch { return 'texto'; }
}

function nombrePaso(p: PasoAlta, v: Vocabulario): string {
  switch (p) {
    case 'negocio': return 'Tu negocio';
    case 'equipo': return `Tus ${v.personas}`;
    case 'servicios': return `Tus ${v.servicios}`;
    case 'horarios': return 'Tus horarios';
    case 'clientes': return `Tus ${v.clientes}`;
    case 'revision': return 'Revisión';
    default: return '';
  }
}

function ejemplo(s: SiguienteAlta | null, v: Vocabulario): string {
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

function Pasos({ paso, v }: { paso: PasoAlta; v: Vocabulario }) {
  const actual = PASOS_ALTA.indexOf(paso);
  return (
    <ol className="pasos" aria-label="Avance del alta">
      {PASOS_VISIBLES.map((p, i) => {
        const estado = i < actual ? 'hecho' : i === actual ? 'actual' : 'falta';
        return (
          <li key={p} className="pasos__paso" data-estado={estado} aria-current={estado === 'actual' ? 'step' : undefined}>
            <span className="pasos__punto" aria-hidden="true" />
            <span className="pasos__texto">{nombrePaso(p, v)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function PantallaAlta() {
  const { flujo, estado: e } = useAlta();
  const archivo = useRef<HTMLInputElement>(null);
  const voz = useVozAlta(flujo, { abrirArchivo: () => archivo.current?.click() });
  const [modo, setModo] = useState<Modo>(modoGuardado);
  const v = palabras(e.avance?.vocabulario);
  const s = e.siguiente;
  const ocupado = e.ocupado !== false;
  const paso = e.avance?.paso ?? 'negocio';

  /** Cambia de modo sin perder la pregunta: al pasar a texto se cierra la voz y se relee el avance. */
  const cambiarModo = async () => {
    const nuevo: Modo = modo === 'voz' ? 'texto' : 'voz';
    try { localStorage.setItem(CLAVE_MODO, nuevo); } catch { /* sin almacenamiento */ }
    setModo(nuevo);
    if (nuevo === 'texto') {
      if (voz.modoVoz) await voz.alternar();
      voz.limpiarDicho();
      if (e.avance) void flujo.releer();
    } else if (!voz.modoVoz && e.fase !== 'empezar') void voz.alternar();
  };

  // Foco al título nuevo al cambiar de fase (Tab en orden, lectores de pantalla).
  useEffect(() => {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-enfocar]')?.focus({ preventScroll: true }));
  }, [e.fase, modo]);

  const leidos: DatoAlta[] = useMemo(
    () => (e.leido ? (e.avance?.datos ?? []).filter((d) => e.leido!.nuevas.includes(d.id) && d.estado === 'propuesto') : []),
    [e.leido, e.avance],
  );

  const contestar = (t: string) => {
    if (modo === 'voz' && voz.enviar(t)) return;
    if (e.fase === 'empezar') void flujo.empezar(t);
    else void flujo.responder(t);
  };

  const pregunta = e.fase === 'empezar' ? '¿Cómo se llama tu negocio?'
    : e.ocupado === 'leyendo' ? 'Leyendo tu lista…'
    : s?.accion === 'avanzar' ? (paso === 'clientes' ? `¿Quieres subir tu lista de ${v.clientes}?` : 'Este paso quedó listo.')
    : (s?.pregunta?.pregunta ?? '');
  const etiqueta = e.fase === 'empezar' ? 'Armemos tu negocio' : nombrePaso(paso, v);
  const opciones = e.fase === 'platica' && s?.accion === 'preguntar' ? opcionesVisibles(s) : [];
  const enPregunta = (e.fase === 'platica' || e.fase === 'empezar') && !leidos.length;
  /** Límite del plan: abre los planes (Negocio = 10 personas). Si cambió de plan, puede volver a publicar. */
  const verPlanes = async () => {
    const plan = await abrirPaywall(e.limitePlan ?? 'Más personas en tu equipo', { recomendado: 'negocio' });
    if (plan && plan !== 'gratis') flujo.cerrarLimite();
  };
  const elegirArchivo = (f: File | undefined) => { if (f) void flujo.subir(f); if (archivo.current) archivo.current.value = ''; };

  const orbe = (tam: 'grande' | 'chico') => (
    <Orbe
      modo={tam}
      estado={voz.modoVoz ? voz.estado : ocupado || e.fase === 'cargando' ? 'pensando' : voz.estado}
      modoVoz={voz.modoVoz}
      dicho={voz.dicho || pregunta}
      oido={voz.oido}
      volumen={voz.volumen}
      onVoz={voz.alternar}
      onPreguntar={contestar}
      saludo={tam === 'grande' ? etiqueta : undefined}
      sugeridas={tam === 'grande' && !ocupado ? opciones : undefined}
    />
  );

  return (
    <div className="panel alta" data-fase={e.fase} data-modo={modo}>
      <a className="saltar" href="#principal">Saltar al contenido</a>
      <header className="barra">
        <span className="barra__marca">¡YAK<span className="barra__e">é</span>DO!</span>
        <div className="barra__der">
          {e.avance && <p className="barra__negocio">{e.avance.negocio.nombre}</p>}
          {e.fase !== 'publicado' && (
            <button type="button" className="alta__modo" onClick={() => void cambiarModo()} aria-label={modo === 'voz' ? 'Cambiar a escribir' : 'Cambiar a hablar'}>
              {modo === 'voz'
                ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8" /></svg>
                : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
              <span>{modo === 'voz' ? 'Escribir' : 'Hablar'}</span>
            </button>
          )}
          <Tema />
        </div>
      </header>

      <main id="principal" className="alta__principal">
        {e.avance && e.fase !== 'publicado' && <Pasos paso={paso} v={v} />}

        {e.fase === 'cargando' && <div className="alta__centro">{orbe('grande')}</div>}

        {enPregunta && modo === 'texto' && (
          <div className="alta__centro">
            {e.ocupado === 'leyendo'
              ? <div className="alta__leyendo">{orbe('chico')}<p className="pregunta__texto" role="status">Leyendo tu lista…</p></div>
              : <Pregunta pregunta={pregunta} etiqueta={etiqueta} opciones={opciones} ocupado={ocupado} ejemplo={ejemplo(s, v)} onResponder={contestar} />}
          </div>
        )}
        {enPregunta && modo === 'voz' && <div className="alta__centro">{orbe('grande')}</div>}

        {leidos.length > 0 && e.avance && (
          <LoQueLei datos={leidos} vocabulario={e.avance.vocabulario} ocupado={ocupado} onDecidir={(d) => flujo.decidir(d)} onCerrar={() => flujo.cerrarLeido()} />
        )}

        {e.fase === 'platica' && !leidos.length && (
          <div className="alta__acciones">
            {s?.accion === 'avanzar' && (
              <button type="button" className="boton boton--principal boton--grande" disabled={ocupado} onClick={() => void flujo.avanzar()}>
                {paso === 'clientes' ? 'Seguir sin lista' : 'Seguir'}
              </button>
            )}
            {paso === 'clientes' && s?.accion !== 'avanzar' && (
              <button type="button" className="boton boton--grande" disabled={ocupado} onClick={() => void flujo.saltar()}>Saltar por ahora</button>
            )}
            {paso !== 'negocio' && (
              <button type="button" className="boton boton--grande alta__subir" disabled={ocupado} onClick={() => archivo.current?.click()}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
                {paso === 'clientes' ? `Subir lista de ${v.clientes}` : 'Subir foto de mi lista'}
              </button>
            )}
          </div>
        )}

        {e.fase === 'revision' && e.revision && (
          <Revision revision={e.revision} ocupado={ocupado} onPublicar={() => void flujo.publicar(true)} />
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
