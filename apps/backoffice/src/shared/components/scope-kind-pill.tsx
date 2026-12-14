import { Building2Icon, BuildingIcon, GlobeIcon, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { RoleScopeKind } from '@/shared/scope-kind';
import { StatusPill } from './status-pill';

/** Icône de chaque type de périmètre (décision n° 59) */
export const SCOPE_KIND_ICONS: Record<RoleScopeKind, LucideIcon> = {
  GLOBAL: GlobeIcon,
  MULTI_BRANCH: Building2Icon,
  SINGLE_BRANCH: BuildingIcon,
};

/** Périmètre imposé par un rôle : Global, Plusieurs agences, Une seule agence */
export function ScopeKindPill({ kind }: { kind: RoleScopeKind }) {
  const { t } = useTranslation('access');
  const Icon = SCOPE_KIND_ICONS[kind];
  return (
    <StatusPill tone={kind === 'GLOBAL' ? 'brand' : 'neutral'} icon={<Icon aria-hidden />}>
      {t(`scopeKind.${kind}.label`)}
    </StatusPill>
  );
}
