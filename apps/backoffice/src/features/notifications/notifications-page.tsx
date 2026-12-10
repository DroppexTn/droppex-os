import { Tabs, TabsContent, TabsList, TabsTrigger } from '@droppex/ui/components/tabs';
import { cn } from '@droppex/ui/lib/utils';
import { BellOffIcon, InboxIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { useRealtimeConnected } from '@/shared/hooks/use-realtime-status';
import { useUrlState } from '@/shared/hooks/use-url-state';

const TABS = ['all', 'unread'] as const;
type Tab = (typeof TABS)[number];

/**
 * Toutes les notifications, de la plus récente à la plus ancienne (guide UI/UX §6.8).
 * Liste vide en attendant le module `notifications` (DAT §5) : il fournira les éléments,
 * leur regroupement par jour et le nombre de non-lues.
 */
export function NotificationsPage() {
  const { t } = useTranslation('nav');
  const [{ tab }, setUrl] = useUrlState(['tab'] as const);
  const current: Tab = (TABS as readonly string[]).includes(tab) ? (tab as Tab) : 'all';
  const unread = 0;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader
        title={t('notifications.label')}
        documentTitle={t('notifications.label')}
        description={t('notifications.page.description')}
        actions={<RealtimeStatus />}
      />
      <Tabs
        value={current}
        onValueChange={(value) => setUrl({ tab: value === 'all' ? null : value })}
      >
        <TabsList>
          <TabsTrigger value="all">{t('notifications.page.tabs.all')}</TabsTrigger>
          <TabsTrigger value="unread">
            {t('notifications.page.tabs.unread', { n: unread })}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="all" className="mt-4">
          <EmptyState
            icon={InboxIcon}
            title={t('notifications.empty')}
            description={t('notifications.emptyHelp')}
          />
        </TabsContent>
        <TabsContent value="unread" className="mt-4">
          <EmptyState
            icon={BellOffIcon}
            title={t('notifications.page.unreadEmpty')}
            description={t('notifications.page.unreadEmptyHelp')}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** État de la connexion temps réel : les nouvelles notifications arrivent sans recharger. */
function RealtimeStatus() {
  const { t } = useTranslation('nav');
  const connected = useRealtimeConnected();
  return (
    <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
      <span
        aria-hidden
        className={cn('size-2 shrink-0 rounded-full', connected ? 'bg-success' : 'bg-warning')}
      />
      {connected ? t('realtime.connected') : t('realtime.disconnected')}
    </p>
  );
}
