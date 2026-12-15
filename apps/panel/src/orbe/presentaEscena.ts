/**
 * 14 dic · El orbe presenta también en las ESCENAS (p. ej. "¿Cuánto vendí hoy?" abre "Resumen del día").
 * Mientras habla, va a lo que está diciendo: cuando el karaoke llega a un nombre o a una cifra que está en la
 * pantalla ("Beto", "14,860"), el orbe se pasa junto a ese renglón y lo mira. Antes de nombrar nada, presenta el título.
 * Si hay una Respuesta montada, ella manda (tiene su propio guion) y esto no hace nada.
 */
import { useEffect, useRef } from 'react';
import { dejarDePresentar, presentar } from './vuelo';
import { hayRespuesta, unir } from './presentador';

/** Bloques que se pueden presentar (lo visible, sin lo que es solo para el lector de pantalla). */
const BLOQUES = 'h1, h2, h3, p, li, figure, table, dt, dd, [data-orbe-dato]';

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Palabras comunes que no señalan nada en particular. */
const COMUNES = new Set(['tienes', 'pesos', 'este', 'esta', 'quien', 'fue', 'para', 'tiene', 'llevas', 'faltan', 'siguiente', 'hasta', 'ahora', 'mira', 'citas', 'cita']);

/** Fichas de un texto: cifras sin comas ni signos ("$14,860" → "14860") y palabras de 4+ letras. Pura. */
export function fichas(texto: string): string[] {
  // En el orden en que se dicen (lo último dicho es lo que se presenta).
  return (sinAcentos(texto).match(/\d[\d,.]*|\p{L}{4,}/gu) ?? [])
    .map((x) => (/^\d/.test(x) ? x.replace(/[^\d]/g, '') : x))
    .filter((x) => x && !COMUNES.has(x));
}

function visibles(raiz: Element): HTMLElement[] {
  return [...raiz.querySelectorAll<HTMLElement>(BLOQUES)].filter((e) => {
    if (e.closest('.visually-hidden, .karaoke')) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  });
}

/** Todo lo que se VE con texto o dibujo (hojas), para medir la columna sin olvidar cifras sueltas. */
function hojas(raiz: Element): Element[] {
  return [...raiz.querySelectorAll('*')].filter((e) => {
    const dibujo = e instanceof SVGSVGElement || e.tagName === 'CANVAS';
    if (!dibujo && (e.children.length > 0 || !(e.textContent ?? '').trim())) return false;
    if (e.closest('.visually-hidden, .karaoke') || (e.parentElement?.closest('svg') && !dibujo)) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  });
}

/** El texto que se VE (sin el repetido para el lector de pantalla). */
function textoVisible(el: Element): string {
  if (!el.children.length) return (el.textContent ?? '').trim();
  return [...el.querySelectorAll('*')]
    .filter((e) => !e.children.length && !e.closest('.visually-hidden'))
    .map((e) => (e.textContent ?? '').trim()).join(' ').replace(/\s+/g, ' ').trim();
}

/** La columna de contenido (la caja que junta todo lo visible). */
export function columnaDe(raiz: Element): DOMRect {
  const c = unir([...visibles(raiz), ...hojas(raiz)].map((e) => e.getBoundingClientRect())) ?? raiz.getBoundingClientRect();
  return new DOMRect(c.left, c.top, c.width, c.height);
}

/** Sube de la hoja a su grupo chico (etiqueta + cifra), sin llegar a bloques largos ni a la escena entera. */
function grupo(el: Element, raiz: Element): Element {
  let g = el;
  for (let n = 0; n < 3 && g.parentElement && g.parentElement !== raiz && textoVisible(g.parentElement).length <= 24; n++) g = g.parentElement;
  return g;
}

/** Lo que conviene presentar según lo dicho hasta ahora (lo último que nombró que esté en pantalla). */
export function destinoEnEscena(raiz: Element, dichoHasta: string): Element | null {
  const bloques = visibles(raiz);
  const titulo = bloques.find((b) => /^H[12]$/.test(b.tagName)) ?? bloques[0] ?? null;
  const dichas = fichas(dichoHasta);
  if (!dichas.length) return titulo;
  // Candidatos: grupos chicos (fuera del título) con su texto.
  const grupos = [...new Set(hojas(raiz).filter((h) => !titulo?.contains(h)).map((h) => grupo(h, raiz)))];
  const deGrupo = new Map(grupos.map((g) => [g, new Set(fichas(textoVisible(g)))]));
  for (let i = dichas.length - 1; i >= Math.max(0, dichas.length - 8); i--) {
    const con = grupos.filter((g) => deGrupo.get(g)!.has(dichas[i]!));
    if (con.length) return con.find((g) => !con.some((o) => o !== g && g.contains(o))) ?? con[0]!;
  }
  return titulo;
}

export function usePresentaEscena(activo: boolean, dichoHasta: string) {
  const ultimo = useRef<Element | null>(null);
  const fuera = useRef(false);
  useEffect(() => {
    if (!activo || hayRespuesta()) {
      ultimo.current = null;
      if (fuera.current) { fuera.current = false; void dejarDePresentar(); }
      return;
    }
    const raiz = document.querySelector('#escenario .escena') ?? document.querySelector('#escenario .escenario');
    if (!raiz) return;
    const el = destinoEnEscena(raiz, dichoHasta);
    if (!el || el === ultimo.current) return;
    ultimo.current = el;
    fuera.current = true;
    const tinte = getComputedStyle(raiz).getPropertyValue('--sec').trim() || undefined;
    void presentar(el.getBoundingClientRect(), columnaDe(raiz), tinte, el);
  }, [activo, dichoHasta]);

  // Si la pantalla se desplaza o cambia de tamaño, se recoloca junto al mismo elemento.
  useEffect(() => {
    if (!activo) return;
    let pendiente = 0;
    const seguir = () => {
      cancelAnimationFrame(pendiente);
      pendiente = requestAnimationFrame(() => {
        const el = ultimo.current;
        const raiz = document.querySelector('#escenario .escena');
        if (el && raiz && el.isConnected) void presentar(el.getBoundingClientRect(), columnaDe(raiz), undefined, el);
      });
    };
    addEventListener('resize', seguir, { passive: true });
    return () => { cancelAnimationFrame(pendiente); removeEventListener('resize', seguir); };
  }, [activo]);

  useEffect(() => () => { if (fuera.current) void dejarDePresentar(); }, []);
}

// Para probar desde la consola en desarrollo: window.yakedoDestino('…lo dicho…')
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { yakedoDestino: unknown }).yakedoDestino = (t: string) => {
    const raiz = document.querySelector('#escenario .escena');
    const el = raiz && destinoEnEscena(raiz, t);
    return el ? `${el.tagName}.${el.className} :: ${(el.textContent ?? '').trim().slice(0, 40)}` : null;
  };
}
