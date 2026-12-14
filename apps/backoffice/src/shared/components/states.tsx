import { Alert, AlertDescription, AlertTitle } from '@droppex/ui/components/alert';
import { Button } from '@droppex/ui/components/button';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { cn } from '@droppex/ui/lib/utils';
import { AlertCircleIcon, RefreshCwIcon, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { problemCode, problemMessage } from '../errors';

/** État vide : une phrase claire et l'action suivante (guide UI/UX principe 7). */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed bg-card px-6 py-12 text-center',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="max-w-md space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Erreur de chargement avec « Réessayer » ; message tiré du code d'erreur du serveur. */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center',
        className,
      )}
    >
      <AlertCircleIcon className="size-6 text-destructive" aria-hidden />
      <p className="text-sm font-medium">{problemMessage(t, error)}</p>
      {onRetry && problemCode(error) !== 'PERMISSION_DENIED' && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCwIcon aria-hidden />
          {t('ui:actions.retry')}
        </Button>
      )}
    </div>
  );
}

/** Erreur d'une action (formulaire, fenêtre) ; un conflit de version propose de recharger. */
export function ProblemAlert({
  error,
  onReload,
  className,
}: {
  error: unknown;
  /** Recharger les données après `VERSION_CONFLICT` */
  onReload?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const conflict = problemCode(error) === 'VERSION_CONFLICT';
  return (
    <Alert variant="destructive" className={className}>
      <AlertCircleIcon aria-hidden />
      <AlertTitle>{conflict ? t('ui:conflict.title') : problemMessage(t, error)}</AlertTitle>
      {conflict && (
        <AlertDescription className="gap-2">
          <p>{t('ui:conflict.description')}</p>
          {onReload && (
            <Button type="button" variant="outline" size="sm" onClick={onReload}>
              <RefreshCwIcon aria-hidden />
              {t('ui:actions.reload')}
            </Button>
          )}
        </AlertDescription>
      )}
    </Alert>
  );
}

/** Squelette de page de détail */
export function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-3 border-b pb-4">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-72" />
      </div>
      <Skeleton className="h-40 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
