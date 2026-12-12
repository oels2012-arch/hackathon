/**
 * T-031 · El escenario: donde se monta la escena activa.
 * CONTRATO con el agente de escenas: apps/panel/src/escenas/index.ts exporta
 *   ESCENAS: Record<IdEscena, React.ComponentType<{ datos?: unknown }>>
 * Se carga con import.meta.glob: si ese archivo todavía no existe, el build no se rompe y se usa el respaldo
 * (las vistas que ya había, o el título de la escena).
 */
import type { ComponentType, ReactNode } from 'react';
import type { Fuente } from '../datos/fuente';
import type { Oferta, RespuestaCompleta } from '../datos/esquemas';
import { Agenda } from '../vistas/Agenda';
import { Clientes } from '../vistas/Clientes';
import { ListaEspera } from '../vistas/ListaEspera';
import { Ventas } from '../vistas/Ventas';
import { Respuesta } from '../vistas/Respuesta';
import { Encabezado } from '../vistas/Encabezado';
import type { IdEscena, Seccion } from './secciones';

type ComponenteEscena = ComponentType<{ datos?: unknown }>;
const modulos = import.meta.glob<{ ESCENAS?: Partial<Record<string, ComponenteEscena>> }>('../escenas/index.ts', { eager: true });
const ESCENAS: Partial<Record<string, ComponenteEscena>> = Object.values(modulos)[0]?.ESCENAS ?? {};

interface Props {
  escena: IdEscena;
  seccion: Seccion;
  fuente: Fuente;
  version: number;
  onContestar: (o: Oferta, si: boolean) => void;
  respuesta: { r: RespuestaCompleta; pregunta: string } | null;
  onPreguntar: (t: string) => void;
}

export function Escenario({ escena, seccion, fuente, version, onContestar, respuesta, onPreguntar }: Props) {
  let contenido: ReactNode;
  const Escena = ESCENAS[escena];
  if (respuesta) contenido = <Respuesta respuesta={respuesta.r} pregunta={respuesta.pregunta} onPreguntar={onPreguntar} />;
  else if (Escena) contenido = <Escena />;
  else if (escena === 'citas.dia') contenido = <Agenda fuente={fuente} version={version} />;
  else if (escena === 'clientes.todos') contenido = <Clientes fuente={fuente} />;
  else if (escena === 'citas.espera') contenido = <ListaEspera fuente={fuente} version={version} onContestar={onContestar} />;
  else if (escena === 'ventas.dia') contenido = <Ventas fuente={fuente} />;
  else {
    const sub = seccion.subsecciones.find((s) => s.escena === escena);
    contenido = <Encabezado titulo={sub?.nombre ?? seccion.nombre} frase={`${seccion.nombre} · esta escena se está armando`} />;
  }
  return (
    <section className="escenario" data-seccion={seccion.id} aria-label={seccion.nombre}>
      <div key={respuesta ? 'respuesta' + respuesta.pregunta : escena} className="escenario__escena">{contenido}</div>
    </section>
  );
}
