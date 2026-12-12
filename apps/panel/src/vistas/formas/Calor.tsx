/**
 * Forma "calor" · ¿Cuándo vendes más? Rejilla día × hora: cada cuadro se enciende según lo que se vende en promedio
 * a esa hora (una sola tinta, de clara a fuerte: escala secuencial de dataviz). El cuadro más fuerte lleva un
 * anillo fino y su lectura va arriba como insight ("Sábado, 5 pm"). Al pasar el cursor / el dedo / el foco por
 * un cuadro, esa lectura cambia a él (sin caja flotante).
 * Orbe: el día que se explica (lun, mar…) enciende su fila (`es-explica`) y el resto baja.
 * Se arma en diagonal (cada cuadro escala y aparece); al salir se apagan.
 */
import { useMemo, useState, type CSSProperties } from 'react';
import type { Datos } from '../../datos/ejemplo';
import { formatear } from '../../graficas/Cifra';
import { mayuscula } from '../../palabras';
import { DIAS_CORTOS, DIAS_LARGOS, horaCorta, mapaDeCalor } from './mapaCalor';

interface Props {
  datos: Datos;
  ahora: Date;
  titulo: string;
  retraso?: number;
  /** Etiqueta del día que se está explicando ("sáb"). */
  foco?: string;
}

const PASOS = 5;

export function Calor({ datos, ahora, titulo, retraso = 0, foco }: Props) {
  const m = useMemo(() => mapaDeCalor(datos, ahora), [datos, ahora]);
  const [encima, setEncima] = useState<{ f: number; k: number } | null>(null);
  const moneda = datos.negocio.moneda;
  const fFoco = foco ? m.dias.findIndex((dia) => DIAS_CORTOS[dia] === foco) : -1;
  const max = Math.max(1, m.max.valor);
  const paso = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * PASOS)));
  const lectura = encima
    ? { dia: m.dias[encima.f]!, hora: m.horas[encima.k]!, valor: m.valores[encima.f]![encima.k]! }
    : m.max;
  const cada = m.horas.length > 8 ? 2 : 1;

  return (
    <figure className={`calor${fFoco >= 0 ? ' calor--explica' : ''}`} style={{ '--t0': `${retraso}s`, '--cols': m.horas.length } as CSSProperties}>
      <figcaption className="visually-hidden">{titulo}. Lo más fuerte: {DIAS_LARGOS[m.max.dia]} a las {horaCorta(m.max.hora)}.</figcaption>
      <p className="calor__lectura armado__pieza" style={{ '--t': `${(retraso + 0.9).toFixed(3)}s` } as CSSProperties} aria-live="polite">
        <span className="calor__cuando">{mayuscula(DIAS_LARGOS[lectura.dia]!)}, {horaCorta(lectura.hora)}</span>
        <span className="calor__cuanto">{formatear(lectura.valor, 'dinero', moneda)} <span className="calor__sub">en promedio</span></span>
      </p>
      <div className="calor__rejilla" role="table" aria-label={titulo} onMouseLeave={() => setEncima(null)}>
        <div className="calor__fila calor__fila--horas" role="row" aria-hidden="true">
          <span className="calor__dia" />
          {m.horas.map((h, k) => <span key={h} className="calor__hora">{k % cada === 0 ? `${h % 12 || 12}` : ''}</span>)}
        </div>
        {m.dias.map((dia, f) => (
          <div key={dia} role="row" className={`calor__fila${fFoco === f ? ' es-explica' : ''}`} style={{ '--f': f } as CSSProperties}>
            <span className="calor__dia" role="rowheader">{mayuscula(DIAS_CORTOS[dia]!)}</span>
            {m.horas.map((h, k) => {
              const v = m.valores[f]![k]!;
              const esMax = dia === m.max.dia && h === m.max.hora;
              return (
                <span
                  key={h} role="cell"
                  className={`calor__celda${esMax ? ' es-max' : ''}${encima?.f === f && encima.k === k ? ' es-encima' : ''}`}
                  data-paso={paso(v)}
                  style={{ '--k': k, '--d': f + k } as CSSProperties}
                  onMouseEnter={() => setEncima({ f, k })}
                  onTouchStart={() => setEncima({ f, k })}
                  aria-label={`${DIAS_LARGOS[dia]} ${horaCorta(h)}: ${formatear(v, 'dinero', moneda)}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <p className="calor__leyenda" aria-hidden="true">
        <span>Menos</span>
        {Array.from({ length: PASOS }, (_, i) => <span key={i} className="calor__celda calor__celda--muestra" data-paso={i + 1} />)}
        <span>Más</span>
      </p>
    </figure>
  );
}
