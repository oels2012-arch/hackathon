/**
 * T-052 · Las citas "limpias, que se lean" (Eddy): el humano lee de izquierda a derecha, así que cada cita va en
 * columnas alineadas HORA → CLIENTE → SERVICIO → PERSONA, con jerarquía clara (hora en el color de la sección,
 * cliente grande, servicio normal, persona en su color). Si son de varios días, el día va como separador.
 * Área con scroll propio (la página no se mueve; con el dedo funciona). Cada celda se arma palabra por palabra.
 * La siguiente cita (o la que se señala) se enciende con una línea fina a la izquierda, sin caja.
 */
import { Fragment, type CSSProperties } from 'react';
import { TextoArmado } from './textoArmado';
import { horaTexto, type Bloque, type Persona } from './datos';
import { colorPersona, useVocabulario } from './piezas';
import { mayuscula } from '../palabras';

export interface GrupoCitas { dia?: string; citas: Bloque[] }

interface Props {
  grupos: GrupoCitas[];
  personas: Persona[];
  titulo: string;
  retraso: number;
  /** Cita encendida: [grupo, índice]. */
  foco?: [number, number] | null;
  /** Citas que ya pasaron (se ven más tenues): minuto de ahora si el día es hoy. */
  ahora?: number | null;
}

/** Filas que se arman con escalón; las de más abajo ya están cuando se desliza hasta ellas. */
const ARMADAS = 9;

export function CitasEnColumnas({ grupos, personas, titulo, retraso, foco, ahora }: Props) {
  const v = useVocabulario();
  let n = 0;
  const total = grupos.reduce((s, g) => s + g.citas.length, 0);
  return (
    <div className="cec" role="table" aria-label={titulo} aria-rowcount={total + 1} style={{ '--t-cec': `${(retraso + 0.15).toFixed(3)}s` } as CSSProperties}>
      <div className="cec__renglon cec__cabeza" role="row">
        {['Hora', mayuscula(v.cliente), mayuscula(v.servicio), mayuscula(v.persona)].map((h, j) => (
          <span key={h} role="columnheader" className="cec__th">
            <TextoArmado texto={h} retraso={retraso + j * 0.05} acento={false} />
          </span>
        ))}
      </div>
      <div className="cec__cuerpo" role="rowgroup" tabIndex={0} aria-label={`${titulo}: se desliza`}>
        {grupos.map((g, gi) => (
          <Fragment key={`${g.dia ?? ''}-${gi}`}>
            {g.dia && (
              <div className="cec__dia" role="row" style={{ '--i': Math.min(n, ARMADAS) } as CSSProperties}>
                <span role="cell"><TextoArmado texto={g.dia} retraso={retraso + 0.15 + Math.min(n, ARMADAS) * 0.08} acento={false} /></span>
              </div>
            )}
            {g.citas.map((b, i) => {
              const k = Math.min(n++, ARMADAS);
              const t = retraso + 0.2 + k * 0.08;
              const encendida = foco?.[0] === gi && foco?.[1] === i;
              const paso = ahora != null && b.fin <= ahora;
              const quien = personas[b.persona]?.nombre ?? '';
              return (
                <div
                  key={`${b.ini}-${b.persona}-${i}`}
                  role="row"
                  className={`cec__renglon cec__fila${encendida ? ' es-foco' : ''}${paso ? ' es-pasada' : ''}`}
                  style={{ '--i': k, ...colorPersona(b.persona) } as CSSProperties}
                >
                  <span role="cell" className="cec__hora"><TextoArmado texto={horaTexto(b.ini)} retraso={t} acento={false} /></span>
                  <span role="cell" className="cec__cliente"><TextoArmado texto={b.cliente ?? 'Cita'} retraso={t + 0.05} acento={false} /></span>
                  <span role="cell" className="cec__servicio"><TextoArmado texto={b.servicio ?? ''} retraso={t + 0.1} acento={false} /></span>
                  <span role="cell" className="cec__persona"><TextoArmado texto={quien} retraso={t + 0.15} acento={false} /></span>
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
