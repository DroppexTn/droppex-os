import { getSubAccountsListQueryKey, getSubAccountsLogoQueryKey } from '@droppex/api-client';
import type { QueryClient } from '@tanstack/react-query';

/** Message du serveur pour toute boutique créée, modifiée ou supprimée (`accounts.sub_account.changed`). */
export const SUB_ACCOUNT_CHANGED_MESSAGE = 'accounts.sub_account.changed';

interface SubAccountChangedMessage {
  id: string;
  accountId: string;
  /** Version après le changement ; `null` : boutique supprimée */
  version: number | null;
}

function isSubAccountChanged(message: unknown): message is SubAccountChangedMessage {
  if (typeof message !== 'object' || message === null) return false;
  const { id, accountId, version } = message as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    typeof accountId === 'string' &&
    (version === null || typeof version === 'number')
  );
}

/** Ce qu'il faut savoir de la connexion temps réel (Socket.IO). */
interface RealtimeSocket {
  on(event: string, listener: (message: unknown) => void): unknown;
  off(event: string, listener: (message: unknown) => void): unknown;
}

/**
 * Tient « Mes boutiques » à jour (DAT §9, salle du compte) : une boutique créée depuis la fiche du
 * compte au back-office, ou par un autre membre de l'équipe, recharge la liste et le logo
 * concerné. Le message ne porte que des identifiants : les données viennent toujours de l'API, qui
 * revérifie les droits. Renvoie la fonction qui arrête l'écoute.
 */
export function listenShopChanges(socket: RealtimeSocket, queryClient: QueryClient): () => void {
  const onChanged = (message: unknown) => {
    if (!isSubAccountChanged(message)) return;
    void queryClient.invalidateQueries({ queryKey: getSubAccountsListQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getSubAccountsLogoQueryKey(message.id) });
  };
  socket.on(SUB_ACCOUNT_CHANGED_MESSAGE, onChanged);
  return () => socket.off(SUB_ACCOUNT_CHANGED_MESSAGE, onChanged);
}
