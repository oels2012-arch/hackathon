/**
 * ESTRELLA · La semana, como una agenda bien hecha (T-045): arriba, una cifra grande por día que cuenta y una
 * barra que crece (el día más lleno, del color de la sección y con la estrella); abajo, solo las próximas cinco
 * citas con hora, nombre y quién atiende. Mucho aire, nada de bloquecitos.
 */
import type { CSSProperties } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { CRECE_X, CRECE_Y, PASO, TIEMPO } from './coreografia';
import { diaLargo, ejemplo, horaTexto, usar, type Bloque, type DatosSemana } from './datos';
import { Contador, Escena, Marca, Renglon, colorPersona } from './piezas';
import { TextoArmado } from './textoArmado';
import { numero } from '../palabras';

export const SENALAR = 'escena-semana-mas-lleno';
/** Cuántas citas se ven en detalle (las próximas). */
const VISIBLES = 5;

function datosDe(datos: unknown): DatosSemana {
  return usar<DatosSemana>(datos, ['dias', 'personas'], ejemplo.semana);
}

function masLleno(d: DatosSemana): number {
  let k = 0;
  d.dias.forEach((x, i) => { if (x.citas.length > d.dias[k]!.citas.length) k = i; });
  return k;
}

export function frase(datos?: unknown, _v?: Vocabulario): string {
  const d = datosDe(datos);
  const total = d.dias.reduce((s, x) => s + x.citas.length, 0);
  const dia = d.dias[masLleno(d)];
  if (!dia || !total) return 'Tu semana aún está libre.';
  return `Esta semana tienes ${numero(total)} citas; el ${diaLargo(dia.etiqueta)} va lleno.`;
}

/** Las próximas citas desde hoy (si la semana no incluye hoy, desde el primer día). */
function proximas(d: DatosSemana): { b: Bloque; dia: string }[] {
  const hoy = d.dias.findIndex((x) => x.hoy);
  const ahora = new Date();
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  const lista: { b: Bloque; dia: string }[] = [];
  for (let i = Math.max(0, hoy); i < d.dias.length && lista.length < VISIBLES; i++) {
    const dia = d.dias[i]!;
    const nombre = i === hoy ? 'Hoy' : dia.etiqueta;
    const citas = [...dia.citas].filter((b) => i !== hoy || b.fin > min).sort((a, b) => a.ini - b.ini);
    for (const b of citas) { if (lista.length < VISIBLES) lista.push({ b, dia: nombre }); }
  }
  return lista;
}

export function EscenaSemana({ datos }: { datos?: unknown }) {
  const d = datosDe(datos);
  const k = masLleno(d);
  const max = Math.max(1, ...d.dias.map((x) => x.citas.length));
  const remate = TIEMPO.grafico + d.dias.length * PASO.dia + 0.6;
  const lista = proximas(d);
  const t0 = TIEMPO.grafico + d.dias.length * PASO.dia * 0.5;

  return (
    <Escena id="citas.semana" tono="agenda" clase="semana" frase={frase(d)}>
      <ol className="semana" style={{ '--dias': d.dias.length } as CSSProperties}>
        {d.dias.map((dia, i) => {
          const t = TIEMPO.grafico + i * PASO.dia;
          const lleno = i === k && dia.citas.length > 0;
          return (
            <li key={`${dia.etiqueta}-${dia.numero}`} className={`semana__dia${lleno ? ' es-lleno' : ''}${dia.hoy ? ' es-hoy' : ''}`} id={lleno ? SENALAR : undefined}>
              <span className="semana__marca-lugar">{lleno && <Marca retraso={remate} clase="semana__marca" />}</span>
              <Contador valor={dia.citas.length} retraso={t} formato={numero} clase="semana__cifra" />
              <span className="semana__pista" aria-hidden="true">
                <motion.span className="semana__barra" style={{ height: `${Math.max(4, (dia.citas.length / max) * 100)}%` }} variants={CRECE_Y} custom={t + 0.1} />
              </span>
              <TextoArmado className="semana__etiqueta" texto={dia.hoy ? 'Hoy' : dia.etiqueta} retraso={t + 0.15} acento={false} />
              <span className="visually-hidden">{`${diaLargo(dia.etiqueta)} ${dia.numero}: ${dia.citas.length} citas`}</span>
            </li>
          );
        })}
      </ol>

      {lista.length > 0 && (
        <div className="proximas">
          <motion.span className="proximas__linea" variants={CRECE_X} custom={t0} aria-hidden="true" />
          <TextoArmado como="h3" className="proximas__titulo" texto="Lo que sigue" retraso={t0 + 0.1} acento={false} />
          <ol className="renglones">
            {lista.map(({ b, dia }, i) => {
              const quien = d.personas[b.persona]?.nombre ?? '';
              const nueva = b.origen ? ' · Nueva' : '';
              return (
                <Renglon
                  key={`${dia}-${b.ini}-${b.persona}-${i}`}
                  i={i}
                  dato={horaTexto(b.ini)}
                  titulo={b.cliente ?? 'Cita'}
                  detalle={`${dia === 'Hoy' ? '' : `${dia} · `}${quien}${nueva}`}
                  estiloDetalle={colorPersona(b.persona)}
                />
              );
            })}
          </ol>
        </div>
      )}
    </Escena>
  );
}
