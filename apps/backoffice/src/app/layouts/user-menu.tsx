import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { Button } from '@droppex/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import {
  ChevronDownIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
  UserRoundIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { signOut } from '@/shared/auth/session';
import { useMe } from '@/shared/auth/use-me';
import { Flag } from '@/shared/components/language-flag';
import { initials } from '@/shared/format';
import { useLanguageChange } from '@/shared/hooks/use-language';
import { APP_NAME } from '@/shared/i18n';
import { usePreferences, type ThemePreference } from '@/shared/stores/preferences';

const THEMES: { value: ThemePreference; Icon: typeof SunIcon }[] = [
  { value: 'system', Icon: MonitorIcon },
  { value: 'light', Icon: SunIcon },
  { value: 'dark', Icon: MoonIcon },
];

/**
 * Menu de l'utilisateur (guide UI/UX §5.1) : avatar, nom et rôle, puis compte, thème et
 * langue en accès direct (pas de sous-menu : plus sûr au tactile) et déconnexion.
 */
export function UserMenu() {
  const { t, i18n } = useTranslation('nav');
  const me = useMe();
  const theme = usePreferences((state) => state.theme);
  const setTheme = usePreferences((state) => state.setTheme);
  const changeLanguage = useLanguageChange();
  const roleNames = me.roles.map((role) => role.name).join(', ');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-11 gap-2 rounded-xl p-0.5 hover:bg-transparent lg:pe-2 lg:hover:bg-muted [&:hover>span:first-child]:bg-brand-100 dark:[&:hover>span:first-child]:bg-brand-500/25"
          aria-label={t('userMenu', { name: me.displayName })}
        >
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-brand-200 bg-brand-50 text-sm font-bold tracking-wide text-brand-600 transition-colors dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-300"
          >
            {initials(me.displayName)}
          </span>
          <span className="hidden flex-col items-start lg:flex">
            <span className="max-w-40 truncate text-sm leading-tight font-semibold">
              {me.displayName}
            </span>
            <span className="max-w-40 truncate text-xs leading-tight font-normal text-muted-foreground">
              {roleNames}
            </span>
          </span>
          <ChevronDownIcon aria-hidden className="hidden size-4 text-muted-foreground lg:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="space-y-0.5">
          <p className="truncate text-sm font-semibold">{me.displayName}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{roleNames}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/account">
            <UserRoundIcon aria-hidden />
            {t('account')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="pb-1 text-xs font-medium text-muted-foreground">
          {t('theme.label')}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as ThemePreference)}
        >
          {THEMES.map(({ value, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden className="size-4 text-muted-foreground" />
              {t(`theme.${value}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="pb-1 text-xs font-medium text-muted-foreground">
          {t('common:language')}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={i18n.language}
          onValueChange={(value) => void changeLanguage(value as Language)}
        >
          {APP_LANGUAGES[APP_NAME].map((language) => (
            <DropdownMenuRadioItem key={language} value={language} lang={language}>
              <Flag language={language} className="size-4" />
              {t(`common:languages.${language}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOutIcon aria-hidden />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
