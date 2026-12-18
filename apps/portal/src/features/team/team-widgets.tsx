import type { SubAccount, TeamMember } from '@droppex/api-client';
import { Checkbox } from '@droppex/ui/components/checkbox';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { cn } from '@droppex/ui/lib/utils';
import { CrownIcon } from 'lucide-react';
import { createElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';
import { profileIcon } from './team-common';

/** Pastille du propriétaire (gérant du compte) ou du profil du collaborateur */
export function ProfilePill({ member }: { member: TeamMember }) {
  const { t } = useTranslation('portal');
  if (member.owner) {
    return (
      <StatusPill tone="brand" icon={<CrownIcon aria-hidden />}>
        {t('team.owner')}
      </StatusPill>
    );
  }
  if (!member.role) return null;
  return (
    <StatusPill
      tone="neutral"
      icon={createElement(profileIcon(member.role.code), { 'aria-hidden': true })}
    >
      {member.role.name}
    </StatusPill>
  );
}

/** Pastille d'état du compte du collaborateur (actif ou désactivé) */
export function MemberStatusPill({ status }: { status: TeamMember['status'] }) {
  const { t } = useTranslation('access');
  return (
    <StatusPill tone={status === 'ACTIVE' ? 'success' : 'danger'}>
      {t(`status.${status}`)}
    </StatusPill>
  );
}

/**
 * Choix des boutiques affectées, en cases à cocher (DS-04 §3.1 ligne 9) : aucune case cochée =
 * toutes les boutiques du compte.
 */
export function ShopsPicker({
  shops,
  isPending,
  value,
  onChange,
  disabled,
}: {
  shops: readonly SubAccount[] | undefined;
  isPending: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation('portal');
  const baseId = useId();
  if (isPending) {
    return (
      <div className="grid gap-2 sm:grid-cols-2" aria-busy>
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-12 rounded-xl" />
        ))}
      </div>
    );
  }
  if (!shops || shops.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('team.form.noShops')}</p>;
  }
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {shops.map((shop) => {
        const id = `${baseId}-${shop.id}`;
        const checked = value.includes(shop.id);
        return (
          <li key={shop.id}>
            <label
              htmlFor={id}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 hover:bg-muted/50',
                checked && 'border-primary ring-2 ring-primary/20',
                disabled && 'cursor-not-allowed opacity-60 hover:bg-card',
              )}
            >
              <Checkbox
                id={id}
                checked={checked}
                disabled={disabled}
                onCheckedChange={(next) =>
                  onChange(next ? [...value, shop.id] : value.filter((other) => other !== shop.id))
                }
              />
              <span className="truncate text-sm font-medium" dir="auto">
                {shop.businessName}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
