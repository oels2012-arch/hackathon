/**
 * ESTRELLA · Calendario de la semana. Se arma día por día (encabezado, riel), las citas caen como bloques del
 * color de cada persona y al final se marca el día más lleno con la estrella.
 */
import type { CSSProperties } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { APARECE, CAE, CRECE_Y, PASO, REMATE, TIEMPO } from './coreografia';
import { diaLargo, ejemplo, usar, type DatosSemana } from './datos';
import { Escena, Leyenda, Marca, colorPersona } from './piezas';
import { numero } from '../palabras';

export const SENALAR = 'escena-semana-mas-lleno';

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
  const k = masLleno(d);
  const dia = d.dias[k];
  if (!dia || !dia.citas.length) return 'Tu semana aún está libre.';
  return `El ${diaLargo(dia.etiqueta)} es tu día más lleno: ${numero(dia.citas.length)} citas.`;
}

export function EscenaSemana({ datos }: { datos?: unknown }) {
  const d = datosDe(datos);
  const k = masLleno(d);
  const rango = d.cierra - d.abre;
  const horas: number[] = [];
  for (let h = d.abre; h <= d.cierra; h += 120) horas.push(h);
  const lanes = Math.max(1, d.personas.length);
  const remate = TIEMPO.grafico + d.dias.length * PASO.dia + 0.8;

  return (
    <Escena id="citas.semana" tono="agenda" clase="semana" frase={frase(d)}>
      <div className="semana" style={{ '--dias': d.dias.length } as CSSProperties}>
        <ol className="semana__horas" aria-hidden="true">
          {horas.map((h) => (
            <motion.li key={h} style={{ top: `${((h - d.abre) / rango) * 100}%` }} variants={APARECE} custom={TIEMPO.grafico}>
              {(Math.floor(h / 60) % 12) || 12}
            </motion.li>
          ))}
        </ol>
        <ol className="semana__dias">
          {d.dias.map((dia, i) => {
            const t = TIEMPO.grafico + i * PASO.dia;
            const lleno = i === k && dia.citas.length > 0;
            return (
              <li key={`${dia.etiqueta}-${dia.numero}`} className={`semana__dia${lleno ? ' es-lleno' : ''}${dia.hoy ? ' es-hoy' : ''}`} id={lleno ? SENALAR : undefined}>
                <motion.p className="semana__cabeza" variants={APARECE} custom={t}>
                  <span>{dia.etiqueta}</span>
                  <b>{dia.numero}</b>
                </motion.p>
                <div className="semana__columna">
                  <motion.span className="semana__riel" variants={CRECE_Y} custom={t} aria-hidden="true" />
                  {dia.citas.map((b, j) => (
                    <motion.span
                      key={j}
                      className={`semana__bloque${b.origen ? ' semana__bloque--web' : ''}`}
                      aria-hidden="true"
                      variants={CAE}
                      custom={t + 0.25 + j * PASO.bloque}
                      style={{
                        ...colorPersona(b.persona),
                        top: `${((b.ini - d.abre) / rango) * 100}%`,
                        height: `${((b.fin - b.ini) / rango) * 100}%`,
                        left: `${(Math.max(0, b.persona) / lanes) * 100}%`,
                        width: `${100 / lanes}%`,
                      }}
                    />
                  ))}
                  {lleno && <motion.span className="semana__aro" aria-hidden="true" variants={REMATE} custom={remate} />}
                </div>
                <p className="visually-hidden">{`${dia.etiqueta} ${dia.numero}: ${dia.citas.length} citas`}</p>
                {lleno && (
                  <p className="semana__cuenta" aria-hidden="true">
                    <Marca retraso={remate} clase="semana__marca" />
                    <motion.span variants={APARECE} custom={remate + 0.15}>{numero(dia.citas.length)}</motion.span>
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <Leyenda personas={d.personas} retraso={TIEMPO.grafico + 0.3} />
    </Escena>
  );
}
