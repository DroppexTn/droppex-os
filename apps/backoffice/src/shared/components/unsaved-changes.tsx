import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from './confirm-dialog';

/**
 * Demande confirmation avant de quitter une page dont la saisie n'est pas enregistrée
 * (navigation interne et fermeture de l'onglet).
 */
export function UnsavedChangesGuard({ when }: { when: boolean }) {
  const { t } = useTranslation();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!when) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [when]);

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open && blocker.state === 'blocked') blocker.reset();
      }}
      title={t('ui:unsaved.title')}
      description={t('ui:unsaved.description')}
      confirmLabel={t('ui:unsaved.leave')}
      pendingLabel={t('ui:unsaved.leave')}
      destructive
      onConfirm={async () => {
        if (blocker.state === 'blocked') blocker.proceed();
      }}
    />
  );
}
