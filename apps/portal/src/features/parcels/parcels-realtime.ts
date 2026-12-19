import {
  getParcelsFindQueryKey,
  getParcelsListQueryKey,
  getParcelsTimelineQueryKey,
} from '@droppex/api-client';
import type { QueryClient } from '@tanstack/react-query';
import { isLabelsCompleted, LABELS_COMPLETED_MESSAGE } from '@/shared/labels/labels';

/** Message du serveur pour tout colis créé, modifié ou supprimé (`shipments.parcel.changed`). */
export const PARCEL_CHANGED_MESSAGE = 'shipments.parcel.changed';

interface ParcelChangedMessage {
  id: string;
  ref: string;
  accountId: string;
  /** Version après le changement ; `null` : colis supprimé */
  version: number | null;
}

function isParcelChanged(message: unknown): message is ParcelChangedMessage {
  if (typeof message !== 'object' || message === null) return false;
  const { id, ref, accountId, version } = message as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    typeof ref === 'string' &&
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
 * Tient la liste et la fiche des colis à jour (DAT §9, salle du compte) : un colis créé ou modifié
 * par un autre membre de l'équipe recharge les écrans ouverts. Le message ne porte que des
 * identifiants : les données viennent toujours de l'API, qui revérifie droits et affectation
 * (DS-04 §3.1 ligne 9). Renvoie la fonction qui arrête l'écoute.
 */
export function listenParcelChanges(socket: RealtimeSocket, queryClient: QueryClient): () => void {
  const onChanged = (message: unknown) => {
    if (!isParcelChanged(message)) return;
    void queryClient.invalidateQueries({ queryKey: getParcelsListQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getParcelsFindQueryKey(message.ref) });
    void queryClient.invalidateQueries({ queryKey: getParcelsTimelineQueryKey(message.ref) });
  };
  // Bordereaux prêts (décision n° 119) : les colis imprimés portent leur pastille « Imprimé »
  const onLabels = (message: unknown) => {
    if (!isLabelsCompleted(message) || message.status !== 'READY') return;
    void queryClient.invalidateQueries({ queryKey: getParcelsListQueryKey() });
  };
  socket.on(PARCEL_CHANGED_MESSAGE, onChanged);
  socket.on(LABELS_COMPLETED_MESSAGE, onLabels);
  return () => {
    socket.off(PARCEL_CHANGED_MESSAGE, onChanged);
    socket.off(LABELS_COMPLETED_MESSAGE, onLabels);
  };
}
