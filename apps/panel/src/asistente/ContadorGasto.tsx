/**
 * Pantallita discreta de la demo Pro: cuánto se ha gastado de IA y de voz contra el tope de toda la demo.
 * Cerrada es una cifra junto al distintivo; al tocarla se abre el desglose. Al llegar al tope se abre sola
 * con un aviso amable (la demo sigue con escenas, sin IA ni voz).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { dolares, type Gasto } from './gastoDemo';

export function ContadorGasto({ gasto, abrir }: { gasto: Gasto; /** cambia de valor para pedir que se abra (p. ej. al tocar el micrófono ya en tope) */ abrir?: number }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const k = gasto.tope > 0 ? Math.min(1, gasto.total / gasto.tope) : 1;

  useEffect(() => { if (gasto.agotado) setAbierto(true); }, [gasto.agotado]);
  useEffect(() => { if (abrir) setAbierto(true); }, [abrir]);

  // Fuera de la caja o con Escape se cierra.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setAbierto(false); } };
    addEventListener('pointerdown', fuera);
    addEventListener('keydown', tecla);
    return () => { removeEventListener('pointerdown', fuera); removeEventListener('keydown', tecla); };
  }, [abierto]);

  return (
    <div className="gasto" ref={caja} data-agotado={gasto.agotado || undefined}>
      <button
        type="button" className="gasto__cifra" aria-expanded={abierto} aria-controls={id}
        aria-label={`Gasto de la demo: ${dolares(gasto.total)} de ${dolares(gasto.tope)}. Ver desglose`}
        onClick={() => setAbierto((a) => !a)}
      >
        {dolares(gasto.total)}<span className="gasto__de">/{dolares(gasto.tope)}</span>
      </button>
      {abierto && (
        <div className="gasto__caja" id={id} role="status">
          <p className="gasto__titulo">Gasto de la demo</p>
          <div className="gasto__barra" role="meter" aria-valuemin={0} aria-valuemax={gasto.tope} aria-valuenow={gasto.total} aria-label="Gastado contra el tope">
            <span style={{ inlineSize: `${k * 100}%` }} />
          </div>
          <dl className="gasto__lista">
            <div><dt>IA</dt><dd>{dolares(gasto.ia)}</dd></div>
            <div><dt>Voz</dt><dd>{dolares(gasto.voz)}</dd></div>
            <div className="gasto__total"><dt>Total</dt><dd>{dolares(gasto.total)} de {dolares(gasto.tope)}</dd></div>
          </dl>
          {gasto.estimado && <p className="gasto__nota">Parte es estimado.</p>}
          {gasto.agotado && (
            <p className="gasto__aviso">La demo ya usó su presupuesto de IA y voz. Puedes seguir viendo todo; las respuestas salen del panel, sin voz.</p>
          )}
        </div>
      )}
    </div>
  );
}
