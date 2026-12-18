import { getTeamGetQueryKey, getTeamListQueryKey } from '@droppex/api-client';
import type { QueryClient } from '@tanstack/react-query';

/** Message du serveur pour tout collaborateur créé, modifié ou supprimé (`identity.team_member.changed`). */
export const TEAM_MEMBER_CHANGED_MESSAGE = 'identity.team_member.changed';

interface TeamMemberChangedMessage {
  id: string;
  accountId: string;
  /** Version après le changement ; `null` : collaborateur supprimé */
  version: number | null;
}

function isTeamMemberChanged(message: unknown): message is TeamMemberChangedMessage {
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
 * Tient « Mon équipe » à jour (DAT §9, salle du compte) : un collaborateur modifié depuis un autre
 * onglet du gérant recharge la liste et la fiche concernée. Le message ne porte que des
 * identifiants : les données viennent toujours de l'API, qui revérifie les droits. Renvoie la
 * fonction qui arrête l'écoute.
 */
export function listenTeamChanges(socket: RealtimeSocket, queryClient: QueryClient): () => void {
  const onChanged = (message: unknown) => {
    if (!isTeamMemberChanged(message)) return;
    void queryClient.invalidateQueries({ queryKey: getTeamListQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getTeamGetQueryKey(message.id) });
  };
  socket.on(TEAM_MEMBER_CHANGED_MESSAGE, onChanged);
  return () => socket.off(TEAM_MEMBER_CHANGED_MESSAGE, onChanged);
}
