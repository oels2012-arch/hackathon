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
 *
 * 12 dic · El orbe EXPLICA (pendiente 4 de Eddy): mientras habla, el orbe se hace chico, vuela y se queda AL LADO de
 *   lo que está explicando (frase → dato → cada elemento que nombra), lo "selecciona" con el color de la sección y,
 *   al terminar, regresa a su lugar. Lo que dice aparece abajo palabra por palabra (Karaoke).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { RespuestaCompleta } from '../datos/esquemas';
import type { Datos } from '../datos/ejemplo';
import { Cifra } from '../graficas/Cifra';
import { Barras } from '../graficas/Barras';
import { Columnas, type PuntoGrafica } from '../graficas/Columnas';
import { Area } from '../graficas/Area';
import { Partes } from '../graficas/Partes';
import { Par } from '../graficas/Par';
import { useSinMovimiento } from '../graficas/movimiento';
import { formaRecordada } from './formas/elegir';
import { Linea } from './formas/Linea';
import { Ranking } from './formas/Ranking';
import { Medidor, Medidores } from './formas/Medidor';
import { AntesAhora } from './formas/AntesAhora';
import { LineaDelDia } from './formas/LineaDelDia';
import { Calor } from './formas/Calor';
import './formas/formas.css';
import { TextoArmado } from '../escenas/textoArmado';
import { mayuscula, numero, palabras } from '../palabras';
import { citasDeUnDia, entidadDeTexto, esSerieDeTiempo, fechasDeSerie, fichaDe } from './detalle';
import { etiquetasDichas, useExplicando, type Explicando } from './explicando';
import { FichaPlana, FichaViva, TablaViva } from './TablaViva';
import { Karaoke } from './Karaoke';
import { dejarDePresentar, presentar } from '../orbe/vuelo';
import { respuestaMontada } from '../orbe/presentador';
import { columnaDe } from '../orbe/presentaEscena';
import './respuestas.css';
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
const T = { pregunta: 0, titulo: 0.08, frase: 0.4 } as const;

/** Cuántas palabras tiene un texto (para encadenar el siguiente bloque cuando termina el anterior). */
const palabrasDe = (t: string) => t.split(/\s+/).filter(Boolean).length;

