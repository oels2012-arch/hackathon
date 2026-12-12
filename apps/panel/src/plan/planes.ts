/**
 * Lo que MUESTRA el paywall. Solo para pintar: el cobro real lo decide api-clientes (src/plan/precios.ts).
 * Planes finales (PRODUCT.md, "Cómo gana dinero"): Gratis $0 · Pro $349 con 14 días de prueba · Negocio $899.
 * Precios con IVA incluido. Beneficios = ícono + 2-4 palabras.
 */
import type { Icono } from './iconos';
import type { Compra, Plan, PlanPaga } from './api';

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
  /** Qué se compra al apretar el botón (gratis no compra nada). Pro con prueba disponible compra `prueba_pro`. */
  compra: PlanPaga | null;
  boton: string;
  /** Solo Pro: la prueba de 14 días (sello y botón cuando aún la puede usar). */
  prueba?: { sello: string; boton: string };
}

export const TARJETAS: TarjetaPlan[] = [
  {
    id: 'gratis', nombre: 'Gratis', precio: '$0', periodo: 'siempre', tono: 'agenda', compra: null, boton: 'Sigo en Gratis',
    beneficios: [
      { icono: 'agenda', texto: 'Agenda y citas' },
      { icono: 'pagina', texto: 'Página de reservas' },
      { icono: 'campana', texto: 'Recordatorios por correo' },
      { icono: 'voz', texto: 'Dictado 3 min al día' },
      { icono: 'personas', texto: '1 sucursal, 3 personas' },
    ],
  },
  {
    id: 'pro', nombre: 'Pro', precio: '$349', periodo: 'al mes', tono: 'ventas', compra: 'pro', boton: 'Quiero Pro',
    prueba: { sello: '14 días de prueba', boton: 'Prueba 14 días' },
    incluye: { icono: 'ia', texto: '180 créditos de IA al mes' },
    beneficios: [
      { icono: 'voz', texto: 'Voz IQUORA' },
      { icono: 'cobro', texto: 'Cobra en línea' },
      { icono: 'whatsapp', texto: 'Recordatorios por WhatsApp' },
      { icono: 'lista', texto: 'Lista de espera automática' },
      { icono: 'resena', texto: 'Reseñas en Google' },
      { icono: 'sincroniza', texto: 'Google Calendar' },
      { icono: 'alma', texto: 'Alma y memoria del asistente' },
      { icono: 'personas', texto: 'Hasta 3 personas' },
    ],
  },
  {
    id: 'negocio', nombre: 'Negocio', precio: '$899', periodo: 'al mes', tono: 'espera', compra: 'negocio', boton: 'Quiero Negocio',
    incluye: { icono: 'chat', texto: '1,500 mensajes al mes' },
    beneficios: [
      { icono: 'rayo', texto: 'Todo Pro' },
      { icono: 'whatsapp', texto: 'Contesta WhatsApp 24/7' },
      { icono: 'instagram', texto: 'Contesta Instagram 24/7' },
      { icono: 'ia', texto: '350 créditos de IA' },
      { icono: 'sucursal', texto: 'Hasta 3 sucursales' },
      { icono: 'personas', texto: 'Hasta 10 personas' },
    ],
  },
];

/** Resumen del paso de pago (Stripe y demostración). */
export const RESUMEN_COMPRA: Record<Compra, { plan: string; precio: string; prueba?: string }> = {
  prueba_pro: { plan: 'Pro', precio: '$349 al mes', prueba: '14 días de prueba' },
  pro: { plan: 'Pro', precio: '$349 al mes' },
  negocio: { plan: 'Negocio', precio: '$899 al mes' },
};

export const PAQUETE = { creditos: 100, precio: '$119' } as const;
