import type { AccountOffer, AccountStatus } from '@droppex/api-client';
import { CircleCheckIcon, CircleSlashIcon, RocketIcon, StoreIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';

/** Statut d'un compte client (décision n° 79 : Actif ou Désactivé) */
export function AccountStatusPill({ status }: { status: AccountStatus }) {
  const { t } = useTranslation('accounts');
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

/** Offre du compte : Dropship Lite ou Pro Sender (DS-03, DS-04) */
export function OfferPill({ offer }: { offer: AccountOffer }) {
  const { t } = useTranslation('accounts');
  return offer === 'PRO' ? (
    <StatusPill tone="brand" icon={<RocketIcon aria-hidden />}>
      {t('offer.PRO')}
    </StatusPill>
  ) : (
    <StatusPill tone="info" icon={<StoreIcon aria-hidden />}>
      {t('offer.LITE')}
    </StatusPill>
  );
}
