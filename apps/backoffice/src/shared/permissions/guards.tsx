import type { PermissionLevel } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { LockIcon, ShieldXIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { EmptyState } from '../components/states';
import { featureLabelKey } from './permissions';
import { useCan } from './use-can';

/** Page refusée : explique le droit demandé (DAT §10, guide UI/UX principe 6). */
export function Forbidden({ feature, level }: { feature: string; level: PermissionLevel }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={ShieldXIcon}
      className="mt-6"
      title={t('ui:forbidden.title')}
      description={t('ui:forbidden.description', {
        feature: t(featureLabelKey(feature), { defaultValue: feature }),
        level: t(`access:levels.${level}`),
      })}
      action={
        <Button asChild variant="outline">
          <Link to="/">{t('ui:actions.backHome')}</Link>
        </Button>
      }
    />
  );
}

/** Route gardée par un droit (DAT §13) ; le serveur reste seul juge. */
export function RequireCan({
  feature,
  level,
  children,
}: {
  feature: string;
  level: PermissionLevel;
  children?: ReactNode;
}) {
  const allowed = useCan(feature, level);
  if (!allowed) return <Forbidden feature={feature} level={level} />;
  return <>{children ?? <Outlet />}</>;
}

/**
 * Bouton d'une action visible dans son contexte mais non permise : verrouillé, avec la raison en
 * infobulle (guide UI/UX principe 6, §13).
 */
export function LockableButton({
  lockedReason,
  children,
  ...props
}: ComponentProps<typeof Button> & { lockedReason?: string | null }) {
  if (!lockedReason) return <Button {...props}>{children}</Button>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="inline-flex rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Button {...props} disabled aria-disabled onClick={undefined}>
            <LockIcon aria-hidden />
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{lockedReason}</TooltipContent>
    </Tooltip>
  );
}
