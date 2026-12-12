/**
 * R19–R21: servicio → persona ("con quien sea" primero) → día y hora → nombre y teléfono → listo (+ liga para cancelar).
 * Todo con el vocabulario del negocio. Cada cambio de paso mueve el foco al título del paso y se anuncia (aria-live).
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CrearCitaEntradaEsquema, type CitaCreada, type Disponibilidad, type NegocioPublico } from '@deskathon/shared';
import { api, FalloReserva } from '../datos/api';
import { llaveDelIntento, type Intento, type LlavesIntento } from '../datos/llave';
import { almacenDelNavegador, guardarCita, leerCitas, type CitaGuardada } from '../datos/misCitas';
import { siguienteDiaConLugar } from '../datos/siguienteDia';
import { cuando, diaSemana, diaYHora, dinero, hora, mesCorto, nombreDiaCorto, numeroDia, proximosDias, fechaLarga } from '../datos/tiempo';
import { Aviso, Cargador, Marco, Problema } from './comunes';

type Paso = 'servicio' | 'persona' | 'hora' | 'datos' | 'listo';
const PASOS: Paso[] = ['servicio', 'persona', 'hora', 'datos'];
const CUALQUIERA = 'cualquiera';

const mensajeDe = (e: unknown) => (e instanceof FalloReserva ? e.message : 'Algo salió mal. Intenta de nuevo.');

export function Reservar({ slug }: { slug: string }) {
  const [negocio, setNegocio] = useState<NegocioPublico | null>(null);
  const [falloCarga, setFalloCarga] = useState<FalloReserva | null>(null);
  const [intentoCarga, setIntentoCarga] = useState(0);

  useEffect(() => {
    let vivo = true;
    setFalloCarga(null);
    api.negocio(slug).then(
      (n) => { if (vivo) setNegocio(n); },
      (e: unknown) => { if (vivo) setFalloCarga(e instanceof FalloReserva ? e : new FalloReserva(500, 'INTERNO', mensajeDe(e))); },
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
  return (
    <Marco negocio={negocio.negocio}>
      <Flujo slug={slug} n={negocio} />
    </Marco>
  );
}

function Flujo({ slug, n }: { slug: string; n: NegocioPublico }) {
  const v = n.negocio.vocabulario;
  const zona = n.negocio.zona_horaria;
  const [paso, setPaso] = useState<Paso>('servicio');
  const [servicioId, setServicioId] = useState<string | null>(null);
  const [personaId, setPersonaId] = useState<string>(CUALQUIERA);
  const [fecha, setFecha] = useState<string | null>(null);
  const [inicio, setInicio] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; accion?: { texto: string; hacer: () => void } } | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const [hecha, setHecha] = useState<CitaCreada | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const pasoAnterior = useRef<Paso>('servicio');
  // Llaves de intento: viven aquí (no en Datos) para sobrevivir si el cliente va "Atrás" y regresa.
  const llaves = useRef<LlavesIntento>(new Map());
  const llaveDe = useCallback((i: Intento) => llaveDelIntento(llaves.current, i), []);
  // "Tus citas": las apartadas desde este navegador (solo id, liga, servicio y hora). Las pasadas se borran al leer.
  const [misCitas, setMisCitas] = useState<CitaGuardada[]>(() => {
    const alm = almacenDelNavegador();
    return alm ? leerCitas(alm, slug) : [];
  });

  const servicio = n.servicios.find((s) => s.id === servicioId) ?? null;
  const personasDelServicio = n.personas.filter((p) => n.persona_servicio.some((ps) => ps.persona_id === p.id && ps.servicio_id === servicioId));
  const persona = n.personas.find((p) => p.id === personaId) ?? null;

  const ir = useCallback((p: Paso) => { setPaso(p); }, []);

  // Al cambiar de paso: foco al título y aviso para lectores de pantalla.
  useEffect(() => {
    if (pasoAnterior.current === paso) return; // al abrir la página no se roba el foco
    pasoAnterior.current = paso;
    titulo.current?.focus();
    const i = PASOS.indexOf(paso);
    setAnuncio(i >= 0 ? `Paso ${i + 1} de ${PASOS.length}: ${titulo.current?.textContent ?? ''}` : (titulo.current?.textContent ?? ''));
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [paso]);

  const atras = () => {
    setAviso(null);
    const i = PASOS.indexOf(paso);
    if (i > 0) ir(PASOS[i - 1]!);
  };

  const indice = PASOS.indexOf(paso);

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
          <span className="pasos__cuenta">Paso {indice + 1} de {PASOS.length}</span>
          <span className="pasos__barra" aria-hidden="true"><span style={{ width: `${((indice + 1) / PASOS.length) * 100}%` }} /></span>
        </nav>
      )}

      {aviso && <Aviso texto={aviso.texto} accion={aviso.accion} />}

      <section className="paso" key={paso} aria-labelledby="titulo-paso">
        {paso === 'servicio' && (
          <>
            <h1 id="titulo-paso" ref={titulo} tabIndex={-1} className="titulo">¿Qué {v.servicio} quieres?</h1>
            {misCitas.length > 0 && <TusCitas citas={misCitas} zona={zona} />}
            <ul className="opciones">
              {n.servicios.map((s) => (
                <li key={s.id}>
                  <button type="button" className="opcion" aria-pressed={s.id === servicioId}
                    onClick={() => { setServicioId(s.id); setPersonaId(CUALQUIERA); setInicio(null); ir('persona'); }}>
                    <span className="opcion__nombre">{s.nombre}</span>
                    <span className="opcion__detalle">{s.duracion_min} min</span>
                    <span className="opcion__precio">{dinero(s.precio_centavos, s.moneda)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {paso === 'persona' && servicio && (
          <>
            <h1 id="titulo-paso" ref={titulo} tabIndex={-1} className="titulo">¿Con qué {v.persona}?</h1>
            <p className="bajada">{servicio.nombre} · {servicio.duracion_min} min</p>
            <ul className="opciones">
              <li>
                <button type="button" className="opcion opcion--destacada" aria-pressed={personaId === CUALQUIERA}
                  onClick={() => { setPersonaId(CUALQUIERA); setInicio(null); ir('hora'); }}>
                  <span className="opcion__nombre">Con quien sea</span>
                  <span className="opcion__detalle">Más horas libres</span>
                </button>
              </li>
              {personasDelServicio.map((p) => (
                <li key={p.id}>
                  <button type="button" className="opcion" aria-pressed={p.id === personaId}
                    onClick={() => { setPersonaId(p.id); setInicio(null); ir('hora'); }}>
                    <span className="opcion__inicial" aria-hidden="true">{p.nombre.slice(0, 1)}</span>
                    <span className="opcion__nombre">{p.nombre}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {paso === 'hora' && servicio && (
          <>
            <h1 id="titulo-paso" ref={titulo} tabIndex={-1} className="titulo">¿Qué día y a qué hora?</h1>
            <p className="bajada">{servicio.nombre} · {persona ? `con ${persona.nombre}` : `con quien sea`}</p>
            <ElegirHora
              slug={slug} n={n} servicioId={servicio.id} personaId={personaId} fecha={fecha} setFecha={setFecha}
              onHora={(h) => { setInicio(h); setAviso(null); ir('datos'); }}
            />
          </>
        )}

        {paso === 'datos' && servicio && inicio && (
          <>
            <h1 id="titulo-paso" ref={titulo} tabIndex={-1} className="titulo">¿A nombre de quién?</h1>
            <p className="bajada resumen">
              <b>{servicio.nombre}</b> {persona ? `con ${persona.nombre}` : 'con quien sea'}
              <br />{cuando(inicio, zona)}
            </p>
            <Datos
              slug={slug}
              entrada={{ servicio_id: servicio.id, persona_id: personaId === CUALQUIERA ? null : personaId, inicio }}
              llaveDe={llaveDe}
              onAviso={setAviso}
              onChoque={(texto) => {
                setInicio(null);
                setAviso({ texto });
                ir('hora');
              }}
              onLista={(c) => {
                llaves.current.clear();
                const alm = almacenDelNavegador();
                if (alm) setMisCitas(guardarCita(alm, slug, c));
                setHecha(c); setAviso(null); ir('listo');
              }}
            />
          </>
        )}

        {paso === 'listo' && hecha && <Listo c={hecha} zona={zona} tituloRef={titulo} vocabPersona={v.persona} />}
      </section>
    </div>
  );
}

function ElegirHora(props: {
  slug: string; n: NegocioPublico; servicioId: string; personaId: string;
  fecha: string | null; setFecha: (f: string) => void; onHora: (inicio: string) => void;
}) {
  const { slug, n, servicioId, personaId, fecha, setFecha, onHora } = props;
  const zona = n.negocio.zona_horaria;
  const quienes = personaId === CUALQUIERA
    ? n.persona_servicio.filter((ps) => ps.servicio_id === servicioId).map((ps) => ps.persona_id)
    : [personaId];
  // Se buscan hasta 14 días para "siguiente día con lugar"; la tira muestra 7 (o hasta el día elegido).
  const todos = proximosDias(zona, 14);
  const duracion = n.servicios.find((s) => s.id === servicioId)?.duracion_min ?? 0;
  // Minuto del día de "ahora + 30 min" en la zona: hoy cuenta como cerrado si ya no cabe ninguna cita.
  const [hh = 0, mm = 0] = new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date()).split(':').map(Number);
  const minutoLimiteHoy = hh * 60 + mm + 30;
  const aMin = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return h * 60 + m; };
  const abre = (f: string) => n.horarios.some((h) => h.dia_semana === diaSemana(f) && quienes.includes(h.persona_id)
    && (f !== todos[0] || minutoLimiteHoy + duracion <= aMin(h.cierra)));
  const elegido = fecha && todos.includes(fecha) && abre(fecha) ? fecha : (todos.slice(0, 7).find(abre) ?? null);
  // Si el elegido cae después del día 7, la tira se recorre para que siga visible (siempre 7 días).
  const finTira = Math.max(7, elegido ? todos.indexOf(elegido) + 1 : 7);
  const dias = todos.slice(finTira - 7, finTira);

  const [disp, setDisp] = useState<Disponibilidad | null>(null);
  const [fallo, setFallo] = useState<FalloReserva | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!elegido) return;
    let vivo = true;
    setDisp(null);
    setFallo(null);
    api.disponibilidad(slug, { servicio: servicioId, fecha: elegido, persona: personaId }).then(
      (d) => { if (vivo) setDisp(d); },
      (e: unknown) => { if (vivo) setFallo(e instanceof FalloReserva ? e : new FalloReserva(500, 'INTERNO', mensajeDe(e))); },
    );
    return () => { vivo = false; };
  }, [slug, servicioId, personaId, elegido, intento]);

  const manana = disp?.horas.filter((h) => Number(hora24(h.inicio, zona)) < 12) ?? [];
  const tarde = disp?.horas.filter((h) => Number(hora24(h.inicio, zona)) >= 12) ?? [];

  return (
    <>
      <fieldset className="dias">
        <legend className="visually-hidden">Día</legend>
        {dias.map((f) => {
          const abierto = abre(f);
          return (
            <button key={f} type="button" className="dia" aria-pressed={f === elegido} disabled={!abierto}
              aria-label={`${f === todos[0] ? 'Hoy, ' : f === todos[1] ? 'Mañana, ' : ''}${fechaLarga(f)}${abierto ? '' : ', cerrado'}`}
              onClick={() => setFecha(f)}>
              <span className="dia__semana">{f === todos[0] ? 'Hoy' : nombreDiaCorto(f)}</span>
              <span className="dia__numero">{numeroDia(f)}</span>
              <span className="dia__mes">{mesCorto(f)}</span>
            </button>
          );
        })}
      </fieldset>

      {!elegido && <p className="vacio">No hay días abiertos esta semana.</p>}
      {elegido && fallo && (
        <Aviso texto={fallo.sinRed ? 'No hay conexión. Revisa tu internet.' : fallo.message}
          accion={{ texto: 'Intentar de nuevo', hacer: () => setIntento((x) => x + 1) }} />
      )}
      {elegido && !fallo && !disp && <Cargador texto="Buscando horas libres…" />}
      {elegido && disp && disp.horas.length === 0 && (
        <SinHoras
          key={`${elegido}|${servicioId}|${personaId}`}
          buscar={() => siguienteDiaConLugar(todos, elegido, abre, async (f) =>
            (await api.disponibilidad(slug, { servicio: servicioId, fecha: f, persona: personaId })).horas.length > 0)}
          ir={setFecha}
        />
      )}
      {elegido && disp && disp.horas.length > 0 && (
        <div className="horas" role="group" aria-label={`Horas libres del ${fechaLarga(elegido)}`}>
          {[['Mañana', manana], ['Tarde', tarde]].map(([nombre, lista]) =>
            (lista as Disponibilidad['horas']).length > 0 && (
              <div key={nombre as string} className="horas__grupo">
                <h2 className="horas__titulo">{nombre as string}</h2>
                <ul className="horas__lista">
                  {(lista as Disponibilidad['horas']).map((h) => (
                    <li key={h.inicio}>
                      <button type="button" className="chip" onClick={() => onHora(h.inicio)}>{hora(h.inicio, zona)}</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      )}
    </>
  );
}

/** El día elegido ya no tiene horas: busca el siguiente día con lugar y ofrece un botón para ir. */
function SinHoras({ buscar, ir }: { buscar: () => Promise<string | null>; ir: (f: string) => void }) {
  const [siguiente, setSiguiente] = useState<string | null | undefined>(undefined);
  const buscarRef = useRef(buscar);
  useEffect(() => {
    let vivo = true;
    buscarRef.current().then((f) => { if (vivo) setSiguiente(f); }, () => { if (vivo) setSiguiente(null); });
    return () => { vivo = false; };
  }, []);
  return (
    <div className="sin-horas" role="status">
      <p className="vacio">Ya no quedan horas este día.</p>
      {siguiente === undefined && <Cargador texto="Buscando el siguiente día con lugar…" />}
      {siguiente === null && <p className="vacio">Tampoco hay lugar en las próximas dos semanas.</p>}
      {siguiente && (
        <button type="button" className="boton boton--principal" onClick={() => ir(siguiente)}>
          Ver el siguiente día con lugar: {fechaLarga(siguiente)}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
        </button>
      )}
    </div>
  );
}

