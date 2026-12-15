import { useEffect, useMemo, useRef } from 'react';
import { DEFAULT_PAGE_SIZE, parsePage, parsePageSize } from '@/shared/pagination';

type PageKeys = 'page' | 'pageSize';
type SetUrlValues = (
  patch: Partial<Record<PageKeys, string | null>>,
  options?: { push?: boolean },
) => void;

/**
 * Page et taille de page d'une liste, tenues dans l'adresse avec ses filtres (décision n° 96) :
 * page 1 et 25 lignes n'y figurent pas. Ajouter `'page'` et `'pageSize'` aux clés de `useUrlState`,
 * passer `page: null` à chaque changement de filtre, puis brancher `usePageResult` sur la requête.
 * Un changement de page ou de taille entre dans l'historique (« Précédent » y revient) ; une valeur
 * invalide de l'adresse (`page=abc`, `pageSize=10`) est corrigée dans l'adresse.
 */
export function useUrlPagination(values: Record<PageKeys, string>, setValues: SetUrlValues) {
  const page = parsePage(values.page);
  const pageSize = parsePageSize(values.pageSize);
  const listRef = useRef<HTMLDivElement>(null);

  // Adresse canonique : page 1 et taille par défaut absentes, valeurs inconnues retirées
  const canonicalPage = page > 1 ? String(page) : '';
  const canonicalSize = pageSize === DEFAULT_PAGE_SIZE ? '' : String(pageSize);
  const invalid = values.page !== canonicalPage || values.pageSize !== canonicalSize;
  useEffect(() => {
    if (invalid) setValues({ page: canonicalPage || null, pageSize: canonicalSize || null });
  }, [invalid, canonicalPage, canonicalSize, setValues]);

  /** Autre page : haut de la liste et focus sur elle (clavier, lecteur d'écran) */
  const goToPage = (next: number) => {
    setValues({ page: next > 1 ? String(next) : null }, { push: true });
    const list = listRef.current;
    if (!list) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    list.focus({ preventScroll: true });
  };

  /** Autre taille : retour en page 1 */
  const changePageSize = (next: number) =>
    setValues(
      { pageSize: next === DEFAULT_PAGE_SIZE ? null : String(next), page: null },
      { push: true },
    );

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
  // Jamais d'après une page provisoire (`keepPreviousData`) : son total est celui d'une autre
  // recherche, par exemple après « Précédent » du navigateur. Liste vide : retour en page 1.
  const outOfRange = query.data !== undefined && !query.isPlaceholderData && page > pageCount;
  useEffect(() => {
    if (outOfRange) setValues({ page: pageCount > 1 ? String(pageCount) : null });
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

/**
 * Pages d'une liste courte déjà chargée en entier (rôles, circuits) : même pied de liste et même
 * adresse que les listes paginées par l'API (décision n° 96), découpage fait dans le navigateur.
 * La route renvoie tout parce que d'autres écrans ont besoin de la liste complète (listes de choix,
 * comptes par agence) ; une longue liste se pagine par l'API (`usePageResult`).
 */
export function useLocalPage<T>(
  pagination: ReturnType<typeof useUrlPagination>,
  all: T[] | undefined,
) {
  const { page, pageSize } = pagination;
  const data = useMemo(
    () => all && { total: all.length, items: all.slice((page - 1) * pageSize, page * pageSize) },
    [all, page, pageSize],
  );
  const result = usePageResult(pagination, { data, isPlaceholderData: false });
  return { ...result, items: data?.items };
}
