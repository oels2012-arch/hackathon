/**
 * Lo que MUESTRA el paywall. Solo para pintar: el cobro real lo decide api-clientes (src/plan/precios.ts).
 * Beneficios = ícono + 2-4 palabras.
 */
import type { Icono } from './iconos';
import type { Compra, Plan } from './api';

export interface Beneficio { icono: Icono; texto: string }
export interface TarjetaPlan {
  id: Plan;
  nombre: string;
  precio: string;
  periodo: string;
  tono: 'agenda' | 'ventas' | 'espera';
  beneficios: Beneficio[];
  /** Qué se compra al apretar el botón (gratis no compra nada). */
  compra: Compra | null;
  boton: string;
}

export const TARJETAS: TarjetaPlan[] = [
  {
    id: 'gratis', nombre: 'Gratis', precio: '$0', periodo: 'siempre', tono: 'agenda', compra: null, boton: 'Sigo en Gratis',
    beneficios: [{ icono: 'voz', texto: 'Citas por voz' }, { icono: 'agenda', texto: 'Tu agenda al día' }],
  },
  {
    id: 'pro', nombre: 'Pro', precio: '$299', periodo: 'al mes', tono: 'ventas', compra: 'pro', boton: 'Quiero Pro',
    beneficios: [
      { icono: 'ia', texto: 'Análisis con IA' },
      { icono: 'rayo', texto: 'Varias tareas, una frase' },
      { icono: 'campana', texto: 'Avisos que salen solos' },
      { icono: 'alma', texto: 'Memoria y alma' },
    ],
  },
  {
    id: 'pro_recepcionista', nombre: 'Recepcionista', precio: '+$399', periodo: 'al mes', tono: 'espera', compra: 'pro_recepcionista', boton: 'Pro + Recepcionista',
    beneficios: [{ icono: 'whatsapp', texto: 'Contesta WhatsApp' }, { icono: 'instagram', texto: 'Contesta Instagram' }],
  },
];

export const NOMBRE_COMPRA: Record<Compra, { nombre: string; total: string }> = {
  pro: { nombre: 'Pro', total: '$299 al mes' },
  pro_recepcionista: { nombre: 'Pro + Recepcionista', total: '$698 al mes' },
};
