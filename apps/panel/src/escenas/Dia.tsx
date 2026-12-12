/**
 * Un día de citas (T-045, minimalista). La usan tres escenas:
 * - citas.dia: un renglón por persona: su nombre, cuántas citas lleva (cuenta) y su día como una línea que se
 *   traza con sus citas marcadas encima. Una rayita del color de la sección marca "ahora".
 *   T-052 · Debajo, las citas del día en columnas (hora → cliente → servicio → persona) con scroll propio; la
 *   siguiente se enciende. Tocar a una persona deja solo sus citas (otra vez: todas).
 * - citas.agendar: el calendario se dibuja, la hora nueva se arma grande y la cita cae en la línea de su persona.
 * - ESTRELLA citas.reagendar: hora de antes → flecha que se traza → hora nueva; la marca viaja por la línea del día.
 */
import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { CAE, CRECE_X, CRECE_Y, CURVA, DUR, PASO, QUIETO, RESORTE, TIEMPO, TRAZO } from './coreografia';
import { ejemplo, horaTexto, usar, vocabularioEjemplo, type Bloque, type DatosAgendar, type DatosDia, type DatosReagendar } from './datos';
import { Contador, Escena, IconoTrazo, Palomita, TRAZOS, colorPersona, useVocabulario } from './piezas';
import { TextoArmado } from './textoArmado';
import { CitasEnColumnas } from './CitasEnColumnas';
import { numero, palabras } from '../palabras';

export const SENALAR_DIA = 'escena-dia-mas-lleno';
export const SENALAR_AGENDAR = 'escena-agendar-nueva';
export const SENALAR_REAGENDAR = 'escena-reagendar-cita';

const pct = (d: { abre: number; cierra: number }, min: number) => `${Math.min(100, Math.max(0, ((min - d.abre) / (d.cierra - d.abre)) * 100))}%`;

/** El día de una persona como una línea: la base se traza y sus citas aparecen encima, de izquierda a derecha. */
function Pista({ d, citas, retraso, ahora, children }: { d: DatosDia; citas: Bloque[]; retraso: number; ahora?: number | null; children?: ReactNode }) {
  return (
    <span className="pista" aria-hidden="true">
      <motion.span className="pista__base" variants={CRECE_X} custom={retraso} />
      {citas.map((b, j) => (
        <motion.span
          key={`${b.ini}-${j}`}
          className={`pista__cita${b.origen ? ' pista__cita--web' : ''}`}
          style={{ left: pct(d, b.ini), width: `calc(${pct(d, b.fin)} - ${pct(d, b.ini)})` }}
          variants={CRECE_Y}
          custom={retraso + 0.25 + Math.min(j, 12) * PASO.fila * 0.6}
        />
      ))}
      {ahora != null && <motion.span className="pista__ahora" style={{ left: pct(d, ahora) }} variants={CRECE_Y} custom={retraso + 0.9} />}
      {children}
    </span>
  );
}

/** Las horas de la jornada debajo de la línea (inicio, mitad, cierre). */
function Eje({ d, retraso }: { d: DatosDia; retraso: number }) {
  const medio = Math.round((d.abre + d.cierra) / 120) * 60;
  return (
    <span className="eje" aria-hidden="true">
      {[d.abre, medio, d.cierra].map((h, i) => (
        <span key={h} className="eje__hora" style={{ left: pct(d, h) }}>
          <TextoArmado texto={horaTexto(h)} retraso={retraso + i * 0.08} acento={false} />
        </span>
      ))}
    </span>
  );
}

/** Minuto actual si el día que se ve es hoy y estamos dentro del horario; si no, null. */
function ahoraEn(d: DatosDia): number | null {
  if (d.dicho) return null;
  const a = new Date();
  const m = a.getHours() * 60 + a.getMinutes();
  return m > d.abre && m < d.cierra ? m : null;
}

/* ── citas.dia ───────────────────────────────────────────── */

function datosDia(datos: unknown): DatosDia {
  return usar<DatosDia>(datos, ['citas', 'personas', 'abre'], ejemplo.dia);
}
function masLlena(d: DatosDia): number {
  const cuenta = d.personas.map((_, i) => d.citas.filter((b) => b.persona === i).length);
  return cuenta.indexOf(Math.max(...cuenta));
}

