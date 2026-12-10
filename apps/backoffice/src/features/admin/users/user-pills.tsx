import type { Audience, UserStatus } from '@droppex/api-client';
import { Badge } from '@droppex/ui/components/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { CircleCheckIcon, CircleSlashIcon, TruckIcon, UserRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@droppex/ui/lib/utils';
import { StatusPill } from '@/shared/components/status-pill';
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
 * Nom d'un compte précédé d'une icône simple de son type (personne : personnel, camion : livreur),
 * puis l'e-mail (ou le téléphone) aligné sous le nom. Le type est lu par les lecteurs d'écran après
 * le nom et s'affiche au survol de l'icône.
 */
export function UserIdentity({
  name,
  email,
  phone,
  audience,
  underlineOnHover = false,
}: {
  name: string;
  email?: string | null;
  phone?: string | null;
  audience: Audience;
  underlineOnHover?: boolean;
}) {
  const { t } = useTranslation('access');
  const label = t(`audience.${audience}`);
  const Icon = audience === 'DRIVER' ? TruckIcon : UserRoundIcon;
  return (
    <span className="block min-w-0">
      <span className="flex min-w-0 items-center gap-1.5">
        <Icon
          aria-hidden
          className={cn(
            'size-4 shrink-0',
            audience === 'DRIVER' ? 'text-info' : 'text-muted-foreground',
          )}
        >
          <title>{label}</title>
        </Icon>
        <span
          className={cn(
            'min-w-0 truncate font-semibold text-foreground',
            underlineOnHover && 'group-hover:underline',
          )}
        >
          {name}
        </span>
        <span className="sr-only">({label})</span>
      </span>
      <span className="block truncate ps-5.5 text-xs text-muted-foreground">
        {email ?? <bdi dir="ltr">{formatPhone(phone)}</bdi>}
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
      className="tabular-nums"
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
        <Badge key={role.id} variant="outline" className="max-w-48 truncate" title={role.name}>
          <span className="truncate">{role.name}</span>
        </Badge>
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
