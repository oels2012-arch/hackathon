/**
 * Lo que MUESTRA el paywall. Solo para pintar: el cobro real lo decide api-clientes (src/plan/precios.ts).
 * Precios con IVA incluido. Beneficios = ícono + 2-4 palabras.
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
  /** Lo que trae cada mes (créditos o mensajes). */
  incluye?: { icono: Icono; texto: string };
  /** Qué se compra al apretar el botón (gratis no compra nada). */
  compra: Compra | null;
  boton: string;
}

export const TARJETAS: TarjetaPlan[] = [
  {
    id: 'gratis', nombre: 'Gratis', precio: '$0', periodo: 'siempre', tono: 'agenda', compra: null, boton: 'Sigo en Gratis',
    beneficios: [
      { icono: 'agenda', texto: 'Agenda y citas' },
      { icono: 'pagina', texto: 'Página de reservas' },
      { icono: 'voz', texto: 'Panel por voz' },
      { icono: 'lista', texto: 'Lista de espera (tú confirmas)' },
    ],
  },
  {
    id: 'pro', nombre: 'Pro', precio: '$299', periodo: 'al mes', tono: 'ventas', compra: 'pro', boton: 'Quiero Pro',
    incluye: { icono: 'ia', texto: '180 créditos de IA al mes' },
    beneficios: [
      { icono: 'cobro', texto: 'Cobra en línea: anticipos y ligas' },
      { icono: 'whatsapp', texto: 'Recordatorios por WhatsApp' },
      { icono: 'lista', texto: 'Lista de espera automática' },
      { icono: 'extranamos', texto: '“Te extrañamos” a quien no vuelve' },
      { icono: 'resena', texto: 'Reseñas en Google' },
      { icono: 'sincroniza', texto: 'Google Calendar' },
      { icono: 'grafica', texto: 'Análisis con IA' },
      { icono: 'alma', texto: 'Alma y memoria del asistente' },
    ],
  },
  {
    id: 'pro_recepcionista', nombre: 'Recepcionista', precio: '+$399', periodo: 'al mes', tono: 'espera', compra: 'pro_recepcionista', boton: 'Pro + Recepcionista',
    incluye: { icono: 'chat', texto: '1,000 mensajes al mes' },
    beneficios: [
      { icono: 'whatsapp', texto: 'Contesta WhatsApp 24/7' },
      { icono: 'instagram', texto: 'Contesta Instagram 24/7' },
      { icono: 'agenda', texto: 'Agenda, mueve y cancela' },
      { icono: 'cobro', texto: 'Manda liga de anticipo' },
    ],
  },
];

export const NOMBRE_COMPRA: Record<Compra, { nombre: string; total: string }> = {
  pro: { nombre: 'Pro', total: '$299 al mes' },
  pro_recepcionista: { nombre: 'Pro + Recepcionista', total: '$698 al mes' },
};

export const PAQUETE = { creditos: 100, precio: '$119' } as const;
