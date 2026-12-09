import { DroppexMark } from '@droppex/ui/components/droppex-logo';
import { Spinner } from '@droppex/ui/components/spinner';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router';
import { useSession } from '@/shared/auth/session-store';
import { router } from './router';

/** Écran d'attente pendant la reprise de la session, puis les pages. */
export function SessionGate() {
  const { t } = useTranslation();
  const checking = useSession((state) => state.status === 'checking');
  if (checking) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
        <DroppexMark title={null} className="size-12" />
        <Spinner label={t('ui:loadingSession')} className="size-5 text-muted-foreground" />
      </div>
    );
  }
  return <RouterProvider router={router} />;
}
