import {
  getAccountsGetQueryKey,
  getAccountsSubAccountsListQueryKey,
  getAccountsSubAccountsLogoQueryKey,
  type Account,
} from '@droppex/api-client';
import type { QueryClient } from '@tanstack/react-query';
import { API_PATHS } from '@/shared/api/invalidate';

/** Message du serveur pour tout changement d'un compte client (`accounts.account.changed`). */
export const ACCOUNT_CHANGED_MESSAGE = 'accounts.account.changed';
/** Message du serveur pour toute boutique créée, modifiée ou supprimée (`accounts.sub_account.changed`). */
export const SUB_ACCOUNT_CHANGED_MESSAGE = 'accounts.sub_account.changed';

interface AccountChangedMessage {
  id: string;
  /** Version du compte après le changement ; `null` : compte supprimé */
  version: number | null;
}

interface SubAccountChangedMessage extends AccountChangedMessage {
  accountId: string;
}

function isSubAccountChanged(message: unknown): message is SubAccountChangedMessage {
  return (
    isAccountChanged(message) &&
    typeof (message as unknown as Record<string, unknown>).accountId === 'string'
  );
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
 * les droits. Une boutique changée recharge la liste des boutiques de son compte et son logo
 * (onglet « Boutiques », décision n° 104). Renvoie la fonction qui arrête l'écoute.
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
  const onSubAccountChanged = (message: unknown) => {
    if (!isSubAccountChanged(message)) return;
    void queryClient.invalidateQueries({
      queryKey: getAccountsSubAccountsListQueryKey(message.accountId),
    });
    void queryClient.invalidateQueries({
      queryKey: getAccountsSubAccountsLogoQueryKey(message.accountId, message.id),
    });
  };
  socket.on(ACCOUNT_CHANGED_MESSAGE, onChanged);
  socket.on(SUB_ACCOUNT_CHANGED_MESSAGE, onSubAccountChanged);
  return () => {
    socket.off(ACCOUNT_CHANGED_MESSAGE, onChanged);
    socket.off(SUB_ACCOUNT_CHANGED_MESSAGE, onSubAccountChanged);
  };
}