/** Citas apartadas desde este navegador, cada una con su liga para cancelar. */
function TusCitas({ citas, zona }: { citas: CitaGuardada[]; zona: string }) {
  return (
    <section className="tus-citas" aria-labelledby="tus-citas-titulo">
      <h2 id="tus-citas-titulo" className="tus-citas__titulo">Tus citas</h2>
      <ul className="tus-citas__lista">
        {citas.map((c) => (
          <li key={c.id} className="tus-citas__cita">
            <span className="tus-citas__que">{c.servicio}, {diaYHora(c.inicio, zona)}</span>
            <a className="tus-citas__cancelar" href={`/cancelar/${encodeURIComponent(c.token)}`}
              aria-label={`Ver o cancelar: ${c.servicio}, ${diaYHora(c.inicio, zona)}`}>Ver o cancelar</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function hora24(instante: string, zona: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', hourCycle: 'h23' }).format(new Date(instante));
}

function Datos(props: {
  slug: string;
  entrada: Intento;
  /** Misma llave mientras no cambien servicio, persona u hora; nueva si cambian. */
  llaveDe: (i: Intento) => string;
  onAviso: (a: { texto: string; accion?: { texto: string; hacer: () => void } } | null) => void;
  onChoque: (texto: string) => void;
  onLista: (c: CitaCreada) => void;
}) {
  const { slug, entrada, llaveDe, onAviso, onChoque, onLista } = props;
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [errores, setErrores] = useState<{ nombre?: string; telefono?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const refNombre = useRef<HTMLInputElement>(null);
  const refTel = useRef<HTMLInputElement>(null);

  const enviar = async (ev?: FormEvent) => {
    ev?.preventDefault();
    if (enviando) return;
    const r = CrearCitaEntradaEsquema.safeParse({ ...entrada, nombre, telefono, llave_intento: llaveDe(entrada) });
    if (!r.success) {
      const e: { nombre?: string; telefono?: string } = {};
      for (const i of r.error.issues) {
        const campo = i.path[0];
        if ((campo === 'nombre' || campo === 'telefono') && !e[campo]) e[campo] = i.message;
      }
      setErrores(e);
      (e.nombre ? refNombre : refTel).current?.focus();
      return;
    }
    setErrores({});
    onAviso(null);
    setEnviando(true);
    try {
      onLista(await api.crearCita(slug, r.data));
    } catch (e) {
      const f = e instanceof FalloReserva ? e : null;
      if (f?.estado === 409) onChoque('Esa hora ya se ocupó mientras elegías. Escoge otra, porfa.');
      else if (f?.sinRed) onAviso({ texto: 'No hay conexión y tu cita no se apartó. Revisa tu internet.', accion: { texto: 'Intentar de nuevo', hacer: () => void enviar() } });
      else if (f?.estado === 400 && f.campos.length) {
        const e2: { nombre?: string; telefono?: string } = {};
        for (const c of f.campos) if (c.campo === 'nombre' || c.campo === 'telefono') e2[c.campo] = c.mensaje;
        setErrores(e2);
        onAviso({ texto: f.message });
      } else onAviso({ texto: mensajeDe(e) });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="formulario" onSubmit={enviar} noValidate>
      <div className="campo">
        <label htmlFor="nombre">Tu nombre</label>
        <input id="nombre" ref={refNombre} name="nombre" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)}
          aria-invalid={!!errores.nombre} aria-describedby={errores.nombre ? 'nombre-error' : undefined} maxLength={120} />
        {errores.nombre && <p id="nombre-error" className="campo__error">{errores.nombre}</p>}
      </div>
      <div className="campo">
        <label htmlFor="telefono">Tu celular</label>
        <input id="telefono" ref={refTel} name="telefono" type="tel" inputMode="tel" autoComplete="tel-national" value={telefono}
          onChange={(e) => setTelefono(e.target.value)} placeholder="33 1234 5678"
          aria-invalid={!!errores.telefono} aria-describedby={errores.telefono ? 'telefono-error telefono-ayuda' : 'telefono-ayuda'} />
        <p id="telefono-ayuda" className="campo__ayuda">10 dígitos. Solo para tu cita.</p>
        {errores.telefono && <p id="telefono-error" className="campo__error">{errores.telefono}</p>}
      </div>
      <button type="submit" className="boton boton--principal boton--ancho" disabled={enviando} aria-busy={enviando}>
        {enviando ? 'Apartando…' : 'Apartar mi cita'}
      </button>
    </form>
  );
}

function Listo({ c, zona, tituloRef, vocabPersona }: { c: CitaCreada; zona: string; tituloRef: React.RefObject<HTMLHeadingElement | null>; vocabPersona: string }) {
  const liga = `${location.origin}/cancelar/${encodeURIComponent(c.token_cancelar)}`;
  const [copiada, setCopiada] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(liga); setCopiada(true); } catch { setCopiada(false); }
  };
  return (
    <div className="listo">
      <h1 id="titulo-paso" ref={tituloRef} tabIndex={-1} className="titulo titulo--grande">¡Ya quedó!</h1>
      <dl className="ficha">
        <div><dt>Cuándo</dt><dd>{cuando(c.cita.inicio, zona)}</dd></div>
        <div><dt>Qué</dt><dd>{c.cita.servicio.nombre}</dd></div>
        <div><dt>{vocabPersona.charAt(0).toUpperCase() + vocabPersona.slice(1)}</dt><dd>{c.cita.persona.nombre}</dd></div>
        <div><dt>Precio</dt><dd>{dinero(c.cita.precio_centavos)}</dd></div>
      </dl>
      <div className="cancelar-liga">
        <p className="cancelar-liga__titulo">¿Se te complica? Cancela aquí</p>
        <p className="cancelar-liga__nota">Guarda esta liga. En este celular también queda en «Tus citas».</p>
        <a className="cancelar-liga__url" href={liga}>{liga}</a>
        <button type="button" className="boton boton--chico" onClick={copiar}>{copiada ? 'Liga copiada' : 'Copiar liga'}</button>
        <p className="visually-hidden" aria-live="polite">{copiada ? 'Liga copiada' : ''}</p>
      </div>
    </div>
  );
}
