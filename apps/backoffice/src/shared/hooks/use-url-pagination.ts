import { useEffect, useRef } from 'react';
import { DEFAULT_PAGE_SIZE, parsePage, parsePageSize } from '@/shared/pagination';

type PageKeys = 'page' | 'pageSize';
type SetUrlValues = (patch: Partial<Record<PageKeys, string | null>>) => void;

/**
 * Page et taille de page d'une liste, tenues dans l'adresse avec ses filtres (décision n° 96) :
 * page 1 et 25 lignes n'y figurent pas. Ajouter `'page'` et `'pageSize'` aux clés de `useUrlState`,
 * passer `page: null` à chaque changement de filtre, puis brancher `usePageResult` sur la requête.
 */
export function useUrlPagination(values: Record<PageKeys, string>, setValues: SetUrlValues) {
  const page = parsePage(values.page);
  const pageSize = parsePageSize(values.pageSize);
  const listRef = useRef<HTMLDivElement>(null);

  /** Autre page : haut de la liste et focus sur elle (clavier, lecteur d'écran) */
  const goToPage = (next: number) => {
    setValues({ page: next > 1 ? String(next) : null });
    const list = listRef.current;
    if (!list) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    list.focus({ preventScroll: true });
  };

  /** Autre taille : retour en page 1 */
  const changePageSize = (next: number) =>
    setValues({ pageSize: next === DEFAULT_PAGE_SIZE ? null : String(next), page: null });

  return { page, pageSize, listRef, goToPage, changePageSize, setValues };
}

/**
 * Résultat d'une page : total, page ramenée à la dernière si l'adresse dépasse la fin (compte
 * supprimé, adresse modifiée) et `settling` tant qu'une page vide attend la bonne (squelette plutôt
 * qu'un faux « Aucun résultat »). La requête garde la page précédente (`keepPreviousData`).
 */
export function usePageResult(
  pagination: ReturnType<typeof useUrlPagination>,
  query: { data?: { total: number; items: unknown[] }; isPlaceholderData: boolean },
) {
  const { page, pageSize, setValues } = pagination;
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const outOfRange = query.data !== undefined && total > 0 && page > pageCount;
  useEffect(() => {
    if (outOfRange) setValues({ page: String(pageCount) });
  }, [outOfRange, pageCount, setValues]);
  const settling = outOfRange || (query.isPlaceholderData && query.data?.items.length === 0);
  return {
    total,
    settling,
    /** Page affichée, toujours dans les bornes */
    page: Math.min(page, pageCount),
    busy: query.isPlaceholderData,
  };
}
