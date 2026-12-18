import { Button } from '@droppex/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@droppex/ui/components/dropdown-menu';
import { ChevronDownIcon, LockKeyholeIcon, LogOutIcon, UserRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { signOut } from '@/shared/auth/session';
import { useMe } from '@/shared/auth/use-me';
import { initials } from '@/shared/format';
import { LOCK_SHORTCUT } from '@/shared/screen-lock/lock-actions';
import { lockScreen } from '@/shared/screen-lock/screen-lock-store';
import { LockShortcutKeys } from '@/shared/screen-lock/shortcut-keys';

/**
 * Menu de l'utilisateur (guide UI/UX §5.1) : avatar, nom et rôle, puis compte, verrouillage de
 * l'écran (s'il est activé, décision n° 101) et déconnexion.
 * Langue et thème vivent dans la pilule de préférences (pied du menu latéral, bas du tiroir
 * sous 768 px), plus dans ce menu.
 */
export function UserMenu() {
  const { t } = useTranslation('nav');
  const me = useMe();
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
        {me.screenLock.enabled && (
          <DropdownMenuItem onSelect={() => lockScreen()} aria-keyshortcuts={LOCK_SHORTCUT.aria}>
            <LockKeyholeIcon aria-hidden />
            {t('lock:action')}
            <DropdownMenuShortcut className="hidden md:inline-flex">
              <LockShortcutKeys />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOutIcon aria-hidden />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
