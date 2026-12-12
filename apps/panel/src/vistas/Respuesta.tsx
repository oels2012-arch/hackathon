/**
 * La pantalla que arma el asistente (R17): centrada, con gráfica explicativa; listas como tabla.
 *
 * T-049 · Se ARMA como un video de motion graphics, en este orden (escalonado claro):
 *   1. la pregunta y el título, palabra por palabra (el dato, letra por letra y en color con brillo);
 *   2. la frase;
 *   3. el gráfico: la estrella gira y se asienta, la cifra sube y cuenta; o la base se traza y las columnas/barras
 *      crecen con rebote; o los renglones entran uno tras otro;
 *   4. el detalle (comparación, valores).
 * Cuando llega otra respuesta, la actual se DESARMA primero (data-fase="sale", ~0.4 s) y luego entra la nueva.
 * Todo es CSS (transform/opacity) en el compositor; con prefers-reduced-motion aparece de una vez.
 *
 * T-052 · Datos que se leen y se tocan:
 *   - La FORMA sale del dato (formaDe): serie en el tiempo → columnas (o área si es larga); ranking de personas →
 *     barras con nombres; partes de un todo (servicios en dinero) → barra apilada al 100 %; cifra con su periodo
 *     anterior → número grande + par de barras; una cifra sola → número grande con la estrella; listas → tabla viva
 *     (scroll propio, ordenar, filas que abren su ficha); "Dato / Valor" → ficha de cifras grandes.
 *   - Tocar un día abre sus citas (hora → cliente → servicio → persona); tocar una barra abre su ficha.
 *   - Mientras el asistente habla (`hablando` + `dicho`), se resalta lo que está explicando (explicando.ts):
 *     data-explicando = frase | dato | grafico, y el elemento que nombra se enciende.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { RespuestaCompleta } from '../datos/esquemas';
import type { Datos } from '../datos/ejemplo';
import { Cifra } from '../graficas/Cifra';
import { Barras } from '../graficas/Barras';
import { Columnas, type PuntoGrafica } from '../graficas/Columnas';
import { Area } from '../graficas/Area';
import { Partes } from '../graficas/Partes';
import { Par } from '../graficas/Par';
import { Estrella } from '../graficas/Estrella';
import { useSinMovimiento } from '../graficas/movimiento';
import { TextoArmado } from '../escenas/textoArmado';
import { mayuscula, numero, palabras } from '../palabras';
import { citasDeUnDia, entidadDeTexto, esSerieDeTiempo, fechasDeSerie, fichaDe } from './detalle';
import { useExplicando } from './explicando';
import { FichaPlana, FichaViva, TablaViva } from './TablaViva';
import { seccionDeRespuesta } from './tema';
import { Capa3D } from '../tres/Capa3D';
import { planPara } from '../tres/elegir';
import { motorListo, precargar, tresPosible } from '../tres/estado';
import './datosVivos.css';

interface Props {
  respuesta: RespuestaCompleta;
  pregunta: string;
  onPreguntar: (t: string) => void;
  /** Los datos del negocio (para abrir fichas y días). */
  datos: Datos;
  /** El asistente está diciendo la respuesta en voz alta. */
  hablando?: boolean;
  /** Lo que está diciendo (para saber qué resaltar). */
  dicho?: string;
}

/** Lo que tarda en desarmarse la respuesta anterior antes de que entre la nueva (ms). */
const SALIDA_MS = 300;

/** Tiempos del armado (s desde que entra). */
const T = { pregunta: 0, titulo: 0.08, frase: 0.4, grafico: 0.7 } as const;

/** Cuántas palabras tiene un texto (para encadenar el siguiente bloque cuando termina el anterior). */
const palabrasDe = (t: string) => t.split(/\s+/).filter(Boolean).length;

export type Forma = 'cifra' | 'cifra-par' | 'columnas' | 'area' | 'barras' | 'partes' | 'tabla' | 'ficha' | 'lista' | 'sugeridas';

