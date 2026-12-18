import type { PermissionLevel } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { ShieldXIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '../components/states';
import { featureLabelKey } from './permissions';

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
