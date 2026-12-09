import { useEffect, useState } from 'react';

/** Heure courante (ms), rafraîchie à l'intervalle donné ; `active` faux arrête le minuteur. */
export function useNow(intervalMs: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [intervalMs, active]);
  return now;
}

/** Échéance dans `seconds` secondes (horodatage en ms), pour un compte à rebours */
export function deadlineIn(seconds: number): number {
  return Date.now() + seconds * 1000;
}
