import type { MfaPolicy } from '@droppex/api-client';
import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { cn } from '@droppex/ui/lib/utils';
import { LockIcon, TriangleAlertIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';

const POLICIES: MfaPolicy[] = ['ROLE', 'ENABLED', 'DISABLED'];

/**
 * Politique de double authentification d'un compte (décision n° 49) : suivre le rôle, activée ou
 * désactivée. Désactiver demande le niveau Validation (décision n° 50, garde-fou n° 4) et
 * s'accompagne d'un avertissement quand un rôle l'impose.
 */
export function MfaPolicyPicker({
  value,
  onChange,
  roleRequiresMfa,
  disabled,
}: {
  value: MfaPolicy;
  onChange: (value: MfaPolicy) => void;
  /** Un rôle choisi impose la double authentification */
  roleRequiresMfa: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation('access');
  const canApprove = useCan(FEATURES.access, 'APPROVE');
  const baseId = useId();
  return (
    <div className="space-y-3">
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(next as MfaPolicy)}
        className="grid gap-2 sm:grid-cols-3"
        disabled={disabled}
        aria-label={t('mfa.policyLabel')}
      >
        {POLICIES.map((policy) => {
          const locked = policy === 'DISABLED' && !canApprove;
          const id = `${baseId}-${policy}`;
          return (
            <label
              key={policy}
              htmlFor={id}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                value === policy && 'border-primary ring-2 ring-primary/20',
                (disabled || locked) && 'cursor-not-allowed opacity-60 hover:bg-card',
              )}
            >
              <RadioGroupItem id={id} value={policy} disabled={locked} className="mt-0.5" />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">
                  {t(`mfa.policies.${policy}.label`)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {locked ? (
                    <span className="inline-flex items-center gap-1">
                      <LockIcon className="size-3" aria-hidden />
                      {t('mfa.disableLocked')}
                    </span>
                  ) : (
                    t(`mfa.policies.${policy}.help`)
                  )}
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
      {value === 'DISABLED' && roleRequiresMfa && (
        <Alert className="border-warning/40 bg-warning/5 text-foreground">
          <TriangleAlertIcon aria-hidden className="text-warning" />
          <AlertTitle>{t('mfa.disableWarning.title')}</AlertTitle>
          <AlertDescription>{t('mfa.disableWarning.description')}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