/** La forma según el dato (skill dataviz: el trabajo del dato elige la gráfica). Pura; la prueba el test de T-052. */
export function formaDe(r: RespuestaCompleta, d: Datos): Forma {
  if (r.sugeridas) return 'sugeridas';
  if (r.tipo === 'cifra') {
    const c = r.datos.comparacion;
    return c && r.datos.unidad === 'dinero' && (r.datos.valor > 0 || c.valor > 0) ? 'cifra-par' : 'cifra';
  }
  if (r.tipo === 'grafica') {
    const et = r.datos.puntos.map((p) => p.etiqueta);
    if (esSerieDeTiempo(et)) return et.length > 10 ? 'area' : 'columnas';
    const sonServicios = et.every((e) => entidadDeTexto(d, e, 'servicio')?.tipo === 'servicio');
    if (sonServicios && r.datos.unidad === 'dinero' && r.datos.puntos.filter((p) => p.valor > 0).length >= 2) return 'partes';
    return 'barras';
  }
  const t = r.datos.tabla;
  if (t && t.encabezados.length === 2 && /^dato$/i.test(t.encabezados[0]!)) return 'ficha';
  if (t) return 'tabla';
  return r.datos.filas.length ? 'tabla' : 'lista';
}

export function Respuesta(props: Props) {
  const quieto = useSinMovimiento();
  const [mostrada, setMostrada] = useState(props);
  const [fase, setFase] = useState<'entra' | 'sale'>('entra');
  const [elegido, setElegido] = useState<number | null>(null);
  const cambio = props.respuesta !== mostrada.respuesta || props.pregunta !== mostrada.pregunta;

  useEffect(() => {
    if (!cambio) return;
    if (quieto) { setMostrada(props); setFase('entra'); setElegido(null); return; }
    setFase('sale');
    const t = setTimeout(() => { setMostrada(props); setFase('entra'); setElegido(null); }, SALIDA_MS);
    return () => clearTimeout(t);
  }, [props.respuesta, props.pregunta]); // eslint-disable-line react-hooks/exhaustive-deps

  const { respuesta: r, pregunta } = mostrada;
  const { onPreguntar, datos: d } = props;
  const v = palabras(d.negocio.vocabulario);
  const forma = useMemo(() => formaDe(r, d), [r, d]);
  const ahora = useMemo(() => new Date(), [r]); // eslint-disable-line react-hooks/exhaustive-deps
  // T-055 · La coreografía 3D que acompaña a esta respuesta (rota para no repetir). Sin 3D: null (queda el CSS).
  useEffect(() => { precargar(); }, []);
  const plan = useMemo(() => {
    if (quieto || !tresPosible() || !motorListo()) return null;
    const dinero = (r.tipo === 'cifra' || r.tipo === 'grafica') && r.datos.unidad === 'dinero';
    return planPara(r, { forma, tema: seccionDeRespuesta(r) ?? r.tono, dinero, protagonista: forma !== 'tabla' && forma !== 'lista' && forma !== 'sugeridas', conHueco: true });
  }, [r, forma, quieto]);

  // La tabla: la de la respuesta o, si es una lista sencilla (nombres), una tabla de una columna.
  const tabla = r.tipo === 'lista' && forma === 'tabla'
    ? r.datos.tabla ?? { encabezados: r.datos.filas.some((f) => f.detalle) ? [mayuscula(v.cliente), 'Detalle'] : [mayuscula(v.cliente)], filas: r.datos.filas.map((f) => (f.detalle ? [f.texto, f.detalle] : [f.texto])) }
    : null;
  const puntos: PuntoGrafica[] = r.tipo === 'grafica' ? r.datos.puntos : [];

  // Lo que el asistente puede ir nombrando mientras habla (etiquetas del gráfico o primera celda de cada fila).
  const etiquetas = puntos.length ? puntos.map((p) => p.etiqueta) : tabla ? tabla.filas.map((f) => f[0] ?? '') : r.tipo === 'lista' && r.datos.tabla ? r.datos.tabla.filas.map((f) => f[0] ?? '') : [];
  const protagonista = puntos.length
    ? (puntos.find((p) => p.resaltar) ?? [...puntos].sort((a, b) => b.valor - a.valor)[0])?.etiqueta
    : etiquetas[0];
  const explicando = useExplicando(Boolean(props.hablando) && fase === 'entra', {
    conDato: r.tipo === 'cifra' || (r.tipo === 'grafica' && Boolean(r.datos.destacado)),
    etiquetas, dicho: props.dicho ?? '', protagonista,
  });
  const foco = explicando?.parte === 'grafico' ? explicando.foco : undefined;

  // El título espera a la pregunta; la frase, al título; el gráfico, a la frase (ritmo medio, sin huecos largos).
  const tTitulo = Math.min(T.titulo + palabrasDe(pregunta) * 0.025, 0.3);
  const tFrase = Math.min(Math.max(T.frase, tTitulo + palabrasDe(r.titulo) * 0.07), 0.8);
  const tGrafico = Math.min(Math.max(T.grafico, tFrase + 0.25), 1.05);
  const paso = (s: number) => ({ '--t': `${s.toFixed(3)}s`, '--s': '0s' }) as CSSProperties;

  // Tocar un día de una serie: sus citas. Tocar una barra de personas/servicios: su ficha.
  const serieDeTiempo = forma === 'columnas' || forma === 'area';
  const fechas = useMemo(
    () => (serieDeTiempo ? fechasDeSerie(puntos.map((p) => p.etiqueta), ahora, { foco: puntos.findIndex((p) => p.resaltar), deHoy: /\bhoy\b/i.test(r.titulo) }) : []),
    [serieDeTiempo, puntos, ahora, r.titulo],
  );
  const entidadesBarra = useMemo(() => (forma === 'barras' || forma === 'partes' ? puntos.map((p) => entidadDeTexto(d, p.etiqueta)) : []), [forma, puntos, d]);
  const tocarPunto = serieDeTiempo
    ? (fechas.some(Boolean) ? (i: number) => setElegido((e) => (e === i ? null : i)) : undefined)
    : entidadesBarra.some(Boolean) ? (i: number) => entidadesBarra[i] && setElegido((e) => (e === i ? null : i)) : undefined;
  const tGraf = tGrafico + (r.tipo === 'grafica' && r.datos.destacado ? 0.2 : 0);
  const titDia = (f: Date, h?: number) => `${mayuscula(f.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}${h !== undefined ? `, de ${h % 12 || 12} a ${(h + 1) % 12 || 12}` : ''}`;

  return (
    <section
      key={`${pregunta}|${r.titulo}`}
      className="vista vista--respuesta"
      data-tono={r.tono ?? 'espera'}
      data-fase={fase}
      data-forma={forma}
      data-explicando={explicando?.parte}
      style={{ '--t-grafico': `${tGrafico}s` } as CSSProperties}
    >
      <Capa3D llave={`${pregunta}|${r.titulo}`} fase={fase} plan={plan} salida={SALIDA_MS - 20} />
      <TextoArmado como="p" className="respuesta__pregunta" texto={`“${pregunta}”`} retraso={T.pregunta} acento={false} />
      {plan?.emblema && <span className="tres-emblema" aria-hidden="true" />}
      {/* La línea guía se traza de lado a lado al entrar (como en las escenas) y se apaga: une la salida con la entrada. */}
      <span className="respuesta__guia" aria-hidden="true" />
      <header className="respuesta__encabezado">
        <h1 className="respuesta__titulo" tabIndex={-1} data-enfocar>
          <TextoArmado texto={r.titulo} retraso={tTitulo} />
        </h1>
        <p className="respuesta__frase">
          <TextoArmado texto={r.frase} retraso={tFrase} acento={false} />
        </p>
      </header>

      {r.tipo === 'cifra' && forma === 'cifra' && (
        <div className="respuesta__cifra respuesta__dato">
          <span className="respuesta__estrella-giro armado__pieza" style={paso(tGrafico)}>
            <Estrella className="respuesta__estrella" />
          </span>
          <Cifra {...r.datos} invertir={r.tono === 'alerta'} retraso={tGrafico + 0.15} />
        </div>
      )}

      {r.tipo === 'cifra' && forma === 'cifra-par' && r.datos.comparacion && (
        <div className="respuesta__par">
          <div className="respuesta__dato">
            <Cifra valor={r.datos.valor} unidad={r.datos.unidad} moneda={r.datos.moneda} retraso={tGrafico} />
          </div>
          <div className="respuesta__grafica">
            <Par actual={r.datos.valor} anterior={r.datos.comparacion.valor} etiqueta={r.datos.comparacion.etiqueta} unidad={r.datos.unidad === 'dinero' ? 'dinero' : 'numero'} moneda={r.datos.moneda} invertir={r.tono === 'alerta'} retraso={tGrafico + 0.3} titulo={r.titulo} />
          </div>
        </div>
      )}

      {r.tipo === 'grafica' && (
        <div className="respuesta__grafica">
          {r.datos.destacado && (
            <div className="respuesta__destacado respuesta__dato">
              <Cifra valor={r.datos.destacado.valor} unidad={r.datos.unidad} moneda={r.datos.moneda} comparacion={r.datos.destacado.comparacion} retraso={tGrafico} />
            </div>
          )}
          {forma === 'columnas' && <Columnas puntos={puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGraf} foco={foco} onElegir={tocarPunto} elegido={elegido} accion="ver sus citas" />}
          {forma === 'area' && <Area puntos={puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGraf} foco={foco} onElegir={tocarPunto} elegido={elegido} accion="ver sus citas" />}
          {forma === 'partes' && <Partes puntos={puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGraf} foco={foco} onElegir={tocarPunto} elegido={elegido} />}
          {forma === 'barras' && (
            <Barras grande puntos={puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGraf} foco={foco} onElegir={tocarPunto} elegido={elegido}
              {...(puntos.every((p) => /\(%\)$/.test(p.etiqueta)) ? { tope: 100, sufijo: '%' } : {})} />
          )}
          {/* Detalle de lo tocado: el día con sus citas en columnas, o la ficha de la persona / servicio. */}
          {elegido !== null && serieDeTiempo && fechas[elegido] && (() => {
            const f = fechas[elegido]!;
            const citas = citasDeUnDia(d, f.fecha, f.hora);
            return (
              <div className="respuesta__detalle" key={`dia-${elegido}`}>
                <TextoArmado como="h2" className="respuesta__detalle-titulo" texto={`${titDia(f.fecha, f.hora)} · ${numero(citas.length)} ${citas.length === 1 ? 'cita' : 'citas'}`} retraso={0} />
                {citas.length ? (
                  <TablaViva
                    titulo={`Citas del ${titDia(f.fecha, f.hora)}`}
                    encabezados={['Hora', mayuscula(v.cliente), mayuscula(v.servicio), mayuscula(v.persona), 'Cómo quedó']}
                    filas={citas.map((c) => [c.hora, c.cliente, c.servicio, c.persona, c.estado])}
                    datos={d} retraso={0.1} onPreguntar={onPreguntar}
                  />
                ) : <p className="vista__vacio">Ese día no hubo citas.</p>}
              </div>
            );
          })()}
          {elegido !== null && !serieDeTiempo && entidadesBarra[elegido] && (
            <div className="respuesta__detalle" key={`ficha-${elegido}`}>
              <FichaViva ficha={fichaDe(d, entidadesBarra[elegido]!, ahora)} onPreguntar={onPreguntar} />
            </div>
          )}
        </div>
      )}

      {forma === 'ficha' && r.tipo === 'lista' && r.datos.tabla && (
        <FichaPlana filas={r.datos.tabla.filas} retraso={tGrafico} foco={foco} />
      )}

      {tabla && (
        <TablaViva
          encabezados={tabla.encabezados}
          filas={tabla.filas}
          titulo={r.titulo}
          datos={d}
          retraso={tGrafico}
          foco={foco}
          protagonistaPrimera={r.tono === 'clientes' || /m[aá]s|fiel|siguiente/i.test(r.titulo)}
          onPreguntar={onPreguntar}
        />
      )}

      {forma === 'lista' && r.tipo === 'lista' && !r.sugeridas && (
        <p className="vista__vacio">Nada que mostrar aquí.</p>
      )}

      {r.sugeridas && (
        <ul className="sugeridas" aria-label="Preguntas que sí sé contestar">
          {r.sugeridas.map((s, i) => (
            <li key={s} className="armado__pieza" style={paso(tGrafico + i * 0.08)}>
              <button type="button" className="sugeridas__op" onClick={() => onPreguntar(s)}>{s}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