export function fraseDia(datos?: unknown, vv?: Vocabulario): string {
  const d = datosDia(datos);
  const v = palabras(vv ?? vocabularioEjemplo());
  const cuando = d.dicho ? d.dicho.charAt(0).toUpperCase() + d.dicho.slice(1) : 'Hoy';
  if (!d.citas.length) return `${cuando} no hay citas todavía.`;
  const k = masLlena(d);
  return `${cuando}: ${numero(d.citas.length)} citas. ${d.personas[k]?.nombre ?? ''} es el ${v.persona} con más.`;
}

export function EscenaDia({ datos }: { datos?: unknown }) {
  const d = datosDia(datos);
  const v = useVocabulario();
  const k = masLlena(d);
  const ahora = ahoraEn(d);
  const [solo, setSolo] = useState<number | null>(null);
  const citas = d.citas.filter((b) => solo === null || b.persona === solo).sort((a, b) => a.ini - b.ini || a.persona - b.persona);
  const siguiente = ahora === null ? -1 : citas.findIndex((b) => b.fin > ahora);
  const tLista = solo !== null ? 0 : TIEMPO.grafico + d.personas.length * PASO.columna * 2 + 0.3;
  const titulo = solo !== null ? `Citas de ${d.personas[solo]?.nombre ?? ''}` : 'Citas del día';
  return (
    <Escena id="citas.dia" tono="agenda" clase="jornada" frase={fraseDia(d, v)}>
      <ol className="jornada">
        {d.personas.map((p, i) => {
          const t = TIEMPO.grafico + i * PASO.columna * 2;
          const suyas = d.citas.filter((b) => b.persona === i);
          return (
            <li key={p.nombre} className={`jornada__fila${i === k ? ' es-max' : ''}${solo === i ? ' es-elegida' : ''}${solo !== null && solo !== i ? ' es-tenue' : ''}`} style={colorPersona(p.color)} id={i === k ? SENALAR_DIA : undefined}>
              <button type="button" className="jornada__nombre" aria-pressed={solo === i} onClick={() => setSolo((s) => (s === i ? null : i))}>
                <TextoArmado texto={p.nombre} retraso={t} acento={false} />
                <span className="visually-hidden">{`: ${suyas.length} citas. Toca para ver solo las suyas.`}</span>
              </button>
              <span className="jornada__cuenta">
                <Contador valor={suyas.length} retraso={t + 0.1} formato={numero} clase="jornada__cifra" />
              </span>
              <Pista d={d} citas={suyas} retraso={t + 0.1} ahora={ahora} />
            </li>
          );
        })}
        <li className="jornada__fila jornada__fila--eje" aria-hidden="true">
          <Eje d={d} retraso={TIEMPO.grafico + 0.5} />
        </li>
      </ol>
      {citas.length > 0 && (
        <div className="proximas proximas--dia" key={solo ?? 'todas'}>
          <TextoArmado como="h3" className="proximas__titulo" texto={titulo} retraso={tLista} acento={false} />
          <CitasEnColumnas grupos={[{ citas }]} personas={d.personas} titulo={titulo} retraso={tLista + 0.1} foco={siguiente >= 0 ? [0, siguiente] : null} ahora={ahora} />
        </div>
      )}
    </Escena>
  );
}

/* ── citas.agendar ───────────────────────────────────────── */

function datosAgendar(datos: unknown): DatosAgendar {
  return usar<DatosAgendar>(datos, ['citas', 'personas', 'nueva'], ejemplo.agendar);
}

export function fraseAgendar(datos?: unknown): string {
  const d = datosAgendar(datos);
  const p = d.personas[d.nueva.persona]?.nombre ?? '';
  return `Listo: ${d.nueva.cliente} ${d.nueva.cuando} a las ${horaTexto(d.nueva.ini)} con ${p}.`;
}

