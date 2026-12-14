import { InfoIcon, LockIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/shared/auth/use-me';
import { Combobox, MultiCombobox } from '@/shared/components/combobox';
import { SCOPE_KIND_ICONS } from '@/shared/components/scope-kind-pill';
import { scopeBranches, useBranches } from '@/shared/hooks/use-branches';
import type { RoleScopeKind } from '@/shared/scope-kind';
import { canGrantGlobal, type ScopeValue } from './access-rules';

/**
 * Périmètre d'un compte, imposé par ses rôles (décision n° 59, le plus large s'applique) : Global
 * (rien à choisir), une ou plusieurs agences, ou exactement une agence. Un livreur a toujours une seule
 * agence (décision n° 58). Jamais plus large que celui de l'administrateur (décision n° 50,
 * `SCOPE_EXCEEDS_OWN_SCOPE`). Le serveur reste seul juge.
 */
export function ScopeEditor({
  value,
  onChange,
  kind,
  imposedBy,
  mixed = false,
  disabled,
  error,
}: {
  value: ScopeValue;
  onChange: (value: ScopeValue) => void;
  /** Type exigé par les rôles choisis ; null tant qu'aucun rôle n'est choisi */
  kind: RoleScopeKind | null;
  /** Rôles qui imposent ce type (pour l'expliquer) */
  imposedBy: string[];
  /** Les rôles choisis n'ont pas tous le même type */
  mixed?: boolean;
  disabled?: boolean;
  error?: string;
}) {
  const { t } = useTranslation('access');
  const me = useMe();
  const branches = useBranches();
  const options = scopeBranches(me, branches.data).map((branch) => ({
    value: branch.id,
    label: branch.name,
    hint: branch.code,
    keywords: [branch.code],
  }));

  if (!kind) {
    return (
      <p className="flex items-start gap-2 rounded-xl border border-dashed bg-muted/30 p-3 text-sm text-muted-foreground">
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t('scope.chooseRoleFirst')}
      </p>
    );
  }

  const Icon = SCOPE_KIND_ICONS[kind];
  const kindLabel = t(`scopeKind.${kind}.label`);
  const globalLocked = kind === 'GLOBAL' && !canGrantGlobal(me);

  return (
    <div className="space-y-3" data-invalid={Boolean(error) || undefined}>
      {/* Ce que les rôles imposent, en une ligne */}
      <div className="flex items-start gap-3 rounded-xl border bg-muted/30 p-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block text-sm font-medium">{kindLabel}</span>
          <span className="block text-xs text-muted-foreground">
            {mixed
              ? t('scope.mixed', { kind: kindLabel })
              : t('scope.imposed', {
                  roles: imposedBy.join(', '),
                  kind: t(`scopeKind.${kind}.help`),
                })}
          </span>
        </span>
      </div>

      {kind === 'GLOBAL' ? (
        globalLocked && (
          <p className="flex items-center gap-1.5 text-xs text-destructive" role="alert">
            <LockIcon className="size-3.5 shrink-0" aria-hidden />
            {t('scope.globalNotAllowed')}
          </p>
        )
      ) : kind === 'SINGLE_BRANCH' ? (
        <Combobox
          value={value.branchIds[0] ?? null}
          onChange={(branchId) =>
            onChange({ mode: 'BRANCH', branchIds: branchId ? [branchId] : [] })
          }
          options={options}
          placeholder={t('scope.chooseBranch')}
          searchPlaceholder={t('scope.searchBranch')}
          emptyLabel={t('scope.noBranch')}
          disabled={disabled}
          control={{ 'aria-invalid': Boolean(error), 'aria-label': t('scope.chooseBranch') }}
        />
      ) : (
        <MultiCombobox
          values={value.branchIds}
          onChange={(branchIds) => onChange({ mode: 'BRANCH', branchIds })}
          options={options}
          placeholder={t('scope.chooseBranches')}
          searchPlaceholder={t('scope.searchBranch')}
          emptyLabel={t('scope.noBranch')}
          disabled={disabled}
          control={{ 'aria-invalid': Boolean(error), 'aria-label': t('scope.chooseBranches') }}
        />
      )}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
