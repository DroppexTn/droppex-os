import type { MfaPolicy } from '@droppex/api-client';
import { ShieldCheckIcon, ShieldOffIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from './status-pill';

/**
 * Double authentification effective et son origine (décision n° 49) : imposée par le rôle,
 * activée ou désactivée pour le compte.
 */
export function MfaStatus({ required, policy }: { required: boolean; policy: MfaPolicy }) {
  const { t } = useTranslation('access');
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <StatusPill
        tone={required ? 'success' : 'neutral'}
        icon={required ? <ShieldCheckIcon aria-hidden /> : <ShieldOffIcon aria-hidden />}
      >
        {required ? t('mfa.on') : t('mfa.off')}
      </StatusPill>
      <span className="text-xs text-muted-foreground">{t(`mfa.policySource.${policy}`)}</span>
    </span>
  );
}
