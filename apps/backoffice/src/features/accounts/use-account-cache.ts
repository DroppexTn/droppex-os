import { getAccountsGetQueryKey, type Account } from '@droppex/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { API_PATHS } from '@/shared/api/invalidate';

/**
 * Après une action sur un compte client : la réponse remplace la fiche en cache (nouvelle
 * `version`), puis les listes sont rechargées.
 */
export function useAccountCache() {
  const queryClient = useQueryClient();
  const reloadLists = () =>
    queryClient.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] === API_PATHS.accounts ||
        (query.queryKey[0] === 'infinite' && query.queryKey[1] === API_PATHS.accounts),
    });
  return {
    store(account: Account) {
      queryClient.setQueryData(getAccountsGetQueryKey(account.id), account);
      void reloadLists();
    },
    reload(accountId: string) {
      return queryClient.invalidateQueries({ queryKey: getAccountsGetQueryKey(accountId) });
    },
    forget(accountId: string) {
      queryClient.removeQueries({ queryKey: getAccountsGetQueryKey(accountId) });
      void reloadLists();
    },
  };
}
