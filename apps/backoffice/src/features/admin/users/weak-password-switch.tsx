import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Label } from '@droppex/ui/components/label';
import { Switch } from '@droppex/ui/components/switch';
import { KeyRoundIcon, LockIcon, ShieldAlertIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Mots de passe faibles autorisés sur un compte (décision n° 60), même présentation que `MfaSwitch` :
 * interrupteur dans un cadre, puis alerte de sécurité tant qu'il est activé. Niveau Validation (`locked`
 * donne la raison sinon). Le serveur reste seul juge.
 */
export function WeakPasswordSwitch({
  checked,
  onCheckedChange,
  weakMinLength,
  locked,
  changed,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  weakMinLength?: number;
  /** Raison du verrou (niveau Validation manquant, propre compte…) */
  locked: string | null;
  /** La valeur diffère de celle enregistrée */
  changed: boolean;
}) {
  const { t } = useTranslation('access');
  const id = useId();
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
        <div className="space-y-1">
          <Label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium">
            <KeyRoundIcon className="size-4 text-muted-foreground" aria-hidden />
            {t('users.security.weakPassword.switchLabel')}
          </Label>
          <p className="text-xs text-muted-foreground">
            {weakMinLength === undefined
              ? t('users.security.weakPassword.helpNoValues')
              : t('users.security.weakPassword.help', { weak: weakMinLength })}
          </p>
          {locked ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <LockIcon className="size-3" aria-hidden />
              {locked}
            </p>
          ) : (
            changed && (
              <p className="text-xs text-muted-foreground" role="status">
                {t('users.security.weakPassword.impact')}
              </p>
            )
          )}
        </div>
        <Switch
          id={id}
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={Boolean(locked)}
        />
      </div>
      {checked && (
        <Alert className="border-warning/40 bg-warning/5 text-foreground">
          <ShieldAlertIcon aria-hidden className="text-warning" />
          <AlertTitle>{t('users.security.weakPassword.alertTitle')}</AlertTitle>
          <AlertDescription>{t('users.security.weakPassword.alertDescription')}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
