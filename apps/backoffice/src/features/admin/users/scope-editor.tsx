import type { Audience } from '@droppex/api-client';
import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { cn } from '@droppex/ui/lib/utils';
import { Building2Icon, GlobeIcon, LockIcon, UserRoundIcon, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/shared/auth/use-me';
import { MultiCombobox } from '@/shared/components/combobox';
import { scopeBranches, useBranches } from '@/shared/hooks/use-branches';
import { canGrantGlobal, type ScopeMode, type ScopeValue } from './access-rules';

const MODES: { mode: ScopeMode; icon: LucideIcon }[] = [
  { mode: 'GLOBAL', icon: GlobeIcon },
  { mode: 'BRANCH', icon: Building2Icon },
  { mode: 'SELF', icon: UserRoundIcon },
];

/**
 * Périmètre d'un compte (DAT §10) : global, une ou plusieurs agences, ou soi-même. Jamais plus
 * large que le sien (décision n° 50, `SCOPE_EXCEEDS_OWN_SCOPE`).
 */
export function ScopeEditor({
  value,
  onChange,
  audience,
  disabled,
  error,
}: {
  value: ScopeValue;
  onChange: (value: ScopeValue) => void;
  audience: Audience;
  disabled?: boolean;
  error?: string;
}) {
  const { t } = useTranslation('access');
  const me = useMe();
  const baseId = useId();
  const branches = useBranches();
  const grantable = scopeBranches(me, branches.data);
  const modes = audience === 'DRIVER' ? MODES : MODES.filter((m) => m.mode !== 'SELF');

  return (
    <div className="space-y-3">
      <RadioGroup
        value={value.mode}
        onValueChange={(mode) => onChange({ ...value, mode: mode as ScopeMode })}
        className="grid gap-2 sm:grid-cols-3"
        disabled={disabled}
        aria-label={t('scope.label')}
      >
        {modes.map(({ mode, icon: Icon }) => {
          const locked = mode === 'GLOBAL' && !canGrantGlobal(me);
          const id = `${baseId}-${mode}`;
          return (
            <label
              key={mode}
              htmlFor={id}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                value.mode === mode && 'border-primary ring-2 ring-primary/20',
                (disabled || locked) && 'cursor-not-allowed opacity-60 hover:bg-card',
              )}
            >
              <RadioGroupItem id={id} value={mode} disabled={locked} className="mt-0.5" />
              <span className="space-y-0.5">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {t(`scope.modes.${mode}.label`)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {locked ? (
                    <span className="inline-flex items-center gap-1">
                      <LockIcon className="size-3" aria-hidden />
                      {t('scope.globalLocked')}
                    </span>
                  ) : (
                    t(`scope.modes.${mode}.help`)
                  )}
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
      {value.mode === 'BRANCH' && (
        <MultiCombobox
          values={value.branchIds}
          onChange={(branchIds) => onChange({ ...value, branchIds })}
          options={grantable.map((branch) => ({
            value: branch.id,
            label: branch.name,
            hint: branch.code,
            keywords: [branch.code],
          }))}
          placeholder={t('scope.chooseBranches')}
          searchPlaceholder={t('scope.searchBranch')}
          emptyLabel={t('scope.noBranch')}
          disabled={disabled}
          control={{ 'aria-invalid': Boolean(error), 'aria-label': t('scope.chooseBranches') }}
        />
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
