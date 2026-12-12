/**
 * T-055 · CAPA 3D: el hueco donde el motor (Three.js, carga diferida) arma cada respuesta o cambio de sección.
 *
 * - Va DETRÁS del contenido (el texto real siempre queda encima, nítido). Lo 3D acompaña o arma el gráfico.
 * - Al montarse con una llave nueva: mide el DOM (medir.ts), esconde lo que el 3D va a armar (la cifra, las
 *   columnas…) y se lo ENTREGA al DOM cuando aterriza. Si algo falla, a los 4 s se destapa solo.
 * - fase="sale" (o llave nueva): lo 3D se desarma antes de que entre lo siguiente.
 * - Sin 3D posible (movimiento reducido, sin WebGL, equipo lento, ?tres=no): no hace nada y queda el CSS.
 */
import { useEffect, useRef } from 'react';
import { cargarMotor, marcarLento, motorListo, precargar, tresPosible } from './estado';
import { coreoEfectivo, planPara, type Pista, type Plan } from './elegir';
import { medir } from './medir';
import type { Toma } from './tipos';
import './tres.css';

interface Props {
  /** Identidad de lo que se está mostrando (cambia → nueva coreografía). */
  llave: string;
  fase?: 'entra' | 'sale';
  /** Plan ya elegido (la respuesta lo elige al pintar para saber si deja el hueco del emblema). */
  plan?: Plan | null;
  /** Sin plan: con esta pista se elige al medir (la forma sale del DOM). */
  pista?: Omit<Pista, 'forma'>;
  /** Dónde medir (por omisión, el contenedor del lienzo). */
  buscar?: (base: HTMLElement) => HTMLElement | null;
  /** Ms que dura la salida. */
  salida?: number;
}

const OCULTA = 'data-tres-oculta';

export function Capa3D({ llave, fase = 'entra', plan, pista, buscar, salida = 280 }: Props) {
  const hueco = useRef<HTMLDivElement>(null);
  const toma = useRef<Toma | null>(null);
  const destapar = useRef<() => void>(() => {});

  useEffect(() => { precargar(); }, []);

  useEffect(() => {
    const lienzo = hueco.current;
    const base = lienzo?.parentElement;
    if (!lienzo || !base || !tresPosible() || plan === null) return;
    base.setAttribute('data-tres-raiz', '');
    let vivo = true;
    let ocultos: Element[] = [];
    let dato: Element | null = null;
    let seguro = 0;
    const soltar = () => { for (const e of ocultos) e.removeAttribute(OCULTA); ocultos = []; };
    destapar.current = soltar;

    const arrancar = (m: NonNullable<ReturnType<typeof motorListo>>) => {
      if (!vivo || !tresPosible()) return;
      const donde = buscar?.(base) ?? base;
      if (!donde) return;
      const medida = medir(donde, base, lienzo, donde);
      const a = medida.anclas;
      const elegido = plan ?? planPara(llave, { ...pista, forma: medida.forma, protagonista: Boolean(a.foco) });
      const coreo = coreoEfectivo(elegido.coreo, { dato: Boolean(a.dato), verticales: Boolean(a.verticales), horizontales: Boolean(a.horizontales) });
      // Lo que el 3D arma y luego entrega.
      const o = medida.ocultables;
      ocultos = coreo === 'digitos' || coreo === 'flip' || (coreo === 'particulas' && a.dato) ? o.dato ?? []
        : coreo === 'columnas' ? o.verticales ?? []
        : coreo === 'barras' ? o.horizontales ?? []
        : coreo === 'cinta' && a.linea ? o.linea ?? [] : [];
      dato = ocultos.length && ocultos === o.dato ? ocultos[0]! : null;
      for (const e of ocultos) e.setAttribute(OCULTA, '');
      seguro = window.setTimeout(soltar, 4000);
      toma.current = m.reproducir(lienzo, { ...elegido, coreo, anclas: a, colores: medida.colores }, {
        entregar: () => {
          // La cifra del DOM cuenta: se entrega cuando ya llegó a su número final.
          if (dato && (dato.textContent ?? '').trim() !== (dato.getAttribute('aria-label') ?? '').trim()) return false;
          soltar();
          return true;
        },
        lento: () => { marcarLento(); soltar(); },
        soltar,
      });
    };

    const t0 = performance.now();
    // Dos cuadros: que el DOM nuevo ya tenga su lugar.
    let r = requestAnimationFrame(() => {
      r = requestAnimationFrame(() => {
        const m = motorListo();
        if (m) arrancar(m);
        else void cargarMotor().then((mm) => { if (performance.now() - t0 < 350) arrancar(mm); }).catch(() => {});
      });
    });

    return () => {
      vivo = false;
      cancelAnimationFrame(r);
      clearTimeout(seguro);
      soltar();
      toma.current?.salir(salida);
      toma.current = null;
    };
  }, [llave]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (fase !== 'sale') return;
    destapar.current();
    toma.current?.salir(salida);
  }, [fase, salida]);

  return <div ref={hueco} className="tres-lienzo" aria-hidden="true" />;
}
