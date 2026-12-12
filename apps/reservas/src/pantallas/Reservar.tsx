/**
 * T-022 · Reserva estilo calendario: calendario del mes (días con lugar resaltados) → horas libres de ese día →
 * preguntas UNA POR PANTALLA (servicio, con quién, nombre, WhatsApp; se saltan las que no hacen falta) →
 * confirmar → ¡Listo! (+ liga para cancelar). Todo con el vocabulario del negocio.
 * La lógica de pasos y saltos vive en datos/pasos.ts. Cada cambio de paso mueve el foco al título y se anuncia.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CrearCitaEntradaEsquema, type CitaCreada, type Disponibilidad, type NegocioPublico } from '@deskathon/shared';
import { api, FalloReserva } from '../datos/api';
import { llaveDelIntento, type LlavesIntento } from '../datos/llave';
import { cuando, diaSemana, dinero, fechaLarga, hora, proximosDias } from '../datos/tiempo';
import {
  anterior, celdasDelMes, CUALQUIERA, DIAS_VENTANA, estadoDeDia, mesesDe, mesInicial, nombreValido, pasosDe, pendiente,
  personasLibres, preguntasDe, respuestasIniciales, servicioBase, serviciosQueCaben, telefonoValido, trasContestar,
  type EstadoDia, type Paso, type Pregunta, type Respuestas,
} from '../datos/pasos';
import { Aviso, Cargador, Marco, Problema } from './comunes';

const mensajeDe = (e: unknown) => (e instanceof FalloReserva ? e.message : 'Algo salió mal. Intenta de nuevo.');
const comoFallo = (e: unknown) => (e instanceof FalloReserva ? e : new FalloReserva(500, 'INTERNO', mensajeDe(e)));
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function Reservar({ slug }: { slug: string }) {
  const [negocio, setNegocio] = useState<NegocioPublico | null>(null);
  const [falloCarga, setFalloCarga] = useState<FalloReserva | null>(null);
  const [intentoCarga, setIntentoCarga] = useState(0);

  useEffect(() => {
    let vivo = true;
    setFalloCarga(null);
    api.negocio(slug).then(
      (n) => { if (vivo) setNegocio(n); },
      (e: unknown) => { if (vivo) setFalloCarga(comoFallo(e)); },
    );
    return () => { vivo = false; };
  }, [slug, intentoCarga]);

  useEffect(() => { if (negocio) document.title = `Aparta tu cita · ${negocio.negocio.nombre}`; }, [negocio]);

  if (falloCarga) {
    const noExiste = falloCarga.estado === 404;
    return (
      <Marco>
        {noExiste ? (
          <Problema titulo="No encontramos este negocio" texto="Revisa la liga: puede que tenga un error o que el negocio ya no reciba citas aquí." />
        ) : falloCarga.sinRed ? (
          <Problema titulo="Sin conexión" texto="No pudimos abrir la agenda. Revisa tu internet." accion={{ texto: 'Intentar de nuevo', hacer: () => setIntentoCarga((i) => i + 1) }} />
        ) : (
          <Problema titulo="No pudimos abrir la agenda" texto={falloCarga.message} accion={{ texto: 'Intentar de nuevo', hacer: () => setIntentoCarga((i) => i + 1) }} />
        )}
      </Marco>
    );
  }
  if (!negocio) return <Marco><Cargador texto="Abriendo la agenda…" /></Marco>;
  if (!negocio.servicios.length) {
    return <Marco negocio={negocio.negocio}><Problema titulo="Aún no hay citas aquí" texto="Este negocio todavía no abre su agenda." /></Marco>;
  }
  return (
    <Marco negocio={negocio.negocio}>
      <Flujo slug={slug} n={negocio} />
    </Marco>
  );
}

type AvisoFlujo = { texto: string; accion?: { texto: string; hacer: () => void } } | null;

/** Consulta de disponibilidad con caché (una promesa por servicio y día; se olvida el día si hubo choque). */
function useDisponibilidad(slug: string) {
  const cache = useRef(new Map<string, Promise<Disponibilidad>>());
  const pedir = useCallback((servicio: string, fecha: string) => {
    const k = `${servicio}|${fecha}`;
    let p = cache.current.get(k);
    if (!p) {
      p = api.disponibilidad(slug, { servicio, fecha, persona: CUALQUIERA });
      p.catch(() => cache.current.delete(k)); // si falla, el siguiente intento vuelve a preguntar
      cache.current.set(k, p);
    }
    return p;
  }, [slug]);
  const olvidarDia = useCallback((fecha: string) => {
    for (const k of [...cache.current.keys()]) if (k.endsWith(`|${fecha}`)) cache.current.delete(k);
  }, []);
  return { pedir, olvidarDia };
}

