import type { MeClientAccount } from '@droppex/api-client';
import { RocketIcon, StoreIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';

/** Offre du compte client : Dropship Lite ou Pro Sender (DS-03, DS-04), même aspect que le back-office */
export function OfferPill({ offer }: { offer: MeClientAccount['offer'] }) {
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
