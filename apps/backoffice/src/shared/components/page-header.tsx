import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@droppex/ui/components/breadcrumb';
import { Fragment, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export interface Crumb {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  title: ReactNode;
  /** Titre de l'onglet du navigateur (texte simple) */
  documentTitle: string;
  description?: ReactNode;
  breadcrumbs?: Crumb[];
  /** Un seul bouton principal par zone (guide UI/UX §6.1) */
  actions?: ReactNode;
  /** Pastilles d'état à côté du titre */
  badges?: ReactNode;
}

/** Fil d'Ariane + titre H1 + actions, en tête de chaque page (guide UI/UX §5.1, §5.3). */
export function PageHeader({
  title,
  documentTitle,
  description,
  breadcrumbs = [],
  actions,
  badges,
}: PageHeaderProps) {
  const { t } = useTranslation();
  const app = t('common:appName.backoffice');

  useEffect(() => {
    document.title = `${documentTitle} · ${app}`;
  }, [documentTitle, app]);

  return (
    <div className="space-y-3 border-b pb-4">
      {breadcrumbs.length > 0 && (
        <Breadcrumb aria-label={t('ui:breadcrumb')}>
          <BreadcrumbList>
            {breadcrumbs.map((crumb, index) => (
              <Fragment key={`${crumb.label}-${index}`}>
                {index > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem>
                  {crumb.to ? (
                    <BreadcrumbLink asChild>
                      <Link to={crumb.to}>{crumb.label}</Link>
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            {badges}
          </div>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
