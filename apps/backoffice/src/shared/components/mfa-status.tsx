import { ShieldCheckIcon, ShieldOffIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from './status-pill';

/** 2FA du compte : activée ou désactivée (décision n° 55). */
export function MfaStatus({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation('access');
  return (
    <StatusPill
      tone={enabled ? 'success' : 'neutral'}
      icon={enabled ? <ShieldCheckIcon aria-hidden /> : <ShieldOffIcon aria-hidden />}
    >
      {enabled ? t('mfa.on') : t('mfa.off')}
    </StatusPill>
  );
}
