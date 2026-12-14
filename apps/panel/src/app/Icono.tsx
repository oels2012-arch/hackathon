/**
 * Íconos del panel. Las secciones (y el histórico) usan los íconos de vidrio del manual de marca (IconoVidrio);
 * los de acción (cerrar, micro, palomita, deshacer) siguen de línea, del mismo trazo que el resto del panel.
 */
import type { IdSeccion } from './secciones';
import { IconoVidrio, esVidrio } from './IconoVidrio';

const TRAZOS = {
  hoy: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  citas: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5M8 14h3M8 17h6',
  clientes: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 3 3 6',
  ventas: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  equipo: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM19 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7 21c0-2.8 2.2-5 5-5s5 2.2 5 5M1.5 19c0-2 1.6-3.5 3.5-3.5M22.5 19c0-2-1.6-3.5-3.5-3.5',
  config: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  micro: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zM5 11a7 7 0 0 0 14 0M12 18v3',
  cerrar: 'M6 6l12 12M18 6 6 18',
  palomita: 'M5 12.5l4.5 4.5L19 7.5',
  deshacer: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
} as const;

export type NombreIcono = IdSeccion | keyof typeof TRAZOS;

export function Icono({ nombre, className, linea = false }: { nombre: NombreIcono; className?: string; linea?: boolean }) {
  if (!linea && esVidrio(nombre)) return <IconoVidrio nombre={nombre} className={className} />;
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
