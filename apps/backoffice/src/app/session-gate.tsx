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
        <span
          aria-hidden
          className="flex size-12 items-center justify-center rounded-2xl bg-brand-500 text-xl font-bold text-white shadow-xs"
        >
          D
        </span>
        <Spinner label={t('ui:loadingSession')} className="size-5 text-muted-foreground" />
      </div>
    );
  }
  return <RouterProvider router={router} />;
}
