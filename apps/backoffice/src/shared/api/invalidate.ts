import type { QueryClient } from '@tanstack/react-query';

/**
 * Recharge toutes les requêtes en cache dont l'adresse commence par l'un des chemins donnés
 * (listes, pages infinies et détails générés par Orval : `['/api/v1/admin/users', …]`,
 * `['infinite', '/api/v1/admin/users', …]`, `['/api/v1/admin/users/<id>']`).
 */
export function invalidatePaths(queryClient: QueryClient, ...paths: string[]): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) =>
      query.queryKey.some(
        (part) => typeof part === 'string' && paths.some((path) => part.startsWith(path)),
      ),
  });
}

export const API_PATHS = {
  users: '/api/v1/admin/users',
  roles: '/api/v1/admin/roles',
  branches: '/api/v1/branches',
  circuits: '/api/v1/circuits',
  delegations: '/api/v1/geo',
  accounts: '/api/v1/accounts',
} as const;