/** La forma sale del dato y rota entre las que le quedan bien (formas/elegir.ts). */
export { formaDe, type Forma } from './formas/elegir';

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
  // Pendiente 6 · La forma rota entre las que le quedan al dato; dos respuestas seguidas no se repiten.
  const forma = useMemo(() => formaRecordada(r, d, pregunta), [r, d, pregunta]);
  const ahora = useMemo(() => new Date(), [r]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const porTiempo = useExplicando(Boolean(props.hablando) && fase === 'entra', {
    conDato: r.tipo === 'cifra' || (r.tipo === 'grafica' && Boolean(r.datos.destacado)),
    etiquetas, dicho: props.dicho ?? '', protagonista,
  });
  // 12 dic · En cuanto el karaoke DICE el nombre de algo del gráfico, el orbe va ahí (va al ritmo de las palabras).
  const [dichoHasta, setDichoHasta] = useState('');
  const nombrada = useMemo(() => {
    if (!dichoHasta || !etiquetas.length) return undefined;
    const t = dichoHasta.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    // La última que nombró: la que aparece más tarde en lo dicho.
    const dichas = etiquetasDichas(dichoHasta, etiquetas);
    let mejor: string | undefined, pos = -1;
    for (const e of dichas) {
      const clave = e.replace(/\s*\([^)]*\)\s*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const i = t.lastIndexOf(clave.split(' ')[0]!);
      if (i > pos) { pos = i; mejor = e; }
    }
    return mejor;
  }, [dichoHasta, etiquetas.join('¦')]); // eslint-disable-line react-hooks/exhaustive-deps
  const explicando: Explicando | null = porTiempo && nombrada ? { parte: 'grafico', foco: nombrada } : porTiempo;
  const foco = explicando?.parte === 'grafico' ? explicando.foco : undefined;
  const seccion = useRef<HTMLElement>(null);
  useOrbeExplica(seccion, explicando);

  // El título espera a la pregunta; la frase, al título; el gráfico, a la frase (ritmo medio, sin huecos largos).
  const tTitulo = Math.min(T.titulo + palabrasDe(pregunta) * 0.025, 0.3);
  // 14 dic · Orden sencillo: primero la cifra (con el título), luego el gráfico se dibuja y al final la frase.
  const tGrafico = Math.min(Math.max(T.frase, tTitulo + palabrasDe(r.titulo) * 0.07), 0.8);
  const tFrase = tGrafico + 0.9;
  const paso = (s: number) => ({ '--t': `${s.toFixed(3)}s`, '--s': '0s' }) as CSSProperties;

  // Tocar un día de una serie: sus citas. Tocar una barra de personas/servicios: su ficha.
  const serieDeTiempo = forma === 'columnas' || forma === 'area' || (forma === 'linea' && esSerieDeTiempo(puntos.map((p) => p.etiqueta)));
  const fechas = useMemo(
    () => (serieDeTiempo ? fechasDeSerie(puntos.map((p) => p.etiqueta), ahora, { foco: puntos.findIndex((p) => p.resaltar), deHoy: /\bhoy\b/i.test(r.titulo) }) : []),
    [serieDeTiempo, puntos, ahora, r.titulo],
  );
  const entidadesBarra = useMemo(() => (forma === 'barras' || forma === 'partes' || forma === 'ranking' ? puntos.map((p) => entidadDeTexto(d, p.etiqueta)) : []), [forma, puntos, d]);
  const tocarPunto = serieDeTiempo
    ? (fechas.some(Boolean) ? (i: number) => setElegido((e) => (e === i ? null : i)) : undefined)
    : entidadesBarra.some(Boolean) ? (i: number) => entidadesBarra[i] && setElegido((e) => (e === i ? null : i)) : undefined;
  const tGraf = tGrafico + (r.tipo === 'grafica' && r.datos.destacado ? 0.2 : 0);
  const titDia = (f: Date, h?: number) => `${mayuscula(f.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }))}${h !== undefined ? `, de ${h % 12 || 12} a ${(h + 1) % 12 || 12}` : ''}`;

  return (
    <section
      ref={seccion}
      key={`${pregunta}|${r.titulo}`}
      className="vista vista--respuesta"
      data-tono={r.tono ?? 'espera'}
      data-fase={fase}
      data-forma={forma}
      data-explicando={explicando?.parte}
      style={{ '--t-grafico': `${tGrafico}s` } as CSSProperties}
    >
      <TextoArmado como="p" className="respuesta__pregunta" texto={`“${pregunta}”`} retraso={T.pregunta} acento={false} />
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
          <Cifra {...r.datos} invertir={r.tono === 'alerta'} retraso={tGrafico + 0.15} />
        </div>
      )}

      {/* Pendiente 6 · Una proporción (margen): medidor que se llena. */}
      {r.tipo === 'cifra' && forma === 'medidor' && (
        <Medidor valor={r.datos.valor} comparacion={r.datos.comparacion} invertir={r.tono === 'alerta'} titulo={r.titulo} retraso={tGrafico} />
      )}

      {/* Pendiente 6 · Antes → ahora: el número rueda desde el de antes. */}
      {r.tipo === 'cifra' && forma === 'antes-ahora' && r.datos.comparacion && (
        <AntesAhora actual={r.datos.valor} anterior={r.datos.comparacion.valor} etiqueta={r.datos.comparacion.etiqueta} unidad={r.datos.unidad} moneda={r.datos.moneda} invertir={r.tono === 'alerta'} titulo={r.titulo} retraso={tGrafico} />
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
          {forma === 'linea' && <Linea puntos={puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGraf} foco={foco} onElegir={tocarPunto} elegido={elegido} accion="ver sus citas" />}
          {forma === 'ranking' && <Ranking puntos={puntos} unidad={r.datos.unidad} moneda={r.datos.moneda} titulo={r.titulo} retraso={tGraf} foco={foco} onElegir={tocarPunto} elegido={elegido} />}
          {forma === 'medidor' && <Medidores puntos={puntos} titulo={r.titulo} retraso={tGraf} foco={foco} />}
          {forma === 'calor' && <Calor datos={d} ahora={ahora} titulo={r.titulo} retraso={tGraf} foco={foco} />}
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

      {/* Pendiente 6 · Las citas del día en una línea de tiempo (los huecos se ven). */}
      {forma === 'linea-dia' && r.tipo === 'lista' && r.datos.tabla && (
        <LineaDelDia encabezados={r.datos.tabla.encabezados} filas={r.datos.tabla.filas} titulo={r.titulo} retraso={tGrafico} foco={foco} />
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
      <Karaoke texto={props.dicho ?? ''} activo={Boolean(props.hablando) && fase === 'entra'} tono={r.tono} onAvance={setDichoHasta} />
    </section>
  );
}

/** Lo que se está explicando (para que el orbe se ponga a su lado) y si va arriba (columnas) o a un lado. */
function destinoExplicado(sec: HTMLElement, e: Explicando): { el: Element; arriba: boolean } | null {
  const de = (el: Element | null, arriba = false) => (el ? { el, arriba } : null);
  const q = (sel: string) => sec.querySelector(sel);
  if (e.parte === 'frase') return de(q('.respuesta__frase'));
  // Las formas nuevas marcan su número principal con data-orbe-dato (medidor, antes → ahora).
  if (e.parte === 'dato') return de(q('[data-orbe-dato]') ?? q('.respuesta__dato .cifra__valor') ?? q('.respuesta__dato'));
  // Gráfico: el elemento que nombra (columna → su cifra de arriba; barra/fila → la fila) o, si no, la gráfica entera.
  const marcado = q('.es-explica') ?? q('.tabla-viva__fila.es-foco') ?? q('.ficha-plana__dato.es-foco');
  if (marcado) {
    const columna = marcado.querySelector('.columnas__valor:not(:empty)') ?? marcado.querySelector('.columnas__barra');
    return columna ? de(columna, true) : de(marcado);
  }
  return de(q('.respuesta__grafica > :not(.respuesta__destacado)') ?? q('.tabla-viva') ?? q('.linea-dia') ?? q('.ficha-plana'));
}

/**
 * El rectángulo de lo que se ve: en textos centrados, solo su PRIMER renglón (así el orbe se pega a donde empieza el
 * texto y no al borde de la caja, que en celular ocupa todo el ancho).
 */
function rectDeTexto(el: Element): DOMRect {
  const caja = el.getBoundingClientRect();
  const rg = document.createRange();
  rg.selectNodeContents(el);
  const rs = [...rg.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
  if (!rs.length) return caja;
  const top = Math.min(...rs.map((r) => r.top));
  const linea = rs.filter((r) => r.top < top + rs[0]!.height * 0.6);
  const left = Math.min(...linea.map((r) => r.left));
  const right = Math.max(...linea.map((r) => r.right));
  const bottom = Math.max(...linea.map((r) => r.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}

/**
 * Mientras explica, el orbe PRESENTA lo que dice (14 dic): grande, a un lado de la columna (o en su tarima del
 * celular), mirándolo. Si la pantalla se mueve, lo sigue; al terminar, regresa al pie.
 */
function useOrbeExplica(seccion: RefObject<HTMLElement | null>, e: Explicando | null) {
  const clave = e ? `${e.parte}|${e.foco ?? ''}` : '';
  const fuera = useRef(false);
  useEffect(() => respuestaMontada(), []);
  useEffect(() => {
    const sec = seccion.current;
    if (!sec || !e) {
      if (fuera.current) { fuera.current = false; void dejarDePresentar(); }
      return;
    }
    let destino: Element | null = null;
    let raf = 0;
    // La columna se mide UNA vez; al desplazarse la pantalla solo se recorre lo mismo que el destino (barato).
    let base: { col: DOMRect; top: number } | null = null;
    const tinte = getComputedStyle(sec).getPropertyValue('--tono').trim() || undefined;
    const ir = () => {
      if (!destino || !destino.isConnected) return;
      const r = rectDeTexto(destino);
      if (!base) base = { col: columnaDe(sec), top: r.top };
      const dy = r.top - base.top;
      const col = new DOMRect(base.col.left, base.col.top + dy, base.col.width, base.col.height);
      fuera.current = true;
      void presentar(r, col, tinte, destino);
    };
    // Espera un cuadro: el elemento recién marcado ya tiene su clase (es-explica) y su lugar.
    raf = requestAnimationFrame(() => {
      const d = destinoExplicado(sec, e);
      if (!d) return;
      destino = d.el;
      ir();
    });
    // Si la pantalla se desplaza o cambia de tamaño, el orbe se recoloca junto al mismo elemento.
    let pendiente = 0;
    const seguir = () => { cancelAnimationFrame(pendiente); pendiente = requestAnimationFrame(ir); };
    addEventListener('scroll', seguir, { capture: true, passive: true });
    addEventListener('resize', seguir, { passive: true });
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(pendiente);
      removeEventListener('scroll', seguir, { capture: true });
      removeEventListener('resize', seguir);
    };
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps

  // Si la respuesta se va mientras el orbe estaba fuera, regresa.
  useEffect(() => () => { if (fuera.current) void dejarDePresentar(); }, []);
}
