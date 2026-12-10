import { useCallback, useSyncExternalStore } from 'react';

/** Requête média suivie en direct (largeur d'écran, guide UI/UX §5.2). Faux hors navigateur. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Téléphone : moins de 640 px (point de rupture `sm` de Tailwind). */
export const PHONE_QUERY = '(max-width: 639.98px)';
