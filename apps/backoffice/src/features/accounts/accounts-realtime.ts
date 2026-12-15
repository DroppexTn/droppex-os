import { getAccountsGetQueryKey, type Account } from '@droppex/api-client';
import type { QueryClient } from '@tanstack/react-query';
import { API_PATHS } from '@/shared/api/invalidate';

/** Message du serveur pour tout changement d'un compte client (`accounts.account.changed`). */
export const ACCOUNT_CHANGED_MESSAGE = 'accounts.account.changed';

interface AccountChangedMessage {
  id: string;
  /** Version du compte après le changement ; `null` : compte supprimé */
  version: number | null;
}

function isAccountChanged(message: unknown): message is AccountChangedMessage {
  if (typeof message !== 'object' || message === null) return false;
  const { id, version } = message as Record<string, unknown>;
  return typeof id === 'string' && (version === null || typeof version === 'number');
}

/** Ce qu'il faut savoir de la connexion temps réel (Socket.IO). */
interface RealtimeSocket {
  on(event: string, listener: (message: unknown) => void): unknown;
  off(event: string, listener: (message: unknown) => void): unknown;
}

/**
 * Tient les écrans des comptes clients à jour (DAT §9) : à chaque changement prévenu par le
 * serveur, les listes sont rechargées, et la fiche si celle en cache est plus ancienne. Le message
 * ne porte qu'un identifiant et une version : les données viennent toujours de l'API, qui revérifie
 * les droits. Renvoie la fonction qui arrête l'écoute.
 */
export function listenAccountChanges(socket: RealtimeSocket, queryClient: QueryClient): () => void {
  const onChanged = (message: unknown) => {
    if (!isAccountChanged(message)) return;
    void queryClient.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] === API_PATHS.accounts ||
        (query.queryKey[0] === 'infinite' && query.queryKey[1] === API_PATHS.accounts),
    });
    const key = getAccountsGetQueryKey(message.id);
    const cached = queryClient.getQueryData<Account>(key);
    // Fiche déjà à jour (l'action vient de cet écran) : rien à recharger
    if (cached && (message.version === null || cached.version < message.version)) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };
  socket.on(ACCOUNT_CHANGED_MESSAGE, onChanged);
  return () => socket.off(ACCOUNT_CHANGED_MESSAGE, onChanged);
}
