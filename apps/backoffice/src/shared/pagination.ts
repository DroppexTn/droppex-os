// Pagination numérotée des listes (décision n° 96) : mêmes tailles que l'API
// (`apps/api/src/core/http/pagination.ts`, qui refuse toute autre valeur).

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

/** Un numéro de page, ou une ellipsis qui remplace au moins deux pages masquées */
export type PageWindowItem =
  { type: 'page'; page: number } | { type: 'ellipsis'; key: 'start' | 'end'; hidden: number };

/** Au plus 7 cases : première et dernière pages, la page courante et ses voisines */
const MAX_SLOTS = 7;

/**
 * Pages à montrer : `1 … 4 [5] 6 … 21`. Une ellipsis ne cache jamais une seule page (la page
 * elle-même tient la même place) ; la première et la dernière restent toujours visibles.
 */
export function pageWindow(page: number, pageCount: number): PageWindowItem[] {
  const pages = (from: number, to: number): PageWindowItem[] =>
    Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({
      type: 'page',
      page: from + i,
    }));
  if (pageCount <= MAX_SLOTS) return pages(1, pageCount);
  const current = Math.min(Math.max(page, 1), pageCount);
  // Près du début : 1 2 3 4 5 … n
  if (current <= 4) {
    return [
      ...pages(1, 5),
      { type: 'ellipsis', key: 'end', hidden: pageCount - 6 },
      ...pages(pageCount, pageCount),
    ];
  }
  // Près de la fin : 1 … n-4 n-3 n-2 n-1 n
  if (current >= pageCount - 3) {
    return [
      ...pages(1, 1),
      { type: 'ellipsis', key: 'start', hidden: pageCount - 6 },
      ...pages(pageCount - 4, pageCount),
    ];
  }
  return [
    ...pages(1, 1),
    { type: 'ellipsis', key: 'start', hidden: current - 3 },
    ...pages(current - 1, current + 1),
    { type: 'ellipsis', key: 'end', hidden: pageCount - current - 2 },
    ...pages(pageCount, pageCount),
  ];
}

/** Taille de page lue dans l'adresse : une valeur inconnue revient à la taille par défaut */
export function parsePageSize(value: string): number {
  const size = Number(value);
  return (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE;
}

/** Numéro de page lu dans l'adresse : entier ≥ 1, sinon 1 */
export function parsePage(value: string): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}
