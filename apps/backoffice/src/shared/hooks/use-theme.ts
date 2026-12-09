import { useEffect } from 'react';
import { usePreferences } from '../stores/preferences';

const DARK_QUERY = '(prefers-color-scheme: dark)';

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
