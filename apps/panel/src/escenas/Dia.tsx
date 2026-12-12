/**
 * Agenda de un día con un carril por persona. La usan tres escenas:
 * citas.dia (se llena), citas.agendar (aparece un bloque nuevo) y ESTRELLA citas.reagendar
 * (el bloque se levanta, viaja a la nueva hora y se asienta).
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { APARECE, CAE, CRECE_Y, CURVA, DUR, PASO, RESORTE, TIEMPO, entra } from './coreografia';
import { ejemplo, horaTexto, usar, vocabularioEjemplo, type Bloque, type DatosAgendar, type DatosDia, type DatosReagendar } from './datos';
import { Escena, Palomita, colorPersona, useVocabulario } from './piezas';
import { numero, palabras } from '../palabras';
import { useSinMovimiento } from '../graficas/movimiento';

export const SENALAR_DIA = 'escena-dia-mas-lleno';
export const SENALAR_AGENDAR = 'escena-agendar-nueva';
export const SENALAR_REAGENDAR = 'escena-reagendar-cita';

const pos = (d: DatosDia, b: { ini: number; fin: number }) => ({
  top: `${((b.ini - d.abre) / (d.cierra - d.abre)) * 100}%`,
  height: `${((b.fin - b.ini) / (d.cierra - d.abre)) * 100}%`,
});

function Rejilla({ d, conNombres = true, children, idCarril }: { d: DatosDia; conNombres?: boolean; children?: ReactNode; idCarril?: { i: number; id: string } }) {
  const n = Math.max(1, d.personas.length);
  const horas: number[] = [];
  for (let h = d.abre; h <= d.cierra; h += 120) horas.push(h);
  return (
    <div className="dia" style={{ '--n': n } as CSSProperties}>
      <ol className="dia__cabezas">
        {d.personas.map((p, i) => (
          <motion.li key={p.nombre} style={colorPersona(p.color)} variants={APARECE} custom={TIEMPO.grafico + i * PASO.columna}>
            <span className="leyenda__punto" aria-hidden="true" />{p.nombre}
          </motion.li>
        ))}
      </ol>
      <div className="dia__cuerpo">
        <ol className="dia__horas" aria-hidden="true">
          {horas.map((h) => (
            <motion.li key={h} style={{ top: `${((h - d.abre) / (d.cierra - d.abre)) * 100}%` }} variants={APARECE} custom={TIEMPO.grafico}>
              {(Math.floor(h / 60) % 12) || 12}
            </motion.li>
          ))}
        </ol>
        <div className="dia__carriles">
          {d.personas.map((p, i) => (
            <div key={p.nombre} className="dia__carril" style={{ ...colorPersona(p.color), left: `${(i / n) * 100}%`, width: `${100 / n}%` }} id={idCarril?.i === i ? idCarril.id : undefined}>
              <motion.span className="dia__riel" variants={CRECE_Y} custom={TIEMPO.grafico + i * PASO.columna} aria-hidden="true" />
            </div>
          ))}
          {d.citas.map((b, j) => (
            <motion.span
              key={`${b.persona}-${b.ini}-${j}`}
              className={`dia__bloque${b.origen ? ' dia__bloque--web' : ''}`}
              variants={CAE}
              custom={TIEMPO.grafico + 0.3 + Math.max(0, b.persona) * PASO.columna + Math.min(j, 40) * PASO.bloque}
              style={{ ...colorPersona(b.persona), ...pos(d, b), left: `${(Math.max(0, b.persona) / n) * 100}%`, width: `${100 / n}%` }}
            >
              {conNombres && b.fin - b.ini >= 30 && (
                <span className="dia__texto" title={b.origen ? `${b.cliente} · Nueva · desde ${b.origen}` : undefined}>
                  {b.cliente}
                  {b.origen && <span className="dia__web"> · Nueva<span className="dia__desde"> · {b.origen}</span></span>}
                </span>
              )}
            </motion.span>
          ))}
          {children}
        </div>
      </div>
    </div>
  );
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
  return (
    <Escena id="citas.dia" tono="agenda" clase="dia" frase={fraseDia(d, v)}>
      <Rejilla d={d} idCarril={{ i: masLlena(d), id: SENALAR_DIA }} />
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
  const n = Math.max(1, d.personas.length);
  const t = TIEMPO.cambio;
  const b = d.nueva;
  return (
    <Escena id="citas.agendar" tono="agenda" clase="dia" frase={fraseAgendar(d)}>
      <Rejilla d={d} conNombres={false}>
        <span className="dia__nuevo" id={SENALAR_AGENDAR} style={{ ...colorPersona(b.persona), ...pos(d, b), left: `${(b.persona / n) * 100}%`, width: `${100 / n}%` }}>
          <motion.span className="dia__onda" aria-hidden="true" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 2.2], opacity: [0, 0.8, 0] }} transition={{ duration: DUR.lenta * 1.4, delay: t, ease: CURVA.entra }} />
          <motion.span className="dia__bloque dia__bloque--nuevo" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...RESORTE, delay: t + 0.15 }}>
            <span className="dia__texto">{horaTexto(b.ini)} {b.cliente}</span>
          </motion.span>
          <Palomita retraso={t + 0.6} clase="dia__palomita" />
        </span>
      </Rejilla>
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

type Fase = 'quieto' | 'levanta' | 'viaja' | 'asienta';

export function EscenaReagendar({ datos }: { datos?: unknown }) {
  const d = datosReagendar(datos);
  const quieto = useSinMovimiento();
  const [fase, setFase] = useState<Fase>('quieto');
  const n = Math.max(1, d.personas.length);
  const m: Bloque = d.mover;
  const dur = m.fin - m.ini;
  const rango = d.cierra - d.abre;
  const dx = (d.a.persona - m.persona) * 100;
  const dy = ((d.a.ini - m.ini) / rango) * 100;

  useEffect(() => {
    setFase('quieto');
    const t0 = TIEMPO.cambio * 1000;
    const ts = [
      setTimeout(() => setFase('levanta'), t0),
      setTimeout(() => setFase('viaja'), t0 + 450),
      setTimeout(() => setFase('asienta'), t0 + 450 + DUR.lenta * 1400),
    ];
    return () => ts.forEach(clearTimeout);
  }, [datos]);

  const movido = fase === 'viaja' || fase === 'asienta';
  const arriba = fase === 'levanta' || fase === 'viaja';
  const horaVisible = fase === 'asienta' ? d.a.ini : m.ini;

  return (
    <Escena id="citas.reagendar" tono="agenda" clase="dia" frase={fraseReagendar(d)}>
      <Rejilla d={d} conNombres={false}>
        {/* Huella: dónde estaba */}
        <motion.span
          className="dia__huella"
          aria-hidden="true"
          style={{ ...colorPersona(m.persona), ...pos(d, m), left: `${(m.persona / n) * 100}%`, width: `${100 / n}%` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: fase === 'quieto' ? 0 : fase === 'asienta' ? 0 : 1 }}
          transition={entra(0, DUR.media)}
        />
        {/* Destino: se marca antes de que llegue */}
        <motion.span
          className="dia__destino"
          aria-hidden="true"
          style={{ ...colorPersona(d.a.persona), ...pos(d, { ini: d.a.ini, fin: d.a.ini + dur }), left: `${(d.a.persona / n) * 100}%`, width: `${100 / n}%` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: arriba ? 1 : 0 }}
          transition={entra(0, DUR.media)}
        />
        <motion.div
          className="dia__viajero"
          style={{ left: `${(m.persona / n) * 100}%`, width: `${100 / n}%` }}
          initial={false}
          animate={{ x: movido ? `${dx}%` : '0%', y: movido ? `${dy}%` : '0%' }}
          transition={quieto ? { duration: 0 } : { duration: DUR.lenta * 1.4, ease: CURVA.viaja }}
        >
          <motion.span
            className={`dia__bloque dia__bloque--mueve${arriba ? ' es-arriba' : ''}`}
            id={SENALAR_REAGENDAR}
            style={{ ...colorPersona(movido ? d.a.persona : m.persona), ...pos(d, m), left: 'var(--esp-1)', width: 'calc(100% - var(--esp-2))' }}
            initial={{ opacity: 0, y: -28 }}
            animate={{ opacity: 1, y: arriba ? -6 : 0, scale: arriba ? 1.08 : 1 }}
            transition={{ opacity: entra(TIEMPO.grafico + 0.4), y: fase === 'quieto' ? entra(TIEMPO.grafico + 0.4) : RESORTE, scale: RESORTE }}
          >
            <span className="dia__texto">{horaTexto(horaVisible)} {m.cliente}</span>
          </motion.span>
          {fase === 'asienta' && (
            <span className="dia__ancla" style={pos(d, m)}>
              <Palomita retraso={0.05} clase="dia__palomita" propia />
            </span>
          )}
        </motion.div>
      </Rejilla>
    </Escena>
  );
}
