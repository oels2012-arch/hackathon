/**
 * T-051 · Lo que no es pantalla de "Tu página de citas": armar la liga, el fragmento HTML del botón para la web
 * del dueño y la matriz del QR. Sin React, para poder probarlo.
 */
import { encode } from 'uqr';
import { RESERVAS } from '../alta/Publicado';

/** La liga pública de la página de citas: `${RESERVAS}/negocios/<slug>`. El slug se codifica (nada se cuela a la URL). */
export function ligaDeCitas(slug: string, base: string = RESERVAS): string {
  const limpio = slug.trim();
  if (!limpio) throw new Error('Falta el nombre corto del negocio');
  return `${base.replace(/\/+$/, '')}/negocios/${encodeURIComponent(limpio)}`;
}

/** La liga sin "https://", para enseñarla grande. */
export const ligaVisible = (url: string) => url.replace(/^https?:\/\//, '');

/** Escapa texto para ponerlo dentro de un atributo o de una etiqueta HTML. */
export function escaparHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Colores del botón que se pega FUERA del panel (otra web): van en literal porque allá no existen nuestros tokens.
 * fondo = --seccion-hoy (menta de la marca) · texto = --color-texto (tinta del logo). Contraste ≈ 5:1.
 */
export const COLORES_BOTON = { fondo: '#00A76C', texto: '#062427' } as const;

/** Estilos del botón, en orden. La vista previa del panel usa exactamente los mismos. */
export const ESTILOS_BOTON: ReadonlyArray<readonly [string, string]> = [
  ['display', 'inline-block'],
  ['padding', '14px 28px'],
  ['border-radius', '999px'],
  ['background', COLORES_BOTON.fondo],
  ['color', COLORES_BOTON.texto],
  ['font', 'inherit'],
  ['font-size', '18px'],
  ['font-weight', '700'],
  ['text-decoration', 'none'],
];

export const TEXTO_BOTON = 'Reservar cita';

/** Solo ligas http(s): nada de `javascript:` ni rutas raras dentro del fragmento. */
function ligaSegura(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { throw new Error('La liga no es válida'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('La liga no es válida');
  return u.href;
}

/** El fragmento HTML listo para copiar a la web del dueño. Liga y texto van escapados. */
export function fragmentoBoton(url: string, texto: string = TEXTO_BOTON): string {
  const estilo = ESTILOS_BOTON.map(([k, v]) => `${k}:${v}`).join(';');
  return `<a href="${escaparHtml(ligaSegura(url))}" target="_blank" rel="noopener" style="${escaparHtml(estilo)}">${escaparHtml(texto)}</a>`;
}

/** Matriz del QR (true = cuadrito oscuro), con margen de 2 módulos. Corrección media: aguanta un poco de mugre en el mostrador. */
export function matrizQr(url: string): boolean[][] {
  return encode(url, { ecc: 'M', border: 2 }).data;
}

/** Un solo `path` con todos los cuadritos (viewBox = tamaño de la matriz). */
export function caminoQr(m: boolean[][]): string {
  let d = '';
  m.forEach((fila, y) => {
    let x = 0;
    while (x < fila.length) {
      if (!fila[x]) { x++; continue; }
      const desde = x;
      while (x < fila.length && fila[x]) x++;
      d += `M${desde} ${y}h${x - desde}v1h${desde - x}z`;
    }
  });
  return d;
}

/** Nombre del archivo del QR: qr-<slug>.png, sin caracteres raros. */
export const nombreArchivoQr = (slug: string) => `qr-${slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'negocio'}.png`;
