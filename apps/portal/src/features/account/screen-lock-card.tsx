import { screenLockUpdate } from '@droppex/api-client';
import { Badge } from '@droppex/ui/components/badge';
import { Button } from '@droppex/ui/components/button';
import { Label } from '@droppex/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Switch } from '@droppex/ui/components/switch';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRoundIcon, LockKeyholeIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { toast } from 'sonner';
import { ME_QUERY_KEY } from '@/shared/auth/session';
import { useMe } from '@/shared/auth/use-me';
import { FormSection } from '@/shared/components/form-section';
import { problemMessage } from '@/shared/errors';
import { LOCK_SHORTCUT } from '@/shared/screen-lock/lock-actions';
import { lockScreen } from '@/shared/screen-lock/screen-lock-store';
import { LockShortcutKeys } from '@/shared/screen-lock/shortcut-keys';
import { DisableScreenLockDialog, PinDialog } from './screen-lock-dialogs';

/** Délais proposés (décision n° 101) ; « never » = jamais. */
const IDLE_CHOICES = ['never', '5', '15', '30'] as const;

/** Ancre de la carte : les actions rapides y renvoient quand le verrouillage n'est pas activé. */
export const SCREEN_LOCK_ANCHOR = 'screen-lock';

/**
 * Verrouillage de l'écran réglé par la personne (décision n° 101), désactivé par défaut : interrupteur,
 * code PIN, verrouillage automatique après inactivité, raccourci et « Verrouiller maintenant ».
 */
export function ScreenLockCard() {
  const { t } = useTranslation('lock');
  const me = useMe();
  const queryClient = useQueryClient();
  const location = useLocation();
  const switchId = useId();
  const idleId = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const switchRef = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<'enable' | 'change' | 'disable' | null>(null);
  const [savingIdle, setSavingIdle] = useState(false);
  const { enabled, idleMinutes } = me.screenLock;

  // Arrivée depuis une action rapide (« Configurer ») : la carte vient à l'écran, focus sur l'interrupteur
  useEffect(() => {
    if (location.hash !== `#${SCREEN_LOCK_ANCHOR}`) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    anchor.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    switchRef.current?.focus({ preventScroll: true });
  }, [location.hash]);

  const refreshMe = () => queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });

  const changeIdle = async (choice: string) => {
    setSavingIdle(true);
    try {
      await screenLockUpdate({
        idleMinutes: choice === 'never' ? null : (Number(choice) as 5 | 15 | 30),
      });
      await refreshMe();
      toast.success(t('card.idleSaved'));
    } catch (error) {
      toast.error(problemMessage(t, error));
    } finally {
      setSavingIdle(false);
    }
  };

  return (
    <div id={SCREEN_LOCK_ANCHOR} ref={anchor} className="scroll-mt-24">
      <FormSection
        title={t('card.title')}
        description={t('card.description')}
        aside={
          <Badge variant={enabled ? 'default' : 'secondary'} className="w-fit shrink-0">
            {enabled ? t('card.enabled') : t('card.disabled')}
          </Badge>
        }
      >
        <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
          <div className="space-y-1">
            <Label htmlFor={switchId} className="flex items-center gap-1.5 text-sm font-medium">
              <LockKeyholeIcon className="size-4 text-muted-foreground" aria-hidden />
              {t('card.switch')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {enabled ? t('actionHelp') : t('card.offHelp')}
            </p>
          </div>
          <Switch
            id={switchId}
            ref={switchRef}
            checked={enabled}
            onCheckedChange={(next) => setDialog(next ? 'enable' : 'disable')}
          />
        </div>

        {enabled && (
          <dl className="divide-y">
            <SettingRow label={t('card.pin')}>
              <span className="flex items-center gap-2 text-sm">
                <span className="flex gap-1" aria-hidden>
                  {Array.from({ length: 4 }, (_, index) => (
                    <span key={index} className="size-2 rounded-full bg-foreground" />
                  ))}
                </span>
                <span className="text-muted-foreground">{t('card.pinHidden')}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => setDialog('change')}
              >
                <KeyRoundIcon aria-hidden />
                {t('card.changePin')}
              </Button>
            </SettingRow>

            <SettingRow
              label={
                <Label htmlFor={idleId} className="text-sm font-medium">
                  {t('card.idle')}
                </Label>
              }
              help={t('portal:lock.idleHelp')}
            >
              <Select
                value={idleMinutes === null ? 'never' : String(idleMinutes)}
                onValueChange={(value) => void changeIdle(value)}
                disabled={savingIdle}
              >
                <SelectTrigger id={idleId} className="w-full sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {IDLE_CHOICES.map((choice) => (
                    <SelectItem key={choice} value={choice}>
                      {choice === 'never'
                        ? t('card.idleNever')
                        : t('card.idleMinutes', { count: Number(choice) })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingRow>

            <SettingRow label={t('card.shortcut')}>
              <span className="hidden md:inline-flex">
                <LockShortcutKeys />
                <span className="sr-only">{LOCK_SHORTCUT.label}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                aria-keyshortcuts={LOCK_SHORTCUT.aria}
                onClick={() => lockScreen()}
              >
                <LockKeyholeIcon aria-hidden />
                {t('card.lockNow')}
              </Button>
            </SettingRow>
          </dl>
        )}
      </FormSection>

      <PinDialog
        open={dialog === 'enable' || dialog === 'change'}
        mode={dialog === 'change' ? 'change' : 'enable'}
        onClose={() => setDialog(null)}
        onSaved={async () => {
          const wasEnabled = enabled;
          await refreshMe();
          setDialog(null);
          toast.success(
            wasEnabled
              ? t('pinDialog.changed')
              : t('pinDialog.enabled', { shortcut: LOCK_SHORTCUT.label }),
          );
        }}
      />
      <DisableScreenLockDialog
        open={dialog === 'disable'}
        onClose={() => setDialog(null)}
        onDisabled={async () => {
          await refreshMe();
          setDialog(null);
          toast.success(t('disableDialog.done'));
        }}
      />
    </div>
  );
}

/** Ligne d'un réglage : libellé et aide à gauche, valeur et action à droite (empilés sur mobile). */
function SettingRow({
  label,
  help,
  children,
}: {
  label: ReactNode;
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <dt className="text-sm font-medium">{label}</dt>
        {help && <dd className="text-xs text-muted-foreground">{help}</dd>}
      </div>
      <dd className="flex flex-col gap-3 sm:flex-row sm:items-center">{children}</dd>
    </div>
  );
}
