import { useState } from 'react';
import type { Fuente } from '../datos/fuente';
import type { Periodo } from '../datos/esquemas';
import { useCarga } from '../app/useCarga';
import { Cifra } from '../graficas/Cifra';
import { Columnas } from '../graficas/Columnas';
import { Barras } from '../graficas/Barras';
import { Cargando, Encabezado, Vacio } from './Encabezado';
import { mayuscula, palabras } from '../palabras';

const PERIODOS: { id: Periodo; texto: string; contra: string }[] = [
  { id: 'hoy', texto: 'Hoy', contra: 'vs. mismo día semana pasada' },
  { id: 'ayer', texto: 'Ayer', contra: 'vs. el mismo día la semana anterior' },
  { id: 'semana', texto: 'Semana', contra: 'vs. semana pasada' },
  { id: 'mes', texto: 'Mes', contra: 'vs. mes pasado' },
];

export function Ventas({ fuente }: { fuente: Fuente }) {
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const { datos: x } = useCarga(() => fuente.ventas(periodo), [fuente, periodo]);
  const v = palabras(fuente.negocio().vocabulario);
  const p = PERIODOS.find((q) => q.id === periodo)!;
  const top = x?.por_persona[0];

  return (
    <section className="vista vista--ventas" data-tono="ventas">
      <Encabezado
        titulo="Ventas"
        frase={x ? (x.total ? `${top?.etiqueta} va arriba. ${x.citas} ${v.servicios} cobrados.` : 'Aún no hay ventas en este periodo.') : undefined}
      />
      <div className="segmentos" role="radiogroup" aria-label="Periodo">
        {PERIODOS.map((q) => (
          <button key={q.id} type="button" role="radio" aria-checked={q.id === periodo} className="segmentos__op" onClick={() => setPeriodo(q.id)}>
            {q.texto}
          </button>
        ))}
      </div>
      {!x ? <Cargando /> : (
        <div className="vista__cuerpo" key={periodo}>
          <Cifra valor={x.total} unidad="dinero" moneda={x.moneda} comparacion={{ valor: x.total_anterior, etiqueta: p.contra }} />
          {x.total ? (
            <>
              {/* "Ayer": la semana tenue y ayer encendido (T-044). */}
              <Columnas puntos={x.por_dia} unidad="dinero" moneda={x.moneda} titulo={periodo === 'hoy' ? 'Por hora' : periodo === 'ayer' ? 'Ayer entre los últimos días' : 'Por día'} />
              <div className="dos-columnas">
                <div>
                  <h2 className="subtitulo">Por {v.persona}</h2>
                  <Barras puntos={x.por_persona} unidad="dinero" moneda={x.moneda} titulo={`Ventas por ${v.persona}`} />
                </div>
                <div>
                  <h2 className="subtitulo">Por {v.servicio}</h2>
                  <Barras puntos={x.por_servicio} unidad="dinero" moneda={x.moneda} titulo={`Ventas por ${v.servicio}`} />
                </div>
              </div>
            </>
          ) : <Vacio frase={`${mayuscula(v.servicios)} cobrados aparecerán aquí.`} />}
        </div>
      )}
    </section>
  );
}
