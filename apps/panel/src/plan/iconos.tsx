/** Íconos de línea del paywall (24×24, trazo redondeado). Cada beneficio = un ícono, no un párrafo. */
import type { ReactNode } from 'react';

export type Icono =
  | 'voz' | 'agenda' | 'ia' | 'rayo' | 'campana' | 'alma' | 'whatsapp' | 'instagram' | 'cerrar' | 'volver' | 'candado'
  | 'pagina' | 'lista' | 'cobro' | 'extranamos' | 'resena' | 'sincroniza' | 'grafica' | 'chat' | 'pausa'
  | 'personas' | 'sucursal';

const TRAZOS: Record<Icono, ReactNode> = {
  voz: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  agenda: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /><circle cx="12" cy="15" r="1.6" /></>,
  ia: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></>,
  rayo: <><path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z" /></>,
  campana: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  alma: <><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /><path d="M12 10.5v4M10 12.5h4" /></>,
  whatsapp: <><path d="M4.5 19.5l1.2-3.8A8 8 0 1 1 8.4 18.4z" /><path d="M9.2 9.3c.3 2.4 2.6 4.8 5.3 5.4l1-1.3-1.7-.9-.8.8c-1-.4-2-1.4-2.4-2.4l.8-.8-.9-1.7z" /></>,
  instagram: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.9" /></>,
  pagina: <><rect x="4" y="3.5" width="16" height="17" rx="3" /><path d="M4 8.5h16M8 13h8M8 16.5h5" /></>,
  lista: <><path d="M9 6.5h11M9 12h11M9 17.5h11" /><circle cx="4.8" cy="6.5" r="1.3" /><circle cx="4.8" cy="12" r="1.3" /><circle cx="4.8" cy="17.5" r="1.3" /></>,
  cobro: <><rect x="2.5" y="5.5" width="19" height="13" rx="3" /><path d="M2.5 10h19M6.5 14.5h4" /></>,
  extranamos: <><path d="M3.5 8.5l8.5 6 8.5-6" /><rect x="3.5" y="5.5" width="17" height="13" rx="3" /><path d="M17.5 2.5c-1-.9-2.6-.2-2.6 1.1 0 1.4 2.6 2.9 2.6 2.9s2.6-1.5 2.6-2.9c0-1.3-1.6-2-2.6-1.1z" /></>,
  resena: <><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></>,
  sincroniza: <><path d="M19.5 9A7.5 7.5 0 0 0 5.6 7.2M4.5 15a7.5 7.5 0 0 0 13.9 1.8" /><path d="M19.8 4.5V9h-4.5M4.2 19.5V15h4.5" /></>,
  grafica: <><path d="M4 20V4M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
  chat: <><path d="M4 5.5h16v10H10l-4.5 3.5V15.5H4z" /><path d="M8 10.5h8" /></>,
  personas: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19.5a6 6 0 0 1 12 0" /><circle cx="17" cy="9.5" r="2.5" /><path d="M16.5 14.6a5 5 0 0 1 4.5 4.9" /></>,
  sucursal: <><path d="M3.5 10l2-5.5h13l2 5.5" /><path d="M3.5 10a2.8 2.8 0 0 0 5.7 0 2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.7 0" /><path d="M5 12.5V20h14v-7.5M10 20v-4.5h4V20" /></>,
  pausa: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9v6M14 9v6" /></>,
  cerrar: <><path d="M6 6l12 12M18 6L6 18" /></>,
  volver: <><path d="M14.5 5.5L8 12l6.5 6.5" /></>,
  candado: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
};

export function Icono({ nombre, className = '' }: { nombre: Icono; className?: string }) {
  return (
    <svg className={`pw-icono ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {TRAZOS[nombre]}
    </svg>
  );
}
