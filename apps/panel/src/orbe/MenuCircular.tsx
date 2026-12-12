/**
 * T-031 · Menú circular: al tocar el botón de cuadritos, las 6 secciones salen y se acomodan alrededor
 * (cada una con su color). Al centro queda "Hablar". Escape o tocar fuera lo cierra.
 * T-053 · Se pinta en la raíz del panel (portal): antes vivía dentro del dock fijo y quedaba anclado a él,
 * así que en 1440 la rueda se cortaba abajo. Ahora siempre queda centrada en la pantalla y completa (390 y 1440).
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Icono } from '../app/Icono';
import type { IdSeccion, Seccion } from '../app/secciones';

interface Props {
  secciones: Seccion[];
  actual: IdSeccion;
  onElegir: (s: Seccion) => void;
  onHablar: () => void;
  onCerrar: (devolverFoco: boolean) => void;
}

export function MenuCircular({ secciones, actual, onElegir, onHablar, onCerrar }: Props) {
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    raiz.current?.querySelector<HTMLElement>('[aria-current="page"], .menu-circular__op')?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onCerrar(true); } };
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (raiz.current && !raiz.current.contains(t) && !(t as Element).closest?.('.orbe__bola, .orbe__secciones')) onCerrar(false);
    };
    addEventListener('keydown', tecla, true);
    addEventListener('pointerdown', fuera);
    return () => { removeEventListener('keydown', tecla, true); removeEventListener('pointerdown', fuera); };
  }, [onCerrar]);

  const n = secciones.length;
  const menu = (
    <div ref={raiz} className="menu-circular" role="group" aria-label="Secciones" onPointerDown={(e) => { if (e.target === e.currentTarget) onCerrar(false); }}>
      <ul className="menu-circular__lista">
        {secciones.map((s, i) => {
          const ang = (-90 + (360 / n) * i) * (Math.PI / 180);
          const estilo = { '--x': Math.cos(ang).toFixed(3), '--y': Math.sin(ang).toFixed(3), '--i': i } as CSSProperties;
          return (
            <li key={s.id} className="menu-circular__item" style={estilo}>
              <button
                type="button"
                className="menu-circular__op"
                data-seccion={s.id}
                aria-current={s.id === actual ? 'page' : undefined}
                onClick={() => onElegir(s)}
              >
                <span className="menu-circular__icono"><Icono nombre={s.id} /></span>
                <span className="menu-circular__texto">{s.nombre}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="menu-circular__hablar" onClick={onHablar}>
        <Icono nombre="micro" />
        <span className="menu-circular__texto">Hablar</span>
      </button>
    </div>
  );
  // En la raíz del panel (hereda el color de la sección y los :has del marco); sin panel (pruebas), en su lugar.
  const destino = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('.panel') : null;
  return destino ? createPortal(menu, destino) : menu;
}