function Flujo({ slug, n }: { slug: string; n: NegocioPublico }) {
  const v = n.negocio.vocabulario;
  const zona = n.negocio.zona_horaria;
  const pasos = useMemo(() => pasosDe(n), [n]);
  const preguntas = useMemo(() => preguntasDe(n), [n]);
  const base = useMemo(() => servicioBase(n)!, [n]);
  const { pedir, olvidarDia } = useDisponibilidad(slug);

  const [paso, setPaso] = useState<Paso>('calendario');
  const [fecha, setFecha] = useState<string | null>(null);
  const [inicio, setInicio] = useState<string | null>(null);
  const [r, setR] = useState<Respuestas>(() => respuestasIniciales(n));
  /** Disponibilidad del día elegido, por servicio (para saber qué cabe y quién está libre). */
  const [disps, setDisps] = useState<Record<string, Disponibilidad | undefined>>({});
  const [aviso, setAviso] = useState<AvisoFlujo>(null);
  const [anuncio, setAnuncio] = useState('');
  const [hecha, setHecha] = useState<CitaCreada | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState<{ nombre?: string; telefono?: string }>({});
  const [recarga, setRecarga] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const pasoAnterior = useRef<Paso>('calendario');
  // Llaves de intento: misma llave en cada reintento del mismo servicio + persona + hora (datos/llave.ts).
  const llaves = useRef<LlavesIntento>(new Map());

  // ── Calendario: días con lugar (servicio más común, con quien sea) ──
  const dias = useMemo(() => proximosDias(zona, DIAS_VENTANA), [zona]);
  const abre = useCallback((f: string) => n.horarios.some((h) => h.dia_semana === diaSemana(f)), [n]);
  const [dispDias, setDispDias] = useState<Record<string, Disponibilidad | 'error'>>({});
  useEffect(() => {
    let vivo = true;
    for (const f of dias) {
      if (!abre(f)) continue;
      pedir(base, f).then(
        (d) => { if (vivo) setDispDias((x) => ({ ...x, [f]: d })); },
        () => { if (vivo) setDispDias((x) => ({ ...x, [f]: 'error' })); },
      );
    }
    return () => { vivo = false; };
  }, [dias, base, abre, pedir, recarga]);
  const estado = useMemo(() => {
    const e: Record<string, EstadoDia> = {};
    for (const f of dias) e[f] = estadoDeDia(true, dispDias[f], abre(f));
    return e;
  }, [dias, dispDias, abre]);

  // ── Día elegido: disponibilidad de todos los servicios ese día ──
  const cargarDia = useCallback(async (f: string) => {
    const res = await Promise.allSettled(n.servicios.map((s) => pedir(s.id, f)));
    const out: Record<string, Disponibilidad | undefined> = {};
    n.servicios.forEach((s, i) => { const x = res[i]!; out[s.id] = x.status === 'fulfilled' ? x.value : undefined; });
    return out;
  }, [n, pedir]);
  useEffect(() => {
    if (!fecha) return;
    let vivo = true;
    setDisps({});
    cargarDia(fecha).then((d) => { if (vivo) setDisps(d); });
    return () => { vivo = false; };
  }, [fecha, cargarDia, recarga]);

  const contexto = useCallback((rr: Respuestas, ds = disps, ini = inicio) => {
    if (!ini) return { caben: [], libres: [] };
    return {
      caben: serviciosQueCaben(n, ds, ini).map((s) => s.id),
      libres: personasLibres(n, rr.servicioId ? ds[rr.servicioId] : undefined, ini).map((p) => p.id),
    };
  }, [n, disps, inicio]);

  // Al cambiar de paso: foco al título y aviso para lectores de pantalla.
  useEffect(() => {
    if (pasoAnterior.current === paso) return; // al abrir la página no se roba el foco
    pasoAnterior.current = paso;
    titulo.current?.focus();
    const i = pasos.indexOf(paso);
    const t = titulo.current?.textContent ?? '';
    setAnuncio(i >= 0 ? `Paso ${i + 1} de ${pasos.length}: ${t}` : t);
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [paso, pasos]);

  const atras = () => {
    vuelta.current++;
    setAviso(null);
    const a = anterior(pasos, paso);
    if (a) setPaso(a);
  };

  /** Cuenta cada elección de día u hora: si la persona se movió mientras cargaba, el resultado viejo se ignora. */
  const vuelta = useRef(0);
  const pasoActual = useRef(paso);
  pasoActual.current = paso;

  const elegirDia = (f: string) => { vuelta.current++; setAviso(null); setFecha(f); setInicio(null); setPaso('horas'); };

  const elegirHora = async (h: string) => {
    const mia = ++vuelta.current;
    setAviso(null);
    setInicio(h);
    const ds = fecha ? await cargarDia(fecha) : disps;
    if (mia !== vuelta.current || pasoActual.current !== 'horas') return; // tocó Atrás u otra hora mientras cargaba
    setDisps(ds);
    setPaso(pendiente(preguntas, r, contexto(r, ds, h)));
  };

  /** La hora elegida ya no tiene ningún servicio que quepa: de vuelta a las horas con una frase. */
  const horaPerdida = useCallback(() => {
    if (fecha) olvidarDia(fecha);
    setDispDias((x) => { const y = { ...x }; if (fecha) delete y[fecha]; return y; });
    setInicio(null);
    setRecarga((x) => x + 1);
    setAviso({ texto: 'Esa hora ya no está; elige otra.' });
    setPaso('horas');
  }, [fecha, olvidarDia]);

  const contestar = (q: Pregunta, cambio: Partial<Respuestas>) => {
    const nuevas = { ...r, ...cambio };
    // Si cambia el servicio, la persona elegida puede ya no estar libre: se vuelve a preguntar.
    if (cambio.servicioId && cambio.servicioId !== r.servicioId && preguntas.includes('persona')) {
      const libres = contexto(nuevas).libres;
      if (nuevas.personaId && nuevas.personaId !== CUALQUIERA && !libres.includes(nuevas.personaId)) nuevas.personaId = null;
    }
    setR(nuevas);
    setErrores({});
    setPaso(trasContestar(preguntas, q, nuevas, contexto(nuevas)));
  };

  const apartar = async () => {
    if (enviando || !inicio || !r.servicioId) return;
    const entrada = { servicio_id: r.servicioId, persona_id: r.personaId === CUALQUIERA ? null : r.personaId, inicio };
    const datos = CrearCitaEntradaEsquema.safeParse({
      ...entrada, nombre: r.nombre, telefono: r.telefono, llave_intento: llaveDelIntento(llaves.current, entrada),
    });
    if (!datos.success) { setPaso(pendiente(preguntas, r, contexto(r))); return; }
    setAviso(null);
    setEnviando(true);
    try {
      const c = await api.crearCita(slug, datos.data);
      llaves.current.clear();
      setHecha(c);
      setPaso('listo');
    } catch (e) {
      const f = e instanceof FalloReserva ? e : null;
      if (f?.estado === 409) {
        // R6: una frase y de vuelta a las horas, sin perder las respuestas.
        if (fecha) olvidarDia(fecha);
        setDispDias((x) => { const y = { ...x }; if (fecha) delete y[fecha]; return y; });
        setInicio(null);
        setRecarga((x) => x + 1);
        setAviso({ texto: 'Esa hora se acaba de ocupar. Elige otra; tus respuestas siguen aquí.' });
        setPaso('horas');
      } else if (f?.sinRed) {
        setAviso({ texto: 'No hay conexión y tu cita no se apartó.', accion: { texto: 'Intentar de nuevo', hacer: () => void apartar() } });
      } else if (f?.estado === 400 && f.campos.length) {
        const e2: { nombre?: string; telefono?: string } = {};
        for (const c of f.campos) if (c.campo === 'nombre' || c.campo === 'telefono') e2[c.campo] = c.mensaje;
        setErrores(e2);
        if (e2.nombre) setPaso('nombre'); else if (e2.telefono) setPaso('whatsapp'); else setAviso({ texto: f.message });
      } else setAviso({ texto: mensajeDe(e) });
    } finally {
      setEnviando(false);
    }
  };

  const cabenAhora = paso === 'servicio' && inicio ? serviciosQueCaben(n, disps, inicio) : null;
  useEffect(() => { if (cabenAhora && cabenAhora.length === 0) horaPerdida(); }, [cabenAhora, horaPerdida]);

  const indice = pasos.indexOf(paso);
  const servicio = n.servicios.find((s) => s.id === r.servicioId) ?? null;
  const persona = n.personas.find((p) => p.id === r.personaId) ?? null;
  const conQuien = persona ? persona.nombre : 'Quien esté libre';
  // Función (no componente) para que el título no se vuelva a montar en cada render y no pierda el foco.
  const T = (texto: string, grande = false) => (
    <h1 id="titulo-paso" ref={titulo} tabIndex={-1} className={grande ? 'titulo titulo--grande' : 'titulo'}>{texto}</h1>
  );
  const resumenHora = inicio ? <p className="bajada resumen"><b>{mayuscula(cuando(inicio, zona))}</b></p> : null;

  return (
    <div className="flujo">
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">{anuncio}</p>
      {indice >= 0 && (
        <nav className="pasos" aria-label="Avance">
          {indice > 0 ? (
            <button type="button" className="boton boton--claro pasos__atras" onClick={atras}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
              Atrás
            </button>
          ) : <span />}
          <span className="pasos__cuenta">Paso {indice + 1} de {pasos.length}</span>
          <span className="pasos__barra" aria-hidden="true"><span style={{ width: `${((indice + 1) / pasos.length) * 100}%` }} /></span>
        </nav>
      )}

      {aviso && <Aviso texto={aviso.texto} accion={aviso.accion} />}

      <section className="paso" key={paso} aria-labelledby="titulo-paso">
        {paso === 'calendario' && (
          <>
            {T('¿Qué día te queda?')}
            <Calendario dias={dias} estado={estado} elegido={fecha} onDia={elegirDia} onReintentar={() => setRecarga((x) => x + 1)} />
          </>
        )}

        {paso === 'horas' && fecha && (
          <>
            {T('¿A qué hora?')}
            <p className="bajada resumen"><b>{mayuscula(fechaLarga(fecha))}</b></p>
            <Horas disp={dispDias[fecha]} zona={zona} elegida={inicio} onHora={(h) => void elegirHora(h)}
              onReintentar={() => { olvidarDia(fecha); setDispDias((x) => { const y = { ...x }; delete y[fecha]; return y; }); setRecarga((x) => x + 1); }}
              onOtroDia={() => setPaso('calendario')} />
          </>
        )}

        {paso === 'servicio' && inicio && (
          <>
            {T('¿Qué te vas a hacer?')}
            {resumenHora}
            <ul className="opciones">
              {(cabenAhora ?? []).map((s) => (
                <li key={s.id}>
                  <button type="button" className="opcion" aria-pressed={s.id === r.servicioId} onClick={() => contestar('servicio', { servicioId: s.id })}>
                    <span className="opcion__nombre">{s.nombre}</span>
                    <span className="opcion__detalle">{s.duracion_min} min</span>
                    <span className="opcion__precio">{dinero(s.precio_centavos, s.moneda)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {paso === 'persona' && inicio && (
          <>
            {T('¿Con quién?')}
            {resumenHora}
            <ul className="opciones">
              <li>
                <button type="button" className="opcion opcion--destacada" aria-pressed={r.personaId === CUALQUIERA}
                  onClick={() => contestar('persona', { personaId: CUALQUIERA })}>
                  <span className="opcion__nombre">Con quien esté libre</span>
                  <span className="opcion__detalle">Cualquier {v.persona} disponible</span>
                </button>
              </li>
              {personasLibres(n, r.servicioId ? disps[r.servicioId] : undefined, inicio).map((p) => (
                <li key={p.id}>
                  <button type="button" className="opcion" aria-pressed={p.id === r.personaId} onClick={() => contestar('persona', { personaId: p.id })}>
                    <span className="opcion__inicial" aria-hidden="true">{p.nombre.slice(0, 1)}</span>
                    <span className="opcion__nombre">{p.nombre}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {paso === 'nombre' && (
          <>
            {T('¿Cómo te llamas?')}
            <Campo id="nombre" etiqueta="Tu nombre" inicial={r.nombre} autoComplete="name" maxLength={120}
              error={errores.nombre} validar={(t) => (nombreValido(t) ? null : 'Escribe tu nombre.')}
              onListo={(t) => contestar('nombre', { nombre: t.trim() })} />
          </>
        )}

        {paso === 'whatsapp' && (
          <>
            {T('¿Tu WhatsApp?')}
            <p className="bajada">Para recordarte tu cita.</p>
            <Campo id="telefono" etiqueta="Tu WhatsApp" inicial={r.telefono} tipo="tel" autoComplete="tel-national" placeholder="33 1234 5678"
              error={errores.telefono} validar={(t) => (telefonoValido(t) ? null : 'Son 10 dígitos.')}
              onListo={(t) => contestar('whatsapp', { telefono: t })} />
          </>
        )}

        {paso === 'confirmar' && inicio && servicio && (
          <>
            {T('¿Te la apartamos?')}
            <dl className="ficha">
              <div><dt>Cuándo</dt><dd>{cuando(inicio, zona)}</dd></div>
              <div><dt>Qué</dt><dd>{servicio.nombre} · {dinero(servicio.precio_centavos, servicio.moneda)}</dd></div>
              <div><dt>Con quién</dt><dd>{conQuien}</dd></div>
              <div><dt>A nombre de</dt><dd>{r.nombre}</dd></div>
            </dl>
            <button type="button" className="boton boton--principal boton--ancho" onClick={() => void apartar()} disabled={enviando} aria-busy={enviando}>
              {enviando ? 'Apartando…' : 'Apartar mi cita'}
            </button>
          </>
        )}

        {paso === 'listo' && hecha && <Listo c={hecha} zona={zona} titulo={T('¡Listo!', true)} vocabPersona={v.persona} />}
      </section>
    </div>
  );
}

const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DIAS_SEMANA_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const nombreMes = (mes: string) =>
  new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`));

function Calendario(props: {
  dias: string[]; estado: Record<string, EstadoDia>; elegido: string | null; onDia: (f: string) => void; onReintentar: () => void;
}) {
  const { dias, estado, elegido, onDia, onReintentar } = props;
  const meses = mesesDe(dias);
  const cargando = dias.some((d) => estado[d] === 'cargando');
  const [mes, setMes] = useState<string | null>(null);
  // El mes se decide cuando ya se sabe qué días tienen lugar (y no se mueve después).
  const visto = mes ?? (cargando ? meses[0]! : mesInicial(dias, estado));
  const i = meses.indexOf(visto);
  const hayLugar = dias.some((d) => estado[d] === 'libre' || estado[d] === 'error');
  const huboError = dias.some((d) => estado[d] === 'error');

  return (
    <div className="calendario">
      <div className="calendario__cabeza">
        <h2 className="calendario__mes" aria-live="polite">{mayuscula(nombreMes(visto))}</h2>
        {meses.length > 1 && (
          <div className="calendario__flechas">
            <button type="button" className="boton boton--claro calendario__flecha" disabled={i <= 0} onClick={() => setMes(meses[i - 1]!)} aria-label="Mes anterior">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button type="button" className="boton boton--claro calendario__flecha" disabled={i >= meses.length - 1} onClick={() => setMes(meses[i + 1]!)} aria-label="Mes siguiente">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
        )}
      </div>
      <div className="calendario__rejilla" role="group" aria-label={`Días de ${nombreMes(visto)}`}>
        {DIAS_SEMANA.map((d, k) => <span key={k} className="calendario__semana" aria-hidden="true">{d}</span>)}
        {celdasDelMes(visto).map((f, k) => {
          if (!f) return <span key={`h${k}`} aria-hidden="true" />;
          const e: EstadoDia = estado[f] ?? 'fuera';
          const tocable = e === 'libre' || e === 'error';
          const dia = Number(f.slice(8));
          const hoy = f === dias[0];
          const semana = DIAS_SEMANA_LARGO[(new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7];
          return (
            <button key={f} type="button" className={`cal-dia cal-dia--${e}${hoy ? ' cal-dia--hoy' : ''}`}
              disabled={!tocable} aria-pressed={f === elegido}
              aria-label={`${hoy ? 'Hoy, ' : ''}${semana} ${dia}${e === 'libre' ? ', con lugar' : e === 'cargando' ? ', revisando' : e === 'error' ? ', no pudimos revisarlo; tócalo para intentar de nuevo' : ', sin lugar'}`}
              onClick={() => onDia(f)}>
              {dia}
            </button>
          );
        })}
      </div>
      {cargando && <Cargador texto="Buscando días con lugar…" />}
      {!cargando && !hayLugar && <p className="vacio" role="status">No quedan lugares en las próximas dos semanas.</p>}
      {!cargando && huboError && <Aviso texto="Algunos días no cargaron." accion={{ texto: 'Revisar otra vez', hacer: onReintentar }} />}
      {!cargando && hayLugar && (
        <p className="calendario__guia" aria-hidden="true"><span className="calendario__punto" /> Con lugar</p>
      )}
    </div>
  );
}

function Horas(props: {
  disp: Disponibilidad | 'error' | undefined; zona: string; elegida: string | null;
  onHora: (inicio: string) => void; onReintentar: () => void; onOtroDia: () => void;
}) {
  const { disp, zona, elegida, onHora, onReintentar, onOtroDia } = props;
  if (disp === 'error') return <Aviso texto="No pudimos ver las horas de este día." accion={{ texto: 'Intentar de nuevo', hacer: onReintentar }} />;
  if (!disp) return <Cargador texto="Buscando horas libres…" />;
  if (!disp.horas.length) {
    return (
      <div className="acciones">
        <p className="vacio" role="status">Ya no quedan horas este día.</p>
        <button type="button" className="boton" onClick={onOtroDia}>Elegir otro día</button>
      </div>
    );
  }
  const h24 = (i: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', hourCycle: 'h23' }).format(new Date(i)));
  const grupos: [string, Disponibilidad['horas']][] = [
    ['Mañana', disp.horas.filter((h) => h24(h.inicio) < 12)],
    ['Tarde', disp.horas.filter((h) => h24(h.inicio) >= 12)],
  ];
  return (
    <div className="horas" role="group" aria-label="Horas libres">
      {grupos.map(([nombre, lista]) => lista.length > 0 && (
        <div key={nombre} className="horas__grupo">
          <h2 className="horas__titulo">{nombre}</h2>
          <ul className="horas__lista">
            {lista.map((h) => (
              <li key={h.inicio}>
                <button type="button" className="chip" aria-pressed={elegida !== null && Date.parse(elegida) === Date.parse(h.inicio)} onClick={() => onHora(h.inicio)}>
                  {hora(h.inicio, zona)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Una pregunta de texto: un campo grande y "Siguiente". Enter también avanza. */
function Campo(props: {
  id: string; etiqueta: string; inicial: string; tipo?: 'text' | 'tel'; autoComplete: string; placeholder?: string; maxLength?: number;
  error?: string; validar: (t: string) => string | null; onListo: (t: string) => void;
}) {
  const { id, etiqueta, inicial, tipo = 'text', autoComplete, placeholder, maxLength, validar, onListo } = props;
  const [valor, setValor] = useState(inicial);
  const [error, setError] = useState<string | null>(props.error ?? null);
  const ref = useRef<HTMLInputElement>(null);
  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    const e = validar(valor);
    if (e) { setError(e); ref.current?.focus(); return; }
    onListo(valor);
  };
  return (
    <form className="formulario" onSubmit={enviar} noValidate>
      <div className="campo">
        <label htmlFor={id} className="visually-hidden">{etiqueta}</label>
        <input id={id} ref={ref} name={id} type={tipo} inputMode={tipo === 'tel' ? 'tel' : undefined} autoComplete={autoComplete}
          value={valor} onChange={(e) => { setValor(e.target.value); if (error) setError(null); }} placeholder={placeholder} maxLength={maxLength}
          aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} />
        {error && <p id={`${id}-error`} className="campo__error" role="alert">{error}</p>}
      </div>
      <button type="submit" className="boton boton--principal boton--ancho">Siguiente</button>
    </form>
  );
}

function Listo({ c, zona, titulo, vocabPersona }: { c: CitaCreada; zona: string; titulo: ReactNode; vocabPersona: string }) {
  const liga = `${location.origin}/cancelar/${encodeURIComponent(c.token_cancelar)}`;
  const [copiada, setCopiada] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(liga); setCopiada(true); } catch { setCopiada(false); }
  };
  return (
    <div className="listo">
      {titulo}
      <dl className="ficha">
        <div><dt>Cuándo</dt><dd>{cuando(c.cita.inicio, zona)}</dd></div>
        <div><dt>Qué</dt><dd>{c.cita.servicio.nombre}</dd></div>
        <div><dt>{mayuscula(vocabPersona)}</dt><dd>{c.cita.persona.nombre}</dd></div>
      </dl>
      <div className="cancelar-liga">
        <p className="cancelar-liga__titulo">¿Se te complica? Cancela aquí</p>
        <p className="cancelar-liga__nota">Guarda esta liga: solo la verás ahora.</p>
        <a className="cancelar-liga__url" href={liga}>{liga}</a>
        <button type="button" className="boton boton--chico" onClick={copiar}>{copiada ? 'Liga copiada' : 'Copiar liga'}</button>
        <p className="visually-hidden" aria-live="polite">{copiada ? 'Liga copiada' : ''}</p>
      </div>
    </div>
  );
}
