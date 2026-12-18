import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Filtres, onglet et page dans l'adresse (guide UI/UX §5.1) : une adresse partageable par écran.
 * Une valeur vide retire le paramètre. L'adresse est remplacée (saisie d'un filtre) ; `push` ajoute
 * une étape à l'historique, pour que « Précédent » du navigateur y revienne (changement de page).
 */
export function useUrlState<K extends string>(
  keys: readonly K[],
): [
  Record<K, string>,
  (patch: Partial<Record<K, string | null>>, options?: { push?: boolean }) => void,
] {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? ''])) as Record<
    K,
    string
  >;
  const update = useCallback(
    (patch: Partial<Record<K, string | null>>, options?: { push?: boolean }) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch) as [string, string | null][]) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: !options?.push },
      );
    },
    [setParams],
  );
  return [values, update];
}
