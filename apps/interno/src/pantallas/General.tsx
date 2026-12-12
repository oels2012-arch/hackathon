/** Vista general, de lo general a lo particular: cifras clave → gráfica protagonista → lo más reciente. */
import { useEffect, useRef } from 'react';
import type { VistaNegocio, VistaPorDia, VistaResumen } from '@deskathon/shared';
import { actividadReciente, cifrasClave, diaCorto, dinero, numero, type Reciente } from '../datos/cifras';
import { Grafica } from './Grafica';

export type DatosGeneral = { resumen: VistaResumen; porDia: VistaPorDia[]; negocios: VistaNegocio[] };

function cambio(actual: number, antes: number): string {
  if (antes === 0) return actual > 0 ? 'primera semana con movimiento' : 'sin movimiento';
  const p = Math.round(((actual - antes) / antes) * 100);
  return p === 0 ? 'igual que la semana pasada' : `${p > 0 ? '+' : ''}${p}% contra la semana pasada`;
}

const plural = (n: number, uno: string, varios: string) => `${numero(n)} ${n === 1 ? uno : varios}`;

function Fila({ r }: { r: Reciente }) {
  if (r.tipo === 'negocio') {
    return (
      <li className="reciente reciente--negocio">
        <span className="reciente__dia">{diaCorto(r.fecha)}</span>
        <span className="reciente__que"><b>{r.nombre}</b> se registró · {r.giro}{r.pendiente && <em className="reciente__marca"> faltan datos</em>}</span>
      </li>
    );
  }
  const partes = [
    r.citas && plural(r.citas, 'cita', 'citas'),
    r.canceladas && plural(r.canceladas, 'cancelada', 'canceladas'),
    r.huecos && plural(r.huecos, 'hueco llenado', 'huecos llenados'),
    r.nuevos && plural(r.nuevos, 'alta', 'altas'),
  ].filter(Boolean);
  return (
    <li className="reciente">
      <span className="reciente__dia">{diaCorto(r.fecha)}</span>
      <span className="reciente__que">{partes.join(' · ')}</span>
    </li>
  );
}

export function General({ datos }: { datos: DatosGeneral }) {
  const c = cifrasClave(datos.resumen, datos.porDia);
  const recientes = actividadReciente(datos.porDia, datos.negocios);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);

  return (
    <div className="general">
      <h1 ref={titulo} tabIndex={-1} className="titulo">Vista general</h1>

      <section aria-labelledby="cifras-titulo" className="entra">
        <h2 id="cifras-titulo" className="visually-hidden">Cifras clave</h2>
        <dl className="cifras">
          <div className="cifra cifra--principal">
            <dt>Negocios registrados</dt>
            <dd className="cifra__valor">{numero(c.negocios)}</dd>
            <dd className="cifra__nota">{plural(c.negociosNuevos, 'nuevo', 'nuevos')} en 30 días</dd>
          </div>
          <div className="cifra">
            <dt>Eventos hoy</dt>
            <dd className="cifra__valor">{numero(c.hoy)}</dd>
          </div>
          <div className="cifra">
            <dt>Eventos de la semana</dt>
            <dd className="cifra__valor">{numero(c.semana)}</dd>
            <dd className="cifra__nota">{cambio(c.semana, c.semanaAnterior)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="grafica-titulo" className="bloque entra">
        <h2 id="grafica-titulo" className="subtitulo">{numero(datos.resumen.citas_creadas)} citas y {dinero(c.dineroRecuperado)} recuperados en 30 días</h2>
        <Grafica serie={datos.porDia} />
        <p className="desglose">
          <span><b>{numero(datos.resumen.huecos_llenados)}</b> huecos llenados</span>
          <span><b>{numero(datos.resumen.citas_canceladas)}</b> cancelaciones</span>
        </p>
      </section>

      <section aria-labelledby="recientes-titulo" className="bloque entra">
        <h2 id="recientes-titulo" className="subtitulo">Lo más reciente</h2>
        {recientes.length ? <ul className="recientes">{recientes.map((r) => <Fila key={r.clave} r={r} />)}</ul>
          : <p className="bajada">Todavía no llega ningún aviso.</p>}
      </section>
    </div>
  );
}
