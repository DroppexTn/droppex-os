import {
  geoDelegationsOf,
  getGeoDelegationsOfQueryKey,
  useGeoGovernorates,
} from '@droppex/api-client';
import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';

const GEO_STALE_MS = 10 * 60_000;

/**
 * Noms du référentiel géographique par identifiant (liste et fiche des colis) : les gouvernorats en
 * une lecture, puis les délégations des seuls gouvernorats affichés, en cache partagé avec le choix
 * du formulaire (mêmes clés de requête). Un nom encore inconnu s'affiche vide le temps du
 * chargement ; les identifiants ne sont jamais montrés.
 */
export function useGeoNames(governorateIds: readonly string[]) {
  const governorates = useGeoGovernorates({ query: { staleTime: GEO_STALE_MS } });
  const wanted = useMemo(() => {
    const byId = new Map((governorates.data ?? []).map((g) => [g.id, g.code]));
    return [...new Set(governorateIds)].flatMap((id) => {
      const code = byId.get(id);
      return code ? [code] : [];
    });
  }, [governorates.data, governorateIds]);

  const delegations = useQueries({
    queries: wanted.map((code) => ({
      queryKey: getGeoDelegationsOfQueryKey(code),
      queryFn: () => geoDelegationsOf(code),
      staleTime: GEO_STALE_MS,
    })),
  });

  // Tables de quelques centaines de lignes au plus : reconstruites à chaque rendu sans douleur
  const governorateName = new Map((governorates.data ?? []).map((g) => [g.id, g.name]));
  const delegationName = new Map(
    delegations.flatMap((query) => (query.data ?? []).map((d) => [d.id, d.name] as const)),
  );
  return {
    governorateName: (id: string) => governorateName.get(id) ?? '',
    delegationName: (id: string) => delegationName.get(id) ?? '',
  };
}
