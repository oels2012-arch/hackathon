/**
 * Lo que leyó el Lector, armado como motion graphics (R13): una cifra que cuenta, y los nombres entrando uno a uno
 * (nombre · precio · duración; lo que falta en tono alerta). Nada de párrafos ni tarjetas.
 * "Todo bien" confirma todo en bloque; cada fila se puede corregir o quitar (R14). Sale antes de la siguiente pregunta.
 */
import { useState, type FormEvent } from 'react';
import type { DatoAlta, Vocabulario } from '@deskathon/shared';
import { useConteo } from '../graficas/movimiento';
import { dinero, mayuscula } from '../palabras';

interface Props {
  datos: DatoAlta[];
  vocabulario: Vocabulario;
  ocupado: boolean;
  onDecidir: (d: { confirmar?: string[]; corregir?: { id: string; datos: Record<string, unknown> }[]; descartar?: string[] }) => Promise<boolean>;
  onCerrar: () => void;
}

type D = Record<string, unknown>;
const SALIDA_MS = 320;

function etiqueta(tipo: DatoAlta['tipo'], n: number, v: Vocabulario): string {
  const uno = n === 1;
  switch (tipo) {
    case 'servicio': return uno ? v.servicio : v.servicios;
    case 'persona': return uno ? v.persona : v.personas;
    case 'lugar': return uno ? v.lugar : v.lugares;
    case 'cliente': return uno ? v.cliente : v.clientes;
    case 'horario': return uno ? 'horario' : 'horarios';
    default: return uno ? 'dato' : 'datos';
  }
}

function Cuenta({ n }: { n: number }) {
  const x = useConteo(n, 700);
  return <span aria-hidden="true">{Math.round(x)}</span>;
}

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

function Fila({ d, i, ocupado, onDecidir }: { d: DatoAlta; i: number; ocupado: boolean; onDecidir: Props['onDecidir'] }) {
  const x = d.datos as D;
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [nombre, setNombre] = useState(String(x.nombre ?? ''));
  const [precio, setPrecio] = useState(typeof x.precio_centavos === 'number' ? String(x.precio_centavos / 100) : '');
  const [duracion, setDuracion] = useState(typeof x.duracion_min === 'number' ? String(x.duracion_min) : '');
  const esServicio = d.tipo === 'servicio';
  const titulo = d.tipo === 'horario'
    ? `${x.persona ?? 'Todos'} · ${(x.dias as number[] | undefined)?.map((k) => DIAS[k]).join(' ') ?? ''}`
    : String(x.nombre ?? '');

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const datos: D = { nombre: nombre.trim() };
    if (esServicio) {
      const p = Number(precio.replace(',', '.'));
      const m = Number(duracion);
      if (precio && Number.isFinite(p)) datos.precio_centavos = Math.round(p * 100);
      if (duracion && Number.isFinite(m)) datos.duracion_min = m;
    }
    if (await onDecidir({ corregir: [{ id: d.id, datos }] })) setCorrigiendo(false);
  };

  return (
    <li className="leido__fila" style={{ ['--i' as string]: i }}>
      {corrigiendo ? (
        <form className="leido__corrige" onSubmit={guardar}>
          <label><span>Nombre</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={200} /></label>
          {esServicio && <label><span>Precio</span><input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} /></label>}
          {esServicio && <label><span>Minutos</span><input inputMode="numeric" value={duracion} onChange={(e) => setDuracion(e.target.value)} /></label>}
          <button type="submit" className="boton boton--principal" disabled={ocupado}>Guardar</button>
          <button type="button" className="boton boton--claro" onClick={() => setCorrigiendo(false)}>Cancelar</button>
        </form>
      ) : (
        <>
          <span className="leido__nombre">{titulo}</span>
          {esServicio && (
            <span className="leido__datos">
              {typeof x.precio_centavos === 'number' ? <span className="leido__precio">{dinero(x.precio_centavos)}</span> : <span className="leido__falta">sin precio</span>}
              {typeof x.duracion_min === 'number' ? <span>{x.duracion_min} min</span> : <span className="leido__falta">falta cuánto dura</span>}
            </span>
          )}
          {d.tipo === 'horario' && <span className="leido__datos"><span>{String(x.abre)}–{String(x.cierra)}</span></span>}
          <span className="leido__acciones">
            <button type="button" className="leido__accion" disabled={ocupado} onClick={() => setCorrigiendo(true)} aria-label={`Corregir ${titulo}`}>Corregir</button>
            <button type="button" className="leido__accion leido__accion--quitar" disabled={ocupado} onClick={() => onDecidir({ descartar: [d.id] })} aria-label={`Quitar ${titulo}`}>Quitar</button>
          </span>
        </>
      )}
    </li>
  );
}

export function LoQueLei({ datos, vocabulario, ocupado, onDecidir, onCerrar }: Props) {
  const [saliendo, setSaliendo] = useState(false);
  const salir = (antes?: () => Promise<boolean>) => async () => {
    if (antes && !(await antes())) return;
    setSaliendo(true);
    setTimeout(onCerrar, SALIDA_MS);
  };
  const porTipo = new Map<DatoAlta['tipo'], number>();
  for (const d of datos) porTipo.set(d.tipo, (porTipo.get(d.tipo) ?? 0) + 1);
  const resumen = [...porTipo].map(([t, n]) => `${n} ${etiqueta(t, n, vocabulario)}`).join(' · ');

  return (
    <section className={`leido${saliendo ? ' leido--sale' : ''}`} aria-labelledby="leido-titulo">
      <h2 id="leido-titulo" className="visually-hidden">Esto leí de tu archivo: {resumen}</h2>
      <div className="leido__cifras" aria-hidden="true">
        {[...porTipo].map(([t, n]) => (
          <p key={t} className="leido__cifra"><Cuenta n={n} /><span>{mayuscula(etiqueta(t, n, vocabulario))}</span></p>
        ))}
      </div>
      <p className="leido__insight">Esto leí. ¿Está bien?</p>
      <ol className="leido__lista">
        {datos.map((d, i) => <Fila key={d.id} d={d} i={i} ocupado={ocupado} onDecidir={onDecidir} />)}
      </ol>
      <div className="leido__botones">
        <button type="button" className="boton boton--principal boton--grande" disabled={ocupado} onClick={salir(() => onDecidir({ confirmar: datos.map((d) => d.id) }))}>Todo bien</button>
        <button type="button" className="boton boton--claro" disabled={ocupado} onClick={salir()}>Lo veo después</button>
      </div>
    </section>
  );
}
