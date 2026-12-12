/**
 * T-055 · Lee del DOM dónde está cada cosa (anclas) y los colores del tema. Ligero: no importa three.
 * Las posiciones son las FINALES (sin las transformaciones de la entrada): se suman offsetLeft/offsetTop hasta el
 * contenedor del lienzo, así una columna que aún mide scaleY(0) ya dice dónde va a quedar.
 */
import type { Anclas, Caja, Colores, Rgb } from './tipos';
import type { FormaDato } from './elegir';

let pincel: CanvasRenderingContext2D | null = null;
const coloresCache = new Map<string, Rgb>();

/** Cualquier color CSS (oklch, color-mix, rgb…) a sRGB 0–1. */
export function aRgb(valor: string, respaldo: Rgb = [0.5, 0.5, 0.5]): Rgb {
  const v = valor.trim();
  if (!v || v === 'transparent' || /rgba?\([^)]*,\s*0\)$/.test(v)) return respaldo;
  const ya = coloresCache.get(v);
  if (ya) return ya;
  pincel ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!pincel) return respaldo;
  pincel.clearRect(0, 0, 1, 1);
  pincel.fillStyle = '#000';
  pincel.fillStyle = v;
  pincel.fillRect(0, 0, 1, 1);
  const d = pincel.getImageData(0, 0, 1, 1).data;
  const rgb: Rgb = [d[0]! / 255, d[1]! / 255, d[2]! / 255];
  if (coloresCache.size > 200) coloresCache.clear();
  coloresCache.set(v, rgb);
  return rgb;
}

export function leerColores(el: Element): Colores {
  const cs = getComputedStyle(el);
  const v = (n: string) => cs.getPropertyValue(n);
  const tono = aRgb(v('--tono') || v('--sec'), [0.93, 0.36, 0.05]);
  const suave = aRgb(v('--tono-suave') || v('--sec-suave'), [0.99, 0.85, 0.75]);
  const texto = aRgb(v('--color-texto'), [0.1, 0.15, 0.17]);
  const fondo = aRgb(v('--color-fondo'), [0.97, 0.97, 0.96]);
  const noche = document.documentElement.dataset.tema === 'noche' || (fondo[0] + fondo[1] + fondo[2]) / 3 < 0.4;
  return { tono, suave, texto, fondo, noche };
}

/** Caja final de un elemento HTML, relativa a `base` (que debe estar posicionado). */
function cajaDe(el: HTMLElement, base: HTMLElement): Caja | null {
  let x = 0, y = 0;
  let e: HTMLElement | null = el;
  while (e && e !== base) {
    x += e.offsetLeft;
    y += e.offsetTop;
    const p = e.offsetParent as HTMLElement | null;
    if (!p) return null;
    if (p !== base && !base.contains(p)) {
      // `base` no está en la cadena: se mide con el rectángulo (incluye transformaciones, sirve de respaldo)
      const r = el.getBoundingClientRect(), b = base.getBoundingClientRect();
      return { x: r.left - b.left, y: r.top - b.top, w: el.offsetWidth, h: el.offsetHeight };
    }
    e = p;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

const mezclaRgb = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const centro = (c: Caja) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });

export interface Medida {
  anclas: Anclas;
  colores: Colores;
  /** Lo que se esconde mientras lo 3D lo arma (se destapa en la entrega). */
  ocultables: { dato?: Element[]; verticales?: Element[]; horizontales?: Element[]; linea?: Element[] };
  /** La forma que se deduce del DOM (para las escenas). */
  forma: FormaDato;
}

const SEL = {
  dato: '.cifra__valor, .protagonista .contador, .cifra-icono .contador',
  verticales: '.columnas__barra, .cols__barra',
  horizontales: '.barras__barra, .barrasv__barra, .partes__segmento',
  linea: '.area__linea',
  titulo: '.respuesta__titulo, .insight',
  emblema: '.tres-emblema',
};

