import type { Audience, UserStatus } from '@droppex/api-client';
import { Badge } from '@droppex/ui/components/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { CircleCheckIcon, CircleSlashIcon, TruckIcon, UserRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/shared/components/hint';
import { StatusPill } from '@/shared/components/status-pill';
import { UserAvatar } from '@/shared/components/user-avatar';
import { formatPhone } from '@/shared/format';

export function UserStatusPill({ status }: { status: UserStatus }) {
  const { t } = useTranslation('access');
  return status === 'ACTIVE' ? (
    <StatusPill tone="success" icon={<CircleCheckIcon aria-hidden />}>
      {t('status.ACTIVE')}
    </StatusPill>
  ) : (
    <StatusPill tone="neutral" icon={<CircleSlashIcon aria-hidden />}>
      {t('status.DISABLED')}
    </StatusPill>
  );
}

export function AudiencePill({ audience }: { audience: Audience }) {
  const { t } = useTranslation('access');
  return (
    <StatusPill
      tone={audience === 'DRIVER' ? 'info' : 'neutral'}
      icon={audience === 'DRIVER' ? <TruckIcon aria-hidden /> : <UserRoundIcon aria-hidden />}
    >
      {t(`audience.${audience}`)}
    </StatusPill>
  );
}

/**
 * Identité d'un compte dans une liste : avatar aux initiales (pastille camion pour un livreur), nom,
 * puis e-mail ou téléphone. Le type est lu par les lecteurs d'écran après le nom.
 */
export function UserIdentity({
  name,
  email,
  phone,
  audience,
}: {
  name: string;
  email?: string | null;
  phone?: string | null;
  audience: Audience;
}) {
  const { t } = useTranslation('access');
  return (
    <span className="flex min-w-0 items-center gap-3">
      <UserAvatar name={name} driver={audience === 'DRIVER'} />
      <span className="min-w-0">
        {/* `relative` : le texte `sr-only` reste dans le bloc tronqué (sinon il déborde la page) */}
        <span className="relative block truncate leading-tight font-semibold text-foreground">
          {name}
          <span className="sr-only"> ({t(`audience.${audience}`)})</span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {email ?? <bdi dir="ltr">{formatPhone(phone)}</bdi>}
        </span>
      </span>
    </span>
  );
}

const VISIBLE_ROLES = 2;

/**
 * Rôles d'un compte : les deux premiers en étiquettes et « +N » pour les autres. `interactive`
 * (tableau) donne au « +N » une infobulle focalisable ;
 * dans une carte déjà cliquable, la liste complète reste dans le nom accessible seulement.
 */
export function UserRolesSummary({
  roles,
  interactive = false,
}: {
  roles: { id: string; name: string }[];
  interactive?: boolean;
}) {
  const { t } = useTranslation('access');
  const shown = roles.slice(0, VISIBLE_ROLES);
  const hidden = roles.slice(VISIBLE_ROLES);
  const hiddenLabel = t('users.moreRolesLabel', {
    count: hidden.length,
    names: hidden.map((role) => role.name).join(', '),
  });

  const more = hidden.length > 0 && (
    <Badge
      variant="secondary"
      className="relative tabular-nums"
      {...(interactive && { tabIndex: 0, role: 'note' })}
    >
      <span aria-hidden>{t('users.moreRoles', { count: hidden.length })}</span>
      <span className="sr-only">{hiddenLabel}</span>
    </Badge>
  );

  if (roles.length === 0) {
    return <span className="text-xs text-muted-foreground">{t('users.noRoles')}</span>;
  }

  return (
    <span className="flex max-w-full flex-wrap items-center gap-1">
      {shown.map((role) => (
        <Hint key={role.id} label={role.name}>
          <Badge variant="outline" className="max-w-48 truncate">
            <span className="truncate">{role.name}</span>
          </Badge>
        </Hint>
      ))}
      {more &&
        (interactive ? (
          <Tooltip>
            <TooltipTrigger asChild>{more}</TooltipTrigger>
            <TooltipContent>{hidden.map((role) => role.name).join(', ')}</TooltipContent>
          </Tooltip>
        ) : (
          more
        ))}
    </span>
  );
}
