import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import { MoonIcon, SunIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Flag } from '@/shared/components/language-flag';
import { useLanguageChange } from '@/shared/hooks/use-language';
import { APP_NAME } from '@/shared/i18n';
import { usePreferences } from '@/shared/stores/preferences';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeSystemDark(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/**
 * Pilule des écrans de connexion : langue (drapeau) et thème clair / sombre.
 * Le choix du thème reste celui des préférences locales (guide UI/UX §3.7).
 */
export function AuthControls() {
  const { t, i18n } = useTranslation();
  const { t: tNav } = useTranslation('nav');
  const changeLanguage = useLanguageChange();
  const theme = usePreferences((state) => state.theme);
  const setTheme = usePreferences((state) => state.setTheme);
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    () => window.matchMedia(DARK_QUERY).matches,
    () => false,
  );
  const dark = theme === 'dark' || (theme === 'system' && systemDark);

  return (
    <div className="flex items-center gap-1 rounded-full border bg-card p-1 shadow-xs">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 rounded-full"
            aria-label={t('language')}
          >
            <Flag language={i18n.language as Language} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup
            value={i18n.language}
            onValueChange={(value) => void changeLanguage(value as Language)}
          >
            {APP_LANGUAGES[APP_NAME].map((language) => (
              <DropdownMenuRadioItem key={language} value={language} lang={language}>
                <Flag language={language} className="size-4" />
                {t(`languages.${language}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 rounded-full"
        aria-label={dark ? tNav('theme.toLight') : tNav('theme.toDark')}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
      >
        {dark ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
      </Button>
    </div>
  );
}
