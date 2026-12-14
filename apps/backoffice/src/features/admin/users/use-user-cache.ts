import { getAdminUsersGetQueryKey, type AdminUser } from '@droppex/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';

/**
 * Après une action sur un compte : la réponse remplace le détail en cache (nouvelle `version`),
 * puis les listes et les rôles (nombre de titulaires) sont rechargés.
 */
export function useUserCache() {
  const queryClient = useQueryClient();
  return {
    store(user: AdminUser) {
      queryClient.setQueryData(getAdminUsersGetQueryKey(user.id), user);
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'infinite' || query.queryKey[0] === API_PATHS.users,
      });
      void invalidatePaths(queryClient, API_PATHS.roles);
    },
    reload(userId: string) {
      return queryClient.invalidateQueries({ queryKey: getAdminUsersGetQueryKey(userId) });
    },
  };
}
