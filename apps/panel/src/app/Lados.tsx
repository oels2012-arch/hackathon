/**
 * T-031 · Los dos únicos botones fijos: Citas (izquierda, azul) y Configuración (derecha, gris morado).
 * Todo lo demás se pide con la voz o con el menú del orbe. En el celular bajan a la barra de abajo.
 */
import { Icono } from './Icono';
import { rutaDe } from './ruta';
import type { IdSeccion, Seccion } from './secciones';

interface Props { secciones: Seccion[]; actual: IdSeccion | null; ir: (s: Seccion) => void }

export function Lados({ secciones, actual, ir }: Props) {
  const lado = (id: IdSeccion, donde: 'izq' | 'der') => {
    const s = secciones.find((x) => x.id === id)!;
    return (
      <a
        href={rutaDe(s.inicio)}
        className={`lado lado--${donde}`}
        data-seccion={s.id}
        aria-current={actual === s.id ? 'page' : undefined}
        onClick={(e) => { e.preventDefault(); ir(s); }}
      >
        <span className="lado__icono"><Icono nombre={s.id} /></span>
        <span className="lado__texto">{s.nombre}</span>
      </a>
    );
  };
  return (
    <nav className="lados" aria-label="Atajos">
      {lado('citas', 'izq')}
      {lado('config', 'der')}
    </nav>
  );
}
