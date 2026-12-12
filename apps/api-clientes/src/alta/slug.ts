// Nombre corto (slug) a partir del nombre del negocio (R2). Pura. El sufijo -2, -3… lo pone
// crear_negocio_alta() en SQL, con el índice único de negocio.slug como candado final.

/** Minúsculas, sin acentos, espacios colapsados. Para comparar nombres ("Toño" = "tono"). */
export function normalizarTexto(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export const SLUG_MAX = 40;

export function slugDe(nombre: string): string {
  const base = normalizarTexto(nombre)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
  return base || 'negocio';
}
