import { useEffect, useSyncExternalStore } from 'react';
import { usePreferences } from '../stores/preferences';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeSystemDark(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** Applique le thème choisi (classe `.dark` sur `<html>`, guide UI/UX §3.7). */
export function useApplyTheme(): void {
  const theme = usePreferences((state) => state.theme);
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

/**
 * Thème affiché (le choix « selon l'appareil » résolu) et bascule clair ↔ sombre, pour les
 * boutons à une seule action (connexion, pied du menu latéral).
 */
export function useThemeToggle() {
  const theme = usePreferences((state) => state.theme);
  const setTheme = usePreferences((state) => state.setTheme);
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    () => window.matchMedia(DARK_QUERY).matches,
    () => false,
  );
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  return { dark, toggle: () => setTheme(dark ? 'light' : 'dark') };
}
