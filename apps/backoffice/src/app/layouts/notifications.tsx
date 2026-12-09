import { Button } from '@droppex/ui/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@droppex/ui/components/popover';
import { cn } from '@droppex/ui/lib/utils';
import { BellIcon, InboxIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRealtimeConnected } from '@/shared/hooks/use-realtime-status';

/**
 * Cloche de notifications (guide UI/UX §5.1, §6.8) : panneau vide en attendant le module
 * `notifications` (DAT §5) ; l'état de la connexion temps réel s'affiche en pied de panneau,
 * avec une pastille d'alerte sur la cloche quand les mises à jour en direct sont interrompues.
 * Le compteur orange des non-lues s'affichera dès que le module fournira `unread`.
 */
export function Notifications({ unread = 0 }: { unread?: number }) {
  const { t } = useTranslation('nav');
  const connected = useRealtimeConnected();
  const label = connected
    ? t('notifications.label')
    : `${t('notifications.label')} — ${t('realtime.disconnected')}`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="relative size-10 rounded-xl border-slate-200 bg-card text-slate-600 shadow-none hover:bg-slate-50 hover:text-slate-900 dark:border-border dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground [&_svg:not([class*='size-'])]:size-5"
          aria-label={label}
        >
          <BellIcon aria-hidden strokeWidth={1.75} />
          {unread > 0 ? (
            <span
              aria-hidden
              className="absolute -top-1.5 -end-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[11px] leading-none font-bold text-white ring-2 ring-background"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          ) : (
            !connected && (
              <span
                aria-hidden
                className="absolute -top-1 -end-1 size-3 rounded-full bg-warning ring-2 ring-background"
              />
            )
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="border-b px-4 py-3 text-sm font-semibold">{t('notifications.label')}</p>
        <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
          <InboxIcon className="mb-2 size-8 text-muted-foreground/60" aria-hidden />
          <p className="text-sm font-medium">{t('notifications.empty')}</p>
          <p className="text-xs text-muted-foreground">{t('notifications.emptyHelp')}</p>
        </div>
        <p
          role="status"
          className="flex items-center gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground"
        >
          <span
            aria-hidden
            className={cn('size-2 shrink-0 rounded-full', connected ? 'bg-success' : 'bg-warning')}
          />
          {connected ? t('realtime.connected') : t('realtime.disconnected')}
        </p>
      </PopoverContent>
    </Popover>
  );
}
