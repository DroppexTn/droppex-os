import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { LockIcon, UserCogIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPill } from '@/shared/components/status-pill';

/**
 * Type d'un rôle : « Rôle système » (fourni avec la plateforme, cadenas) ou « Rôle personnalisé »
 * (créé par l'équipe). `withHint` ajoute une infobulle focalisable qui explique la différence ;
 * à éviter dans une ligne ou une carte déjà cliquable.
 */
export function RoleKindPill({
  system,
  withHint = false,
}: {
  system: boolean;
  withHint?: boolean;
}) {
  const { t } = useTranslation('access');
  const pill = system ? (
    <StatusPill tone="neutral" icon={<LockIcon aria-hidden />}>
      {t('roles.system')}
    </StatusPill>
  ) : (
    <StatusPill tone="brand" icon={<UserCogIcon aria-hidden />}>
      {t('roles.custom')}
    </StatusPill>
  );
  if (!withHint) return pill;

  const hint = t(system ? 'roles.systemHint' : 'roles.customHint');
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="relative inline-flex cursor-help rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {pill}
          <span className="sr-only">{hint}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{hint}</TooltipContent>
    </Tooltip>
  );
}
