import type { MfaPolicy } from '@droppex/api-client';
import { ShieldCheckIcon, ShieldOffIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from './status-pill';

/**
 * 2FA effective et son origine (décision n° 49). La politique par défaut (selon les rôles)
 * n'est pas rappelée : seule une exception posée sur le compte (forcée ou désactivée) l'est.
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
      {policy !== 'ROLE' && (
        <span className="text-xs text-muted-foreground">{t(`mfa.policySource.${policy}`)}</span>
      )}
    </span>
  );
}
