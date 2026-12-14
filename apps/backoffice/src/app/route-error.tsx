import { Button } from '@droppex/ui/components/button';
import { AlertTriangleIcon, CompassIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { EmptyState } from '@/shared/components/states';

/** Page introuvable (adresse inconnue) */
export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={CompassIcon}
      className="mt-6"
      title={t('ui:notFound.title')}
      description={t('ui:notFound.description')}
      action={
        <Button asChild variant="outline">
          <Link to="/">{t('ui:actions.backHome')}</Link>
        </Button>
      }
    />
  );
}

/** Erreur imprévue d'une page : le reste de l'application reste utilisable. */
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return (
    <EmptyState
      icon={AlertTriangleIcon}
      className="mt-6"
      title={t('ui:crash.title')}
      description={t('ui:crash.description')}
      action={
        <Button variant="outline" onClick={() => window.location.reload()}>
          {t('ui:actions.reload')}
        </Button>
      }
    />
  );
}
