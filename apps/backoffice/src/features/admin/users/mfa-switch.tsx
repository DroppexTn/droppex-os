import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Label } from '@droppex/ui/components/label';
import { Switch } from '@droppex/ui/components/switch';
import { LockIcon, ShieldCheckIcon, TriangleAlertIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * 2FA d'un compte, activée ou désactivée (décision n° 55). Proposée selon la sensibilité des rôles ;
 * la désactiver demande le niveau Validation (décision n° 50, garde-fou n° 4) et s'accompagne d'un
 * avertissement quand un rôle du compte est sensible.
 */
export function MfaSwitch({
  checked,
  onCheckedChange,
  proposed,
  disabled,
  disableLocked,
  showEnableImpact,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Un des rôles choisis est sensible : la 2FA est proposée */
  proposed: boolean;
  disabled?: boolean;
  /** La 2FA enregistrée est activée et l'auteur n'a pas le niveau Validation pour la désactiver */
  disableLocked?: boolean;
  /** Compte existant : l'activer le déconnecte */
  showEnableImpact?: boolean;
}) {
  const { t } = useTranslation('access');
  const id = useId();
  const locked = checked && Boolean(disableLocked);
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
        <div className="space-y-1">
          <Label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium">
            <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden />
            {t('mfa.switchLabel')}
          </Label>
          <p className="text-xs text-muted-foreground">{t('mfa.switchHelp')}</p>
          <p className="text-xs text-muted-foreground">
            {t(proposed ? 'mfa.proposed' : 'mfa.notProposed')}
          </p>
          {locked && !disabled && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <LockIcon className="size-3" aria-hidden />
              {t('mfa.disableLocked')}
            </p>
          )}
          {showEnableImpact && checked && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-warning">
              <TriangleAlertIcon className="size-3.5" aria-hidden />
              {t('mfa.enableImpact')}
            </p>
          )}
        </div>
        <Switch
          id={id}
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled || locked}
        />
      </div>
      {!checked && proposed && (
        <Alert className="border-warning/40 bg-warning/5 text-foreground">
          <TriangleAlertIcon aria-hidden className="text-warning" />
          <AlertTitle>{t('mfa.disableWarning.title')}</AlertTitle>
          <AlertDescription>{t('mfa.disableWarning.description')}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
