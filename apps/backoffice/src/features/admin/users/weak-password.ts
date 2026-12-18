import { useAdminRolesPasswordPolicy } from '@droppex/api-client';

/**
 * Longueurs minimales des mots de passe (`GET /admin/password-policy`, décision n° 60) : la règle
 * normale et celle d'un compte qui autorise les mots de passe faibles. Lues sur le serveur.
 */
export function usePasswordPolicy() {
  return useAdminRolesPasswordPolicy({ query: { staleTime: 10 * 60_000 } }).data;
}
