import { TooltipProvider } from '@droppex/ui/components/tooltip';
import { Toaster } from '@droppex/ui/components/sonner';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { queryClient } from '@/shared/api/query-client';
import { useApplyTheme } from '@/shared/hooks/use-theme';
import { i18n } from '@/shared/i18n';
import { usePreferences } from '@/shared/stores/preferences';

function ThemedToaster() {
  const { t } = useTranslation();
  const theme = usePreferences((state) => state.theme);
  useApplyTheme();
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      closeButton
      containerAriaLabel={t('ui:notifications.label')}
      toastOptions={{ closeButtonAriaLabel: t('ui:notifications.close') }}
    />
  );
}

/** Fournisseurs communs (DAT §13) : cache serveur, langues, infobulles, notifications. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <TooltipProvider delayDuration={300}>
          {children}
          <ThemedToaster />
        </TooltipProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
