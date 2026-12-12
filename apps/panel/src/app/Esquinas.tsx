/** Los 4 atajos fijos (adr/0005). Escritorio: esquinas con un dato vivo. Celular: barra inferior (R6, R7). */
import type { MouseEvent } from 'react';
import type { Ruta } from './ruta';

export interface Atajo { ruta: Ruta; texto: string; dato?: string }

const TONOS: Record<string, string> = { '/agenda': 'agenda', '/clientes': 'clientes', '/lista-espera': 'espera', '/ventas': 'ventas' };

const ICONOS: Record<string, string> = {
  '/agenda': 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5',
  '/clientes': 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 3 3 6',
  '/lista-espera': 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4',
  '/ventas': 'M4 20V10M10 20V4M16 20v-7M22 20H2',
};

interface Props { atajos: Atajo[]; actual: Ruta; ir: (r: Ruta) => void; aviso?: Ruta }

export function Esquinas({ atajos, actual, ir, aviso }: Props) {
  const click = (e: MouseEvent, r: Ruta) => { e.preventDefault(); ir(r); };
  return (
    <nav className={`esquinas${actual === '/' ? ' esquinas--inicio' : ''}`} aria-label="Atajos">
      <ul className="esquinas__lista">
        {atajos.map((a, i) => (
          <li key={a.ruta} className={`esquinas__item esquinas__item--${i}`} data-tono={TONOS[a.ruta]}>
            <a href={a.ruta} className="esquinas__liga" aria-current={a.ruta === actual ? 'page' : undefined} onClick={(e) => click(e, a.ruta)}>
              <svg className="esquinas__icono" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONOS[a.ruta]} /></svg>
              <span className="esquinas__texto">{a.texto}{aviso === a.ruta && <span className="esquinas__punto" aria-label=" (hay un aviso)" />}</span>
              {a.dato && <span className="esquinas__dato">{a.dato}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