/** Mide dentro de `donde` (la respuesta o la escena que entra), relativo al contenedor del lienzo `base`. */
export function medir(donde: HTMLElement, base: HTMLElement, lienzo: HTMLElement, colorDe: Element): Medida {
  const W = lienzo.clientWidth, H = lienzo.clientHeight;
  const anclas: Anclas = { W, H };
  const ocultables: Medida['ocultables'] = {};
  const colores = leerColores(colorDe);
  const q = <T extends Element>(s: string) => [...donde.querySelectorAll<T>(s)];

  const emb = q<HTMLElement>(SEL.emblema)[0];
  if (emb) anclas.emblema = cajaDe(emb, base) ?? undefined;
  const tit = q<HTMLElement>(SEL.titulo)[0];
  if (tit) anclas.titulo = cajaDe(tit, base) ?? undefined;

  // La cifra: el texto final está en aria-label (mientras tanto el DOM va contando).
  const dato = q<HTMLElement>(SEL.dato)[0];
  if (dato) {
    const caja = cajaDe(dato, base);
    const texto = (dato.getAttribute('aria-label') ?? dato.textContent ?? '').trim();
    const interior = (dato.querySelector('.armado__palabra--cifra, .contador, span span') as HTMLElement | null) ?? dato;
    const cs = getComputedStyle(interior);
    if (caja && texto && texto.length <= 16) {
      const c = centro(caja);
      const tam = parseFloat(cs.fontSize) || 64;
      anclas.dato = {
        cx: c.x, cy: c.y, texto,
        fuente: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
        tam, espaciado: parseFloat(cs.letterSpacing) || 0, color: aRgb(cs.color, colores.tono),
      };
      ocultables.dato = [dato];
      anclas.foco = { x: c.x, y: caja.y };
    }
  }

  const grupo = (sel: string) => {
    const els = q<HTMLElement>(sel).filter((e) => e.offsetWidth > 0 || e.offsetHeight > 0);
    if (els.length < 2 || els.length > 40) return null;
    const cajas: Caja[] = [];
    for (const e of els) { const c = cajaDe(e, base); if (!c) return null; cajas.push(c); }
    let prota = els.findIndex((e) => e.closest('.es-foco, .es-max'));
    if (prota < 0) prota = 0;
    // Las barras tenues del ranking son el tono con opacidad (a mitad de su entrada la opacidad aún no es la final).
    const colores2 = els.map((e, i) => {
      const c = aRgb(getComputedStyle(e).backgroundColor, colores.tono);
      const esTono = Math.abs(c[0] - colores.tono[0]) + Math.abs(c[1] - colores.tono[1]) + Math.abs(c[2] - colores.tono[2]) < 0.06;
      return esTono && i !== prota && e.classList.contains('barras__barra') ? mezclaRgb(colores.fondo, c, 0.55) : c;
    });
    // Se esconde la pista entera (si no, la pista del DOM tapa la barra 3D que crece detrás).
    const ocultar = [...new Set(els.map((e) => (e.parentElement && /pista|partes__barra/.test(e.parentElement.className) ? e.parentElement : e)))];
    return { cajas, colores: colores2, prota, els: ocultar };
  };
  const v = grupo(SEL.verticales);
  if (v && v.cajas.every((c) => c.w > 2)) {
    anclas.verticales = { cajas: v.cajas, colores: v.colores, prota: v.prota };
    ocultables.verticales = v.els;
    const p = v.cajas[v.prota]!;
    anclas.foco = { x: p.x + p.w / 2, y: p.y };
  }
  const h = grupo(SEL.horizontales);
  if (h && h.cajas.every((c) => c.h > 2)) {
    anclas.horizontales = { cajas: h.cajas, colores: h.colores, prota: h.prota };
    ocultables.horizontales = h.els;
    const p = h.cajas[h.prota]!;
    anclas.foco ??= { x: p.x + p.w, y: p.y + p.h / 2 };
  }

  const linea = q<SVGPathElement>(SEL.linea)[0];
  if (linea && typeof linea.getTotalLength === 'function') {
    const svg = linea.ownerSVGElement!;
    const vb = svg.viewBox.baseVal;
    const r = svg.getBoundingClientRect(), b = base.getBoundingClientRect();
    if (vb && vb.width && r.width) {
      const total = linea.getTotalLength();
      const puntos: [number, number][] = [];
      for (let i = 0; i <= 60; i++) {
        const p = linea.getPointAtLength((total * i) / 60);
        puntos.push([r.left - b.left + (p.x / vb.width) * (svg.clientWidth || r.width), r.top - b.top + (p.y / vb.height) * (svg.clientHeight || r.height)]);
      }
      anclas.linea = { puntos, grosor: parseFloat(getComputedStyle(linea).strokeWidth) || 3 };
      ocultables.linea = [svg];
      const alto = puntos.reduce((m, p) => (p[1] < m[1] ? p : m), puntos[0]!);
      anclas.foco ??= { x: alto[0], y: alto[1] };
    }
  }

  anclas.foco ??= anclas.titulo ? { x: anclas.titulo.x + anclas.titulo.w / 2, y: anclas.titulo.y + anclas.titulo.h } : undefined;

  const forma: FormaDato = anclas.verticales ? 'columnas' : anclas.horizontales ? 'barras' : anclas.linea ? 'area' : anclas.dato ? 'cifra' : 'seccion';
  return { anclas, colores, ocultables, forma };
}
