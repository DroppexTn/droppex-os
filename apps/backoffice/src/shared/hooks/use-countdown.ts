import { useNow } from './use-now';

/** Secondes restantes jusqu'à une échéance (horodatage en ms), mises à jour chaque seconde. */
export function useCountdown(until: number | null): number {
  const now = useNow(500, until !== null);
  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
}

/** Durée lisible m:ss */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
