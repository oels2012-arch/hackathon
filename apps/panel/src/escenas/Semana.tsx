/**
 * ESTRELLA · La semana, como una agenda bien hecha (T-045): arriba, una cifra grande por día que cuenta y una
 * barra que crece (el día más lleno, del color de la sección y con la estrella); al lado, lo que sigue.
 * T-052 · Las citas se leen de izquierda a derecha en columnas (hora → cliente → servicio → persona) y cada día
 * se toca: tocar un día enseña TODAS sus citas; tocarlo otra vez regresa a "Lo que sigue".
 */
import { useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { CRECE_X, CRECE_Y, PASO, TIEMPO } from './coreografia';
import { diaLargo, ejemplo, usar, type DatosSemana } from './datos';
import { Contador, Escena, Marca } from './piezas';
import { CitasEnColumnas, type GrupoCitas } from './CitasEnColumnas';
import { TextoArmado } from './textoArmado';
import { mayuscula, numero } from '../palabras';

export const SENALAR = 'escena-semana-mas-lleno';
/** Cuántas citas se ven en "Lo que sigue" (el área se desliza). */
const VISIBLES = 10;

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

/** Las próximas citas desde hoy, agrupadas por día (si la semana no incluye hoy, desde el primer día). */
function proximas(d: DatosSemana): GrupoCitas[] {
  const hoy = d.dias.findIndex((x) => x.hoy);
  const ahora = new Date();
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  const grupos: GrupoCitas[] = [];
  let n = 0;
  for (let i = Math.max(0, hoy); i < d.dias.length && n < VISIBLES; i++) {
    const dia = d.dias[i]!;
    const citas = [...dia.citas].filter((b) => i !== hoy || b.fin > min).sort((a, b) => a.ini - b.ini).slice(0, VISIBLES - n);
    n += citas.length;
    if (citas.length) grupos.push({ dia: i === hoy ? 'Hoy' : `${mayuscula(diaLargo(dia.etiqueta))} ${dia.numero}`, citas });
  }
  return grupos;
}

export function EscenaSemana({ datos }: { datos?: unknown }) {
  const d = datosDe(datos);
  const k = masLleno(d);
  const max = Math.max(1, ...d.dias.map((x) => x.citas.length));
  const remate = TIEMPO.grafico + d.dias.length * PASO.dia + 0.6;
  const [elegido, setElegido] = useState<number | null>(null);
  const diaElegido = elegido !== null ? d.dias[elegido] : undefined;
  const grupos: GrupoCitas[] = diaElegido ? [{ citas: [...diaElegido.citas].sort((a, b) => a.ini - b.ini) }] : proximas(d);
  const hayCitas = grupos.some((g) => g.citas.length);
  const t0 = elegido !== null ? 0 : TIEMPO.grafico + d.dias.length * PASO.dia * 0.5;
  const titulo = diaElegido
    ? `${diaElegido.hoy ? 'Hoy' : `${mayuscula(diaLargo(diaElegido.etiqueta))} ${diaElegido.numero}`}: ${numero(diaElegido.citas.length)} citas`
    : 'Lo que sigue';

  return (
    <Escena id="citas.semana" tono="agenda" clase="semana" frase={frase(d)}>
      <ol className="semana" style={{ '--dias': d.dias.length } as CSSProperties}>
        {d.dias.map((dia, i) => {
          const t = TIEMPO.grafico + i * PASO.dia;
          const lleno = i === k && dia.citas.length > 0;
          return (
            <li key={`${dia.etiqueta}-${dia.numero}`} className="semana__celda" id={lleno ? SENALAR : undefined}>
              <button
                type="button"
                className={`semana__dia${lleno ? ' es-lleno' : ''}${dia.hoy ? ' es-hoy' : ''}${elegido === i ? ' es-elegido' : ''}`}
                aria-pressed={elegido === i}
                onClick={() => setElegido((e) => (e === i ? null : i))}
              >
                <span className="semana__marca-lugar">{lleno && <Marca retraso={remate} clase="semana__marca" />}</span>
                <Contador valor={dia.citas.length} retraso={t} formato={numero} clase="semana__cifra" />
                <span className="semana__pista" aria-hidden="true">
                  <motion.span className="semana__barra" style={{ height: `${Math.max(4, (dia.citas.length / max) * 100)}%` }} variants={CRECE_Y} custom={t + 0.1} />
                </span>
                <TextoArmado className="semana__etiqueta" texto={dia.hoy ? 'Hoy' : dia.etiqueta} retraso={t + 0.15} acento={false} />
                <span className="visually-hidden">{`${diaLargo(dia.etiqueta)} ${dia.numero}: ${dia.citas.length} citas. Toca para verlas.`}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {hayCitas && (
        <div className="proximas" key={elegido ?? 'sigue'}>
          <motion.span className="proximas__linea" variants={CRECE_X} custom={t0} aria-hidden="true" />
          <TextoArmado como="h3" className="proximas__titulo" texto={titulo} retraso={t0 + 0.1} acento={false} />
          <CitasEnColumnas grupos={grupos} personas={d.personas} titulo={titulo} retraso={t0 + 0.15} foco={elegido === null ? [0, 0] : null} />
        </div>
      )}
    </Escena>
  );
}
