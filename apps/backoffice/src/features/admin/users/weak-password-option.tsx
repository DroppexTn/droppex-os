import { Checkbox } from '@droppex/ui/components/checkbox';
import { cn } from '@droppex/ui/lib/utils';
import { CircleAlertIcon, TriangleAlertIcon } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';
import { passwordReasons, type PasswordHint } from '@/shared/forms/password-hints';

/**
 * Carte « mot de passe faible » sous le mot de passe provisoire (décision n° 60) : raisons (indicatives)
 * puis case « Autoriser les mots de passe faibles », réglage du compte. `refused` : le serveur vient de
 * refuser le mot de passe, la carte porte alors le seul message d'erreur et la case prend le focus. Le serveur reste seul juge.
 */
export function WeakPasswordCard({
  hints,
  recommendedLength,
  checked,
  onCheckedChange,
  refused = false,
}: {
  hints: readonly PasswordHint[];
  recommendedLength: number;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  refused?: boolean;
}) {
  const { t } = useTranslation(['access', 'ui']);
  const id = useId();
  const checkboxRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (refused) checkboxRef.current?.focus();
  }, [refused]);
  const showRefused = refused && !checked;
  const reasons = hints.length > 0 ? passwordReasons(t, hints, recommendedLength) : null;
  const Icon = showRefused ? CircleAlertIcon : TriangleAlertIcon;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border text-sm transition-colors duration-150',
        'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1',
        showRefused ? 'border-destructive/50 bg-destructive/5' : 'border-warning/40 bg-warning/5',
      )}
    >
      {reasons !== null && (
        <p
          role={showRefused ? 'alert' : 'status'}
          className="flex items-start gap-3 px-3 py-2.5 text-xs leading-relaxed"
        >
          <Icon
            className={cn(
              'mt-px size-4 shrink-0',
              showRefused ? 'text-destructive' : 'text-warning',
            )}
            aria-hidden
          />
          {showRefused ? (
            <span className="text-destructive">{t('ui:weakPassword.refused', { reasons })}</span>
          ) : (
            <span>
              <span className="font-medium text-warning">{t('ui:weakPassword.title')}</span>{' '}
              {t(checked ? 'ui:weakPassword.detail' : 'ui:weakPassword.detailRefused', { reasons })}
            </span>
          )}
        </p>
      )}
      <label
        htmlFor={id}
        className={cn(
          'flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 transition-colors duration-150 hover:bg-warning/10 md:min-h-10',
          reasons !== null &&
            (showRefused ? 'border-t border-destructive/30' : 'border-t border-warning/30'),
        )}
      >
        <Checkbox
          id={id}
          ref={checkboxRef}
          checked={checked}
          onCheckedChange={(next) => onCheckedChange(next === true)}
          aria-labelledby={`${id}-label`}
        />
        <span id={`${id}-label`} className="font-medium select-none">
          {t('access:users.weakPassword.label')}
        </span>
        {checked && (
          <StatusPill tone="warning" icon={<TriangleAlertIcon aria-hidden />}>
            {t('access:users.weakPassword.lessSecure')}
          </StatusPill>
        )}
      </label>
    </div>
  );
}
