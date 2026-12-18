import { Button } from '@droppex/ui/components/button';
import { LockKeyholeIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/shared/auth/use-me';
import { Hint } from '@/shared/components/hint';
import { LOCK_SHORTCUT } from '@/shared/screen-lock/lock-actions';
import { lockScreen } from '@/shared/screen-lock/screen-lock-store';
import { LockShortcutKeys } from '@/shared/screen-lock/shortcut-keys';

/**
 * Bouton « Verrouiller l'écran » de l'en-tête (décision n° 101), dès 768 px et seulement quand la
 * personne a activé le verrouillage ; sous 768 px, l'action reste dans le menu utilisateur.
 */
export function LockButton() {
  const { t } = useTranslation('lock');
  const me = useMe();
  if (!me.screenLock.enabled) return null;
  return (
    <Hint
      label={
        <span className="flex items-center gap-2">
          {t('action')}
          <LockShortcutKeys />
        </span>
      }
    >
      <Button
        variant="ghost"
        size="icon"
        className="hidden size-10 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground md:inline-flex [&_svg:not([class*='size-'])]:size-5"
        aria-label={t('action')}
        aria-keyshortcuts={LOCK_SHORTCUT.aria}
        onClick={() => lockScreen()}
      >
        <LockKeyholeIcon aria-hidden strokeWidth={1.75} />
      </Button>
    </Hint>
  );
}
