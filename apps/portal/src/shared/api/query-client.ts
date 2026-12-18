import { isApiProblem } from '@droppex/api-client/http';
import { QueryClient } from '@tanstack/react-query';

/** Pas de nouvel essai pour une erreur du client (4xx) : le résultat serait le même. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isApiProblem(error) && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

/** Cache des données du serveur (DAT §13 : TanStack Query, seul propriétaire de ces données). */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
});
