import type { Audience, UserStatus } from '@droppex/api-client';
import { CircleCheckIcon, CircleSlashIcon, TruckIcon, UserRoundIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';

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
