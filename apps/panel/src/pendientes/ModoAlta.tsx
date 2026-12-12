/**
 * T-046 · Modo onboarding a pantalla completa, dentro del panel (R1–R13).
 *   1. Elegir: ¿hablando o escribiendo? (o "ahora no": todo queda pendiente).
 *   2. Una pregunta a la vez, armada palabra por palabra, con "Para después".
 *      Si la pregunta pide un archivo, se abre la ventana para arrastrarlo (o tocar para elegir).
 *   3. Al terminar (o "Terminar después"/"Ahora no") el panel se abre DE INMEDIATO (Eddy 12 dic): sin pantalla de cierre,
 *      como mucho un "¡Listo!" de ~1 s con la voz IQUORA mientras ya se ve el panel. Lo pendiente lo dice el aviso del panel.
 * Voz (T-047): /pro = voz IQUORA (ElevenLabs TTS por /decir) + oído Whisper (/oir); /gratis = solo oído (la pregunta
 * se lee en pantalla). Si algo falla, la voz y el oído del navegador.
 * En la demo todo queda en este navegador; fuera de la demo, los archivos van al Lector (/alta/archivos).
 * T-056 (Eddy: "que sea la IA tal cual haciendo el onboarding"): fuera de /gratis, la plática la conduce la IA
 * (agente de ElevenLabs con prompt de modo alta y herramientas, useAltaIA): por voz o por escrito. Si la IA no abre o
 * se cae, sigue el flujo de arriba (frases fijas + Whisper, o el formulario): nunca se queda muda.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { DEMO } from '../app/demo';
import { HAY_API } from '../config';
import { useGastoDemo } from '../asistente/useGastoDemo';
import { crearApiAlta } from '../alta/api';
import { revisarArchivo } from '../alta/archivo';
import { FlujoAlta } from '../alta/flujo';
import { LoQueLei } from '../alta/LoQueLei';
import { decirSuelto, hayOido, pedirAudio, useVozPlatica } from '../alta/useVozPlatica';
import { OrbeParticulas } from '../orbe/OrbeParticulas';
import { TextoArmado } from '../escenas/textoArmado';
import { CURVA, DUR } from '../escenas/coreografia';
import { useSinMovimiento } from '../graficas/movimiento';
import { contestada, contestar, contestarVarias, cuantos, pendientes, recibirArchivo, saltar, type ModoAlta as Modo, type TiendaPendientes } from './estado';
import { faltan, primeraSinContestar } from './altaIA';
import { precalentarAltaIA, useAltaIA } from './useAltaIA';
import { esListo, esParaDespues, esRepetir, esRuido, esSi, opcionesOidas, opcionOida, type PreguntaAlta } from './preguntas';
import { fraseFin as cierre } from './frases';
import { VentanaArchivos } from './VentanaArchivos';
import '../alta/alta.css';
import './pendientes.css';

interface Props {
  tienda: TiendaPendientes;
  preguntas: PreguntaAlta[];
  vocabulario: Vocabulario;
  /** true = primera vez: se pregunta voz o texto. false = viene del aviso de pendientes. */
  primeraVez: boolean;
  onCerrar: () => void;
}

/** platica = la IA conduce (T-056); pregunta = respaldo de preguntas fijas. */
type Fase = 'elegir' | 'platica' | 'pregunta' | 'fin';

/** /gratis no gasta en IA: va directo a las preguntas fijas. */
const CON_IA = DEMO !== 'gratis';

