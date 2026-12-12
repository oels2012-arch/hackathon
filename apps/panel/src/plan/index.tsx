/**
 * Puerta del paywall (T-032). El panel lo abre así cuando se pide algo de paga:
 *   import { abrirPaywall } from '../plan';
 *   const plan = await abrirPaywall('Analizar tus ventas con IA');            // → 'pro' | 'negocio' | null
 *   await abrirPaywall('Contestar WhatsApp por ti', { recomendado: 'negocio' });
 * Se monta en su propio nodo (no toca App.tsx). Al cerrar, regresa el foco a donde estaba.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Paywall, type Escena } from './Paywall';
import type { Compra, EstadoPlan, Plan, PlanPaga } from './api';

export { miPlan, type Plan, type PlanPaga, type Compra, type EstadoPlan } from './api';

let abierto: Promise<Plan | null> | null = null;

export function abrirPaywall(motivo: string, opciones: { recomendado?: PlanPaga; escena?: Escena; /** solo vista previa */ estado?: EstadoPlan | null; /** solo vista previa */ compra?: Compra } = {}): Promise<Plan | null> {
  if (abierto) return abierto; // uno a la vez
  const antes = document.activeElement as HTMLElement | null;
  const nodo = document.createElement('div');
  nodo.dataset.paywall = '';
  document.body.appendChild(nodo);
  const raiz = createRoot(nodo);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  abierto = new Promise<Plan | null>((resolver) => {
    const alCerrar = (plan: Plan | null) => {
      raiz.unmount();
      nodo.remove();
      document.body.style.overflow = prevOverflow;
      antes?.focus?.();
      abierto = null;
      resolver(plan);
    };
    raiz.render(
      <StrictMode>
        <Paywall motivo={motivo} recomendado={opciones.recomendado} escenaInicial={opciones.escena} compraInicial={opciones.compra ?? opciones.recomendado} estadoInicial={opciones.estado} alCerrar={alCerrar} />
      </StrictMode>,
    );
  });
  return abierto;
}