export function EscenaAgendar({ datos }: { datos?: unknown }) {
  const d = datosAgendar(datos);
  const b = d.nueva;
  const p = d.personas[b.persona]?.nombre ?? '';
  const t = TIEMPO.grafico;
  const suyas = d.citas.filter((x) => x.persona === b.persona);
  return (
    <Escena id="citas.agendar" tono="agenda" clase="momento" frase={fraseAgendar(d)}>
      <div className="momento" style={colorPersona(b.persona)}>
        <IconoTrazo trazos={[...TRAZOS.agendado]} retraso={t} clase="momento__icono" />
        <TextoArmado como="p" className="momento__hora" texto={horaTexto(b.ini)} retraso={t + 0.35} />
        <TextoArmado como="p" className="momento__quien" texto={b.cliente ?? ''} retraso={t + 0.6} acento={false} />
        <span className="momento__detalle"><TextoArmado texto={`${b.cuando} · con ${p}`} retraso={t + 0.75} acento={false} /></span>
        <span className="momento__pista">
          <Pista d={d} citas={suyas} retraso={t + 0.5}>
            <motion.span
              className="pista__cita pista__cita--nueva"
              id={SENALAR_AGENDAR}
              style={{ left: pct(d, b.ini), width: `calc(${pct(d, b.fin)} - ${pct(d, b.ini)})` }}
              variants={CAE}
              custom={TIEMPO.cambio - 0.6}
            />
          </Pista>
          <Eje d={d} retraso={t + 0.7} />
        </span>
      </div>
    </Escena>
  );
}

/* ── ESTRELLA citas.reagendar ────────────────────────────── */

function datosReagendar(datos: unknown): DatosReagendar {
  return usar<DatosReagendar>(datos, ['citas', 'personas', 'mover', 'a'], ejemplo.reagendar);
}

export function fraseReagendar(datos?: unknown): string {
  const d = datosReagendar(datos);
  const de = d.personas[d.mover.persona]?.nombre;
  const a = d.personas[d.a.persona]?.nombre;
  const con = a && a !== de ? ` con ${a}` : '';
  return `${d.mover.cliente ?? 'La cita'} pasa de las ${horaTexto(d.mover.ini)} a las ${horaTexto(d.a.ini)}${con}.`;
}

export function EscenaReagendar({ datos }: { datos?: unknown }) {
  const d = datosReagendar(datos);
  const m: Bloque = d.mover;
  const dur = m.fin - m.ini;
  const de = d.personas[m.persona]?.nombre ?? '';
  const a = d.personas[d.a.persona]?.nombre ?? '';
  const t = TIEMPO.grafico;
  const suyas = d.citas.filter((x) => x.persona === d.a.persona);
  const viaja = TIEMPO.cambio;
  return (
    <Escena id="citas.reagendar" tono="agenda" clase="momento" frase={fraseReagendar(d)}>
      <div className="momento" style={colorPersona(d.a.persona)}>
        <p className="mueve" aria-hidden="true">
          <TextoArmado className="mueve__antes" texto={horaTexto(m.ini)} retraso={t + 0.1} acento={false} />
          <svg className="mueve__flecha" viewBox="0 0 48 48">
            <motion.path d="M4 24 H42" variants={TRAZO} custom={t + 0.45} />
            <motion.path d="M31 13 L42 24 L31 35" variants={TRAZO} custom={t + 0.7} />
          </svg>
          <TextoArmado className="mueve__despues" texto={horaTexto(d.a.ini)} retraso={t + 0.85} />
          <Palomita retraso={viaja + DUR.lenta * 1.4} clase="momento__palomita" />
        </p>
        <TextoArmado como="p" className="momento__quien" texto={m.cliente ?? 'La cita'} retraso={t + 1} acento={false} />
        <span className="momento__detalle">
          <TextoArmado texto={a && a !== de ? `Antes con ${de} · ahora con ${a}` : `Con ${de}`} retraso={t + 1.1} acento={false} />
        </span>
        <span className="momento__pista">
          <Pista d={d} citas={suyas} retraso={t + 0.6}>
            {/* Huella: donde estaba (se queda marcada en línea punteada) */}
            <motion.span className="pista__huella" style={{ left: pct(d, m.ini), width: `calc(${pct(d, m.fin)} - ${pct(d, m.ini)})` }} variants={CRECE_Y} custom={t + 0.9} />
            {/* La cita viaja de la hora vieja a la nueva y se asienta */}
            <motion.span
              className="pista__cita pista__cita--nueva"
              id={SENALAR_REAGENDAR}
              style={{ width: `calc(${pct(d, m.ini + dur)} - ${pct(d, m.ini)})` }}
              initial={{ left: pct(d, m.ini), opacity: 0 }}
              animate={{ left: pct(d, d.a.ini), opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: DUR.rapida } }}
              transition={QUIETO
                ? { duration: 0 }
                : { left: { duration: DUR.lenta * 1.4, ease: CURVA.viaja, delay: viaja }, opacity: { ...RESORTE, delay: t + 0.9 } }}
            />
          </Pista>
          <Eje d={d} retraso={t + 0.8} />
        </span>
      </div>
    </Escena>
  );
}

