import { GlobeIcon, UserRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useBranchLookup } from '../hooks/use-branches';
import type { ScopeShape } from '../scope-shape';

/** Périmètre lisible : « Global », liste d'agences ou « Soi-même » (DAT §10). */
export function ScopeSummary({ scope, compact }: { scope: ScopeShape; compact?: boolean }) {
  const { t } = useTranslation('access');
  const branchOf = useBranchLookup();
  if (scope.global) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <GlobeIcon className="size-4 text-muted-foreground" aria-hidden />
        {t('scope.global')}
      </span>
    );
  }
  if (scope.branchIds.length > 0) {
    const names = scope.branchIds.map((id) => branchOf(id)?.name ?? t('scope.unknownBranch'));
    if (compact && names.length > 2) {
      return <span>{t('scope.branchesCount', { count: names.length })}</span>;
    }
    return <span>{names.join(', ')}</span>;
  }
  if (scope.self) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <UserRoundIcon className="size-4 text-muted-foreground" aria-hidden />
        {t('scope.self')}
      </span>
    );
  }
  return <span className="text-muted-foreground">{t('scope.none')}</span>;
}
