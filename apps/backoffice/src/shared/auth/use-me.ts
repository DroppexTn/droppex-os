import { authProfile, type Me } from '@droppex/api-client';
import { useQuery } from '@tanstack/react-query';
import { ME_QUERY_KEY } from './session';

/**
 * Utilisateur connecté (`GET /me`). Dans l'espace connecté, le profil est toujours chargé avant
 * l'affichage (`startSession`) : ce hook le renvoie donc sans attente.
 */
export function useMe(): Me {
  const { data } = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: ({ signal }) => authProfile({ signal }),
    staleTime: 60_000,
  });
  if (!data) throw new Error('useMe() hors de la session ouverte');
  return data;
}