export function ModoAlta({ tienda, preguntas, vocabulario, primeraVez, onCerrar }: Props) {
  const estado = useSyncExternalStore(tienda.oir, tienda.leer);
  const quieto = useSinMovimiento();
  // La fila se fija al abrir: solo lo que estaba pendiente (R8).
  const [fila] = useState(() => pendientes(tienda.estado, preguntas).map((p) => p.id));
  const [i, setI] = useState(0);
  const [conIA, setConIA] = useState(CON_IA);
  const [fase, setFase] = useState<Fase>(primeraVez || !tienda.estado.modo ? 'elegir' : fila.length ? (CON_IA ? 'platica' : 'pregunta') : 'fin');
  /** T-056 · La pregunta de archivo que pidió la IA (para la ventana). */
  const [archivoIA, setArchivoIA] = useState<PreguntaAlta | null>(null);
  const [modo, setModo] = useState<Modo>(tienda.estado.modo ?? 'texto');
  const [ventana, setVentana] = useState(false);
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  /** T-053 · Lo que entendió la voz, esperando el "sí" (con la voz o con un toque). */
  const [propuesta, setPropuesta] = useState<string | null>(null);
  /** T-053 · Opciones marcadas en una pregunta de varias. */
  const [elegidas, setElegidas] = useState<string[]>([]);
  const propuestaRef = useRef<string | null>(null);
  const proponer = (t: string | null) => { propuestaRef.current = t; setPropuesta(t); if (t !== null) setTexto(t); };

  const q: PreguntaAlta | undefined = preguntas.find((p) => p.id === fila[i]);
  /** La pregunta de la ventana de archivos: la que pidió la IA o la del respaldo. */
  const qv: PreguntaAlta | undefined = fase === 'platica' ? archivoIA ?? undefined : q;
  const recibidos = qv ? estado.archivos[qv.id] ?? [] : [];
  const quedan = cuantos(estado, preguntas).total;

  // Fuera de la demo: el Lector de verdad (si no hay sesión del alta, el archivo queda como recibido y se sigue).
  const flujo = useMemo(() => (!DEMO && HAY_API ? new FlujoAlta(crearApiAlta()) : null), []);
  const oirAlta = useMemo(() => (f: () => void) => flujo?.oir(f) ?? (() => {}), [flujo]);
  const alta = useSyncExternalStore(oirAlta, () => flujo?.estado ?? null);
  useEffect(() => { void flujo?.iniciar(); }, [flujo]);
  const leidos = useMemo(
    () => (alta?.leido ? (alta.avance?.datos ?? []).filter((d) => alta.leido!.nuevas.includes(d.id) && d.estado === 'propuesto') : []),
    [alta?.leido, alta?.avance],
  );

  const gasto = useGastoDemo(DEMO === 'pro');

  const siguiente = () => {
    propuestaRef.current = null;
    setPropuesta(null);
    setElegidas([]);
    setTexto('');
    setAviso(null);
    setVentana(false);
    if (i + 1 < fila.length) setI(i + 1);
    else setFase('fin');
  };
  const responder = (t: string) => {
    if (!q || !t.trim()) return;
    // Varias a la vez: se guardan como lista (lo que no sea una opción conocida queda como texto).
    const lista = q.multiple ? opcionesOidas(t, q.opciones ?? []) : [];
    tienda.cambiar((e) => (lista.length ? contestarVarias(e, q.id, lista) : contestar(e, q.id, t)));
    siguiente();
  };
  const alternarOpcion = (o: string) => setElegidas((l) => {
    const n = l.includes(o) ? l.filter((x) => x !== o) : [...l, o];
    return (q?.opciones ?? []).filter((x) => n.includes(x));
  });
  const despues = () => {
    if (!q) return;
    tienda.cambiar((e) => saltar(e, q.id));
    siguiente();
  };

  const sigQ = preguntas.find((p) => p.id === fila[i + 1]);

  const voz = useVozPlatica({
    // Solo la pregunta: nada de frases de más ("¿sigues ahí?"). El cierre va aparte (decirSuelto) con el panel ya visible.
    frase: () => (fase === 'pregunta' && q ? q.dice ?? q.texto : ''),
    siguiente: () => (fase === 'pregunta' && sigQ ? sigQ.dice ?? sigQ.texto : ''),
    escuchar: () => fase === 'pregunta',
    // T-053 (Eddy: "avanza solo"): el ruido no cuenta, y lo entendido se confirma ("¿Así? Sí / Repetir") antes de seguir.
    alOir: async (t) => {
      if (!q || esRuido(t)) return;
      const p = propuestaRef.current;
      if (p !== null) {
        if (esSi(t)) { proponer(null); responder(p); return; }
        if (esRepetir(t)) { proponer(null); return; }
      }
      if (esParaDespues(t)) { proponer(null); despues(); return; }
      if (q.tipo === 'archivo') { if (esListo(t) && recibidos.length) siguiente(); return; }
      if (q.multiple) {
        // "lunes, miércoles y viernes" / "de lunes a sábado": se marcan todas y se confirma
        const l = opcionesOidas(t, q.opciones ?? []);
        if (l.length) { setElegidas(l); proponer(l.join(', ')); return; }
      }
      proponer(q.tipo === 'opciones' ? opcionOida(t, q.opciones ?? []) : t.trim());
    },
    bloqueado: DEMO === 'pro' && gasto.gasto.agotado,
    alGastarVoz: (s) => gasto.sumar({ vozSegundos: s }),
    boca: DEMO !== 'gratis',
    paciencia: () => ventana,
  });

  // T-056 · La IA conduce la plática (voz o texto) y guarda con herramientas.
  const preguntasFila = useMemo(() => preguntas.filter((p) => fila.includes(p.id)), [preguntas, fila]);
  const ia = useAltaIA({
    tienda,
    preguntas: preguntasFila,
    vocabulario,
    bloqueado: !CON_IA || (DEMO === 'pro' && gasto.gasto.agotado),
    alGastarVoz: (s) => gasto.sumar({ vozSegundos: s }),
    manos: {
      pedirArchivo: (p) => { setAviso(null); setArchivoIA(p); setVentana(true); },
      terminar: () => cerrar(),
    },
  });
  // Lo que falta ahora en la plática con IA (la primera es "la pregunta actual" en pantalla).
  const faltanIA = fase === 'platica' ? faltan(tienda, preguntasFila, ia.dejadas) : [];
  const actual = faltanIA[0];
  useEffect(() => { if (CON_IA) precalentarAltaIA(); }, []);

  /** La IA no abrió o se cayó: sigue el respaldo (preguntas fijas) desde lo que falta, en el mismo modo. */
  const alRespaldo = (m: Modo) => {
    setConIA(false);
    setVentana(false);
    const k = primeraSinContestar(fila, (id) => contestada(tienda.estado, id));
    if (k < 0) { setFase('fin'); return; }
    setI(k);
    setFase('pregunta');
    if (m === 'voz' && !voz.activa) void voz.alternar();
  };
  useEffect(() => { if (ia.caida && conIA && fase === 'platica') alRespaldo(modo); }, [ia.caida]); // eslint-disable-line react-hooks/exhaustive-deps
  // Viene del aviso de pendientes por escrito: la plática por escrito se abre sola (la de voz espera el toque).
  useEffect(() => { if (fase === 'platica' && modo === 'texto' && !ia.activa && !ia.caida) void ia.iniciar('texto'); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Si la voz no se pudo abrir, se sigue por escrito (R5).
  useEffect(() => { if (voz.aviso && modo === 'voz') setModo('texto'); }, [voz.aviso, modo]);

  const conBoca = modo === 'voz' && DEMO !== 'gratis';
  // Última pregunta: el "¡Listo!" ya queda pedido para que suene al instante al cerrar.
  useEffect(() => {
    if (!conBoca || fase !== 'pregunta' || i !== fila.length - 1) return;
    void pedirAudio(cierre(0));
    void pedirAudio(cierre(1));
  }, [conBoca, fase, i, fila.length]);

  // Terminó: el panel se abre ya; la frase corta suena encima (si hay voz IQUORA).
  useEffect(() => {
    if (fase !== 'fin') return;
    if (conBoca && voz.activa) void decirSuelto(cierre(cuantos(tienda.estado, preguntas).total));
    cerrar();
  }, [fase]); // eslint-disable-line react-hooks/exhaustive-deps

  // La pregunta que pide archivo abre su ventana sola (R10).
  useEffect(() => { if (fase === 'pregunta' && q?.tipo === 'archivo') setVentana(true); }, [fase, q?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Foco a la pregunta nueva (Tab en orden y lectores de pantalla).
  useEffect(() => {
    if (ventana) return;
    // Con campo: al campo. Si no (elegir, opciones, cierre): a la ventana entera, sin anillo; Tab sigue en orden.
    const t = setTimeout(() => (campo.current ?? caja.current)?.focus({ preventScroll: true }), 450);
    return () => clearTimeout(t);
  }, [fase, i, ventana]);

  // Escape cierra (si la ventana de archivos no lo atrapó antes).
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !ventana) cerrar(); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (m: Modo) => {
    setModo(m);
    tienda.cambiar((e) => ({ ...e, visto: true, modo: m }));
    if (!fila.length) { setFase('fin'); return; }
    if (conIA && !ia.caida) {
      setFase('platica');
      void ia.iniciar(m).then((ok) => { if (!ok) alRespaldo(m); });
      return;
    }
    setFase('pregunta');
    if (m === 'voz' && !voz.activa) void voz.alternar();
  };

  /** T-056 · "Mejor escribo / Mejor hablo" en la plática con IA: cierra la otra por completo y abre esta. */
  const cambiarModoIA = (m: Modo) => {
    setModo(m);
    tienda.cambiar((e) => ({ ...e, modo: m }));
    setElegidas([]);
    setTexto('');
    void ia.cerrar().then(() => ia.iniciar(m)).then((ok) => { if (!ok) alRespaldo(m); });
  };

  const enviarIA = (e: FormEvent) => { e.preventDefault(); if (ia.enviar(texto)) setTexto(''); };

  const ahoraNo = () => {
    tienda.cambiar((e) => ({ ...e, visto: true }));
    cerrar();
  };

  const cerrar = () => {
    if (saliendo) return;
    void voz.cerrar();
    void ia.cerrar();
    setSaliendo(true);
  };

  const enviar = (e: FormEvent) => { e.preventDefault(); responder(texto); };

  const subir = async (archivos: File[]) => {
    const q = qv;
    if (!q) return;
    setAviso(null);
    setSubiendo(true);
    try {
      for (const f of archivos) {
        const no = revisarArchivo(f);
        if (no) { setAviso(no); continue; }
        if (flujo) await flujo.subir(f).catch(() => false); // el Lector; si falla, el archivo igual queda recibido
        tienda.cambiar((e) => recibirArchivo(e, q.id, { nombre: f.name, bytes: f.size }));
      }
    } finally {
      setSubiendo(false);
    }
  };

  const listoArchivos = () => {
    setVentana(false);
    if (fase === 'platica') {
      // La IA se entera de lo que pasó en la pantalla y sigue con lo que falta.
      if (qv && recibidos.length) ia.avisar(`Ya subí ${qv.que ?? 'el archivo'}: ${recibidos.map((a) => a.nombre).join(', ')}`);
      else if (qv) ia.dejar(qv);
      return;
    }
    if (flujo?.estado.leido) return; // primero se revisa lo que leyó (LoQueLei) y luego se sigue
    siguiente();
  };

  const estadoOrbe = voz.activa ? voz.estado : 'reposo';
  const ayudaVoz = voz.activa
    ? voz.estado === 'escuchando' ? (voz.oido ? `“${voz.oido}”` : 'Te escucho…') : voz.estado === 'conectando' ? 'Conectando…' : voz.estado === 'hablando' ? '' : 'Pensando…'
    : voz.aviso ?? '';

  const hechas = fila.filter((id) => contestada(estado, id)).length;
  const avance = fila.length ? Math.min(1, (fase === 'fin' ? fila.length : fase === 'platica' ? hechas : i) / fila.length) : 1;
  const ayudaIA = ia.estado === 'conectando' ? 'Conectando…' : ia.estado === 'pensando' ? 'Pensando…' : ia.estado === 'escuchando' ? (ia.oido ? `“${ia.oido}”` : 'Te escucho…') : ia.estado === 'hablando' ? '' : 'Toca para hablar';

  return (
    <AnimatePresence onExitComplete={onCerrar}>
      {!saliendo && (
        <motion.div
          key="modo-alta"
          className="modo-alta"
          role="dialog"
          aria-modal="true"
          aria-label="Terminemos de armar tu negocio"
          data-modo={modo}
          data-fase={fase}
          tabIndex={-1}
          ref={caja}
          initial={quieto ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(100% 0 0 0)' }}
          animate={quieto ? { opacity: 1 } : { opacity: 1, clipPath: 'inset(0% 0 0 0)', transition: { duration: DUR.lenta, ease: CURVA.entra } }}
          exit={quieto ? { opacity: 0 } : { opacity: 0, clipPath: 'inset(0 0 100% 0)', transition: { duration: DUR.media, ease: CURVA.sale } }}
        >
          <header className="modo-alta__barra">
            <p className="modo-alta__marca">Armemos tu negocio</p>
            <div className="modo-alta__der">
              {fase === 'platica' && (modo === 'voz' || hayOido()) && (
                <button type="button" className="modo-alta__cambiar" onClick={() => cambiarModoIA(modo === 'voz' ? 'texto' : 'voz')}>
                  {modo === 'voz' ? 'Mejor escribo' : 'Mejor hablo'}
                </button>
              )}
              {fase === 'pregunta' && (modo === 'voz' || hayOido()) && (
                // T-053 · Cambiar de modo cierra el otro por completo (corta la voz y suelta el micrófono)
                <button type="button" className="modo-alta__cambiar" onClick={() => { if (modo === 'voz') { void voz.cerrar(); proponer(null); setModo('texto'); tienda.cambiar((e) => ({ ...e, modo: 'texto' })); } else elegir('voz'); }}>
                  {modo === 'voz' ? 'Mejor escribo' : 'Mejor hablo'}
                </button>
              )}
              <button type="button" className="modo-alta__cerrar" onClick={fase === 'elegir' ? ahoraNo : cerrar}>
                Terminar después
              </button>
            </div>
          </header>
          <div className="modo-alta__avance" aria-hidden="true"><span style={{ transform: `scaleX(${avance})` }} /></div>

          <main className="modo-alta__centro">
            <AnimatePresence mode="wait">
              {fase === 'elegir' && (
                <motion.section key="elegir" className="modo-alta__paso" exit={{ opacity: 0, transition: { duration: DUR.rapida } }}>
                  <TextoArmado texto="Terminemos de armar tu negocio" como="p" className="modo-alta__tema" propio acento={false} />
                  <TextoArmado texto="¿Cómo prefieres?" como="h1" className="modo-alta__pregunta" propio acento={false} retraso={0.25} />
                  <div className="modo-alta__formas">
                    {hayOido() && (
                      <button type="button" className="forma forma--hablar" onClick={() => elegir('voz')}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                        <span className="forma__nombre">Hablando</span>
                        <span className="forma__nota">{DEMO === 'gratis' ? 'Te escucho y lo anoto' : 'Te pregunto en voz alta'}</span>
                        <svg className="forma__ir" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                      </button>
                    )}
                    <button type="button" className="forma forma--escribir" onClick={() => elegir('texto')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v10H3zM6 10h1M9 10h1M12 10h1M15 10h1M18 10h1M7 14h10" /></svg>
                      <span className="forma__nombre">Escribiendo</span>
                      <span className="forma__nota">A tu ritmo, con el teclado</span>
                      <svg className="forma__ir" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                    </button>
                  </div>
                  <button type="button" className="despues" onClick={ahoraNo}>
                    Ahora no, después
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                  </button>
                </motion.section>
              )}

              {fase === 'platica' && (
                <motion.section key="platica" className="modo-alta__paso" aria-labelledby="modo-alta-pregunta" data-ia={ia.estado} exit={{ opacity: 0, transition: { duration: DUR.rapida } }}>
                  {modo === 'voz' && (
                    <div className="modo-alta__orbe" data-estado={ia.estado}>
                      <button type="button" className="modo-alta__bola" aria-label={ia.activa ? 'Pausar la plática' : 'Hablar'} aria-pressed={ia.activa} onClick={() => { if (ia.activa) void ia.cerrar(); else void ia.iniciar('voz').then((ok) => { if (!ok) alRespaldo('voz'); }); }}>
                        <OrbeParticulas estado={ia.estado} volumen={ia.volumen} />
                      </button>
                      <p className="modo-alta__oido" role="status" aria-live="polite">{ayudaIA}</p>
                    </div>
                  )}
                  {actual && <TextoArmado key={`t-${actual.id}`} texto={actual.tema} como="p" className="modo-alta__tema" propio acento={false} />}
                  {/* Lo que dice la IA, tal cual, armado palabra por palabra */}
                  <TextoArmado key={`d-${ia.dicho}`} texto={ia.dicho || actual?.texto || '¡Listo!'} como="h1" id="modo-alta-pregunta" className="modo-alta__pregunta" propio acento={false} />
                  {ia.guardado && (
                    <p className="modo-alta__entendido" role="status" aria-live="polite" key={ia.guardado.n}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                      <TextoArmado texto={ia.guardado.texto === null ? `${ia.guardado.p.tema}: para después` : `${ia.guardado.p.tema}: ${ia.guardado.texto}`} como="span" propio acento={false} />
                    </p>
                  )}

                  {actual?.tipo === 'opciones' && (
                    <ul className="modo-alta__opciones" aria-label="Respuestas rápidas">
                      {(actual.opciones ?? []).map((o, k) => (
                        <motion.li key={`${actual.id}-${o}`} initial={{ opacity: 0, y: quieto ? 0 : 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.4 + k * 0.06, duration: DUR.media, ease: CURVA.entra } }}>
                          {actual.multiple ? (
                            <button type="button" className="pregunta__opcion opcion-multiple" aria-pressed={elegidas.includes(o)} onClick={() => setElegidas((l) => (actual.opciones ?? []).filter((x) => (x === o ? !l.includes(o) : l.includes(x))))}>
                              <svg className="opcion-multiple__palomita" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                              {o}
                            </button>
                          ) : (
                            <button type="button" className="pregunta__opcion" onClick={() => ia.enviar(o)}>{o}</button>
                          )}
                        </motion.li>
                      ))}
                    </ul>
                  )}
                  {actual?.multiple && (
                    <button type="button" className="boton boton--principal boton--grande opcion-multiple__listo" disabled={!elegidas.length} onClick={() => { if (ia.enviar(elegidas.join(', '))) setElegidas([]); }}>
                      Listo{elegidas.length ? ` · ${elegidas.length}` : ''}
                    </button>
                  )}
                  {actual?.tipo === 'archivo' && (
                    <div className="modo-alta__archivo">
                      <button type="button" className="boton boton--principal boton--grande" onClick={() => { setArchivoIA(actual); setVentana(true); }}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
                        Subir archivo
                      </button>
                    </div>
                  )}
                  {modo === 'texto' && (
                    <form className="pregunta__forma modo-alta__forma" onSubmit={enviarIA}>
                      <label className="visually-hidden" htmlFor="modo-alta-respuesta">Tu respuesta</label>
                      <input
                        ref={campo}
                        id="modo-alta-respuesta"
                        className="pregunta__campo"
                        type="text"
                        autoComplete="off"
                        enterKeyHint="send"
                        placeholder={ia.estado === 'conectando' ? 'Conectando…' : actual?.ejemplo ?? 'Escribe tu respuesta'}
                        value={texto}
                        onChange={(e) => setTexto(e.target.value)}
                        maxLength={500}
                      />
                      <button type="submit" className="pregunta__enviar" disabled={!texto.trim() || ia.estado === 'conectando'} aria-label="Contestar">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                      </button>
                    </form>
                  )}
                  {modo === 'texto' && (ia.estado === 'pensando' || ia.estado === 'conectando') && <p className="modo-alta__oido" role="status">{ayudaIA}</p>}

                  {actual && (
                    <button type="button" className="despues" onClick={() => ia.dejar(actual)}>
                      Para después
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                    </button>
                  )}
                  <p className="modo-alta__cuenta" aria-live="polite">{hechas} de {fila.length}</p>
                </motion.section>
              )}

              {fase === 'pregunta' && q && leidos.length === 0 && (
                <motion.section key={q.id} className="modo-alta__paso" aria-labelledby="modo-alta-pregunta" exit={{ opacity: 0, transition: { duration: DUR.rapida, delay: 0.12 } }}>
                  {modo === 'voz' && (
                    <div className="modo-alta__orbe" data-estado={estadoOrbe}>
                      <button type="button" className="modo-alta__bola" aria-label={voz.activa ? 'Pausar la voz' : 'Hablar'} aria-pressed={voz.activa} onClick={() => void voz.alternar()}>
                        <OrbeParticulas estado={estadoOrbe} volumen={voz.volumen} />
                      </button>
                      <p className="modo-alta__oido" role="status" aria-live="polite">{ayudaVoz || (voz.activa ? '' : 'Toca para hablar')}</p>
                    </div>
                  )}
                  <TextoArmado texto={q.tema} como="p" className="modo-alta__tema" propio acento={false} />
                  <TextoArmado texto={q.texto} como="h1" id="modo-alta-pregunta" className="modo-alta__pregunta" propio acento={false} retraso={0.2} />

                  {propuesta !== null && (
                    <div className="confirmar" role="status" aria-live="polite">
                      <p className="confirmar__entendi">¿Así?</p>
                      <p className="confirmar__texto">“{propuesta}”</p>
                      <div className="confirmar__botones">
                        <button type="button" className="boton boton--principal boton--grande" onClick={() => { const p = propuesta; proponer(null); responder(p); }}>Sí, así</button>
                        <button type="button" className="boton boton--grande" onClick={() => { proponer(null); setTexto(''); }}>Repetir</button>
                      </div>
                    </div>
                  )}

                  {q.tipo === 'opciones' && (
                    <ul className="modo-alta__opciones" aria-label="Respuestas rápidas">
                      {(q.opciones ?? []).map((o, k) => (
                        <motion.li key={o} initial={{ opacity: 0, y: quieto ? 0 : 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.5 + k * 0.07, duration: DUR.media, ease: CURVA.entra } }}>
                          {q.multiple ? (
                            <button type="button" className="pregunta__opcion opcion-multiple" aria-pressed={elegidas.includes(o)} onClick={() => alternarOpcion(o)}>
                              <svg className="opcion-multiple__palomita" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                              {o}
                            </button>
                          ) : (
                            <button type="button" className="pregunta__opcion" onClick={() => responder(o)}>{o}</button>
                          )}
                        </motion.li>
                      ))}
                    </ul>
                  )}
                  {q.multiple && propuesta === null && (
                    <button type="button" className="boton boton--principal boton--grande opcion-multiple__listo" disabled={!elegidas.length} onClick={() => responder(elegidas.join(', '))}>
                      Listo{elegidas.length ? ` · ${elegidas.length}` : ''}
                    </button>
                  )}

                  {q.tipo === 'archivo' ? (
                    <div className="modo-alta__archivo">
                      {recibidos.length > 0 && <p className="modo-alta__recibidos">{recibidos.map((a) => a.nombre).join(' · ')}</p>}
                      <button type="button" className="boton boton--principal boton--grande" onClick={() => setVentana(true)}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
                        {recibidos.length ? 'Subir otro' : 'Subir archivo'}
                      </button>
                      {recibidos.length > 0 && <button type="button" className="boton boton--grande" onClick={siguiente}>Seguir</button>}
                    </div>
                  ) : modo === 'voz' || q.multiple ? null : (
                    // T-053 · Un solo modo: el campo de texto solo existe escribiendo (por voz, nada de teclado)
                    <form className="pregunta__forma modo-alta__forma" onSubmit={enviar}>
                      <label className="visually-hidden" htmlFor="modo-alta-respuesta">Tu respuesta</label>
                      <input
                        ref={campo}
                        id="modo-alta-respuesta"
                        className="pregunta__campo"
                        type="text"
                        autoComplete="off"
                        enterKeyHint="send"
                        placeholder={q.ejemplo ?? (q.tipo === 'opciones' ? 'O escríbelo' : 'Escribe tu respuesta')}
                        value={texto}
                        onChange={(e) => setTexto(e.target.value)}
                        maxLength={500}
                      />
                      <button type="submit" className="pregunta__enviar" disabled={!texto.trim()} aria-label="Contestar">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                      </button>
                    </form>
                  )}

                  <button type="button" className="despues" onClick={despues}>
                    Para después
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
                  </button>
                  <p className="modo-alta__cuenta" aria-live="polite">{i + 1} de {fila.length}</p>
                  {modo === 'texto' && voz.aviso && <p className="modo-alta__oido" role="status">{voz.aviso}</p>}
                </motion.section>
              )}

              {fase === 'pregunta' && leidos.length > 0 && alta?.avance && (
                <motion.section key="leido" className="modo-alta__paso" exit={{ opacity: 0, transition: { duration: DUR.rapida } }}>
                  <LoQueLei datos={leidos} vocabulario={vocabulario} ocupado={alta.ocupado !== false} onDecidir={(d) => flujo!.decidir(d)} onCerrar={() => { flujo!.cerrarLeido(); siguiente(); }} />
                </motion.section>
              )}

            </AnimatePresence>
          </main>

          <AnimatePresence>
            {ventana && qv?.tipo === 'archivo' && (
              <VentanaArchivos
                key={qv.id}
                que={qv.que ?? 'tu archivo'}
                recibidos={recibidos}
                ocupado={subiendo}
                aviso={aviso ?? alta?.aviso ?? null}
                onArchivos={(f) => void subir(f)}
                onListo={listoArchivos}
                onDespues={() => {
                  setVentana(false);
                  if (fase === 'platica') { if (qv && !recibidos.length) ia.dejar(qv); return; }
                  if (!recibidos.length) despues();
                }}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default ModoAlta;
