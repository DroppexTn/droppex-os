import { useSyncExternalStore } from 'react';
import { realtime } from '../realtime';

function subscribe(onChange: () => void): () => void {
  realtime.on('connect', onChange);
  realtime.on('disconnect', onChange);
  return () => {
    realtime.off('connect', onChange);
    realtime.off('disconnect', onChange);
  };
}

/** État de la connexion temps réel, pour le témoin de l'en-tête (guide UI/UX §5.1) */
export function useRealtimeConnected(): boolean {
  return useSyncExternalStore(subscribe, () => realtime.connected);
}
