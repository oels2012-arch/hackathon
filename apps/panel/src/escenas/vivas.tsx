/** Gráficas "en video": crecen en secuencia, cuentan y marcan la mayor con la estrella. */
import type { CSSProperties } from 'react';
import { motion } from 'motion/react';
import { formatear } from '../graficas/Cifra';
import { APARECE, CRECE_X, CRECE_Y, DUR, FILA, PASO, TIEMPO, TRAZO, entra } from './coreografia';
import type { Fila, Punto } from './datos';
import { Contador, Marca, colorPersona } from './piezas';
import { TextoArmado } from './textoArmado';

type Unidad = 'dinero' | 'numero';

/** Columnas que crecen una tras otra; la más alta lleva estrella y su cifra. */
export function ColumnasVivas({ puntos, unidad, moneda, idMax, foco }: { puntos: Punto[]; unidad: Unidad; moneda: string; idMax?: string; /** Columna en foco ("ayer"); sin foco, la más alta. */ foco?: number }) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  const iMax = foco ?? puntos.findIndex((p) => p.valor === max);
  const remate = TIEMPO.grafico + puntos.length * PASO.columna + 0.7;
  return (
    <ol className="cols" style={{ '--n': puntos.length } as CSSProperties}>
      {puntos.map((p, i) => {
        const es = i === iMax;
        return (
          <li key={`${p.etiqueta}-${i}`} className={`cols__col${es ? ' es-max' : ''}`} id={es ? idMax : undefined}>
            <span className="cols__cifra">
              {es && <Marca retraso={remate} clase="cols__marca" />}
              {es && (
                <motion.span variants={APARECE} custom={remate}>
                  <Contador valor={p.valor} retraso={remate} formato={(n) => formatear(n, unidad, moneda)} paso={unidad === 'dinero' ? 100 : 1} />
                </motion.span>
              )}
            </span>
            <span className="cols__pista" aria-hidden="true">
              <motion.span className="cols__barra" style={{ height: `${Math.max(1.5, (p.valor / max) * 100)}%` }} variants={CRECE_Y} custom={TIEMPO.grafico + i * PASO.columna} />
            </span>
            <TextoArmado className="cols__etiqueta" texto={p.etiqueta} retraso={TIEMPO.grafico + i * PASO.columna + 0.1} acento={false} />
            <span className="visually-hidden">{`${p.etiqueta}: ${formatear(p.valor, unidad, moneda)}`}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Barras horizontales (ranking). La primera lleva estrella. Las cifras cuentan. */
export function BarrasVivas({ puntos, unidad, moneda, idMax }: { puntos: Punto[]; unidad: Unidad; moneda: string; idMax?: string }) {
  const max = Math.max(1, ...puntos.map((p) => p.valor));
  return (
    <ol className="barrasv">
      {puntos.map((p, i) => {
        const t = TIEMPO.grafico + i * PASO.columna * 1.6;
        return (
          <motion.li key={p.etiqueta} className={`barrasv__fila${i === 0 ? ' es-max' : ''}`} id={i === 0 ? idMax : undefined} variants={APARECE} custom={t}>
            <TextoArmado className="barrasv__etiqueta" texto={p.etiqueta} retraso={t} acento={false} />
            <span className="barrasv__valor"><Contador valor={p.valor} retraso={t} formato={(n) => formatear(n, unidad, moneda)} paso={unidad === 'dinero' ? 100 : 1} /></span>
            <span className="barrasv__pista" aria-hidden="true">
              <motion.span className="barrasv__barra" style={{ width: `${(p.valor / max) * 100}%` }} variants={CRECE_X} custom={t + 0.1} />
              {i === 0 && <Marca retraso={TIEMPO.remate + 0.2} clase="barrasv__marca" />}
            </span>
          </motion.li>
        );
      })}
    </ol>
  );
}

/** Anillo de porcentaje que se llena y cuenta. */
export function Anillo({ pct, nombre, color, retraso, top, id }: { pct: number; nombre: string; color: number; retraso: number; top?: boolean; id?: string }) {
  return (
    <motion.li className={`anillo${top ? ' es-max' : ''}`} style={colorPersona(color)} variants={APARECE} custom={retraso} id={id}>
      <span className="anillo__dibujo">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="50" className="anillo__pista" />
          <motion.circle
            cx="60" cy="60" r="50" className="anillo__lleno" transform="rotate(-90 60 60)"
            variants={{ ...TRAZO, visible: { pathLength: Math.max(0.001, pct / 100), opacity: 1, transition: entra(retraso + 0.1, DUR.lenta * 1.5) } }}
          />
        </svg>
        <span className="anillo__cifra"><Contador valor={pct} retraso={retraso + 0.1} formato={(n) => `${Math.round(n)}%`} /></span>
        {top && <Marca retraso={TIEMPO.remate + 0.4} clase="anillo__marca" />}
      </span>
      <TextoArmado className="anillo__nombre" texto={nombre} retraso={retraso + 0.2} acento={false} />
    </motion.li>
  );
}

/** Filas que entran una por una (tablas y listas). */
export function Filas({ filas, idPrimera }: { filas: Fila[]; idPrimera?: string }) {
  return (
    <ol className="filas">
      {filas.map((f, i) => (
        <motion.li key={`${f.titulo}-${i}`} className="filas__fila" data-marca={f.marca} variants={FILA} custom={i} id={i === 0 ? idPrimera : undefined}>
          <span className="filas__titulo">{f.titulo}</span>
          <span className="filas__detalle">{f.detalle}</span>
          {f.extra && <span className="filas__extra">{f.extra}</span>}
        </motion.li>
      ))}
    </ol>
  );
}
