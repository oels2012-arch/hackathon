/** Agenda: el día por persona del equipo, de arriba (abre) a abajo (cierra). Lugares libres visibles. */
import { useMemo, useState, type CSSProperties } from 'react';
import type { Fuente } from '../datos/fuente';
import { useCarga } from '../app/useCarga';
import { Cargando, Encabezado } from './Encabezado';
import { cuando, hora, mayuscula, palabras } from '../palabras';
import { inicioDelDia, sumarDias } from '../datos/ejemplo';

export function Agenda({ fuente, version }: { fuente: Fuente; version: number }) {
  const hoy = useMemo(() => inicioDelDia(new Date()), []);
  const [i, setI] = useState(0);
  const dia = sumarDias(hoy, i);
  const { datos: x } = useCarga(() => fuente.agenda(dia), [fuente, i, version]);
  const v = palabras(fuente.negocio().vocabulario);
  const ahora = new Date();

  const resumen = useMemo(() => {
    if (!x) return undefined;
    const citas = x.personas.flatMap((p) => p.citas.filter((c) => c.estado !== 'cancelada'));
    const huecos = x.personas.flatMap((p) => p.huecos.filter((h) => i > 0 || new Date(h.fin) > ahora));
    if (!citas.length && !huecos.length) return 'Cerrado este día.';
    const sig = i === 0 ? citas.find((c) => new Date(c.inicio) > ahora) : citas[0];
    return `${citas.length} citas y ${huecos.length} lugares libres.${sig ? ` La siguiente: ${sig.cliente.split(' ')[0]} a las ${hora(sig.inicio)}.` : ''}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, i]);

  const p0 = x?.personas[0];
  const abre = p0 ? new Date(p0.abre).getTime() : 0;
  const cierra = p0 ? new Date(p0.cierra).getTime() : 1;
  const pos = (iso: string) => ((new Date(iso).getTime() - abre) / (cierra - abre)) * 100;
  const horas = p0 ? Array.from({ length: Math.round((cierra - abre) / 3600000) + 1 }, (_, k) => new Date(abre + k * 3600000)) : [];
  const lineaAhora = i === 0 && ahora.getTime() > abre && ahora.getTime() < cierra ? pos(ahora.toISOString()) : null;

  return (
    <section className="vista vista--agenda" data-tono="agenda">
      <Encabezado titulo={`Agenda de ${cuando(dia)}`} frase={resumen} />
      <div className="dias" role="radiogroup" aria-label="Día">
        {Array.from({ length: 7 }, (_, k) => {
          const d = sumarDias(hoy, k);
          return (
            <button key={k} type="button" role="radio" aria-checked={k === i} className="dias__dia" onClick={() => setI(k)}>
              <span className="dias__nombre">{k === 0 ? 'Hoy' : k === 1 ? 'Mañana' : mayuscula(d.toLocaleDateString('es-MX', { weekday: 'short' }))}</span>
              <span className="dias__num">{d.getDate()}</span>
            </button>
          );
        })}
      </div>
      {!x ? <Cargando /> : (
        <div className="agenda" style={{ '--n': x.personas.length } as CSSProperties} key={i}>
          <div className="agenda__horas" aria-hidden="true">
            {horas.map((h) => <span key={h.getTime()} style={{ '--y': pos(h.toISOString()) } as CSSProperties}>{h.getHours()}</span>)}
          </div>
          {x.personas.map((p) => (
            <div key={p.id} className="agenda__persona">
              <h2 className="agenda__nombre">{p.nombre}</h2>
              <ol className="agenda__pista" aria-label={`Citas con ${p.nombre}`}>
                {p.huecos.map((h) => (
                  <li key={`h${h.inicio}`} className="agenda__hueco" style={{ '--y': pos(h.inicio), '--h': pos(h.fin) - pos(h.inicio) } as CSSProperties}>
                    <span className="visually-hidden">Libre de {hora(h.inicio)} a {hora(h.fin)}</span>
                  </li>
                ))}
                {p.citas.map((c) => (
                  <li key={c.id} className={`agenda__cita agenda__cita--${c.estado}${new Date(c.fin) < ahora && i === 0 ? ' es-pasada' : ''}`} style={{ '--y': pos(c.inicio), '--h': pos(c.fin) - pos(c.inicio) } as CSSProperties}>
                    <span className="agenda__cliente">{c.cliente.split(' ').slice(0, 2).join(' ')}</span>
                    <span className="agenda__servicio">{hora(c.inicio)} · {c.estado === 'cancelada' ? 'canceló' : c.servicio}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {lineaAhora !== null && <span className="agenda__ahora" style={{ '--y': lineaAhora } as CSSProperties} aria-hidden="true" />}
        </div>
      )}
      <p className="visually-hidden">{`Cada columna es un ${v.persona}.`}</p>
    </section>
  );
}
