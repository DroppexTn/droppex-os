import { DroppexMark } from '@droppex/ui/components/droppex-logo';
import { cn } from '@droppex/ui/lib/utils';
import {
  MailCheckIcon,
  MapPinIcon,
  PackageCheckIcon,
  RouteIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

const FEATURES = [
  { key: 'parcels', Icon: PackageCheckIcon },
  { key: 'runsheets', Icon: RouteIcon },
  { key: 'network', Icon: MapPinIcon },
] as const;

/**
 * Panneau de marque des écrans de connexion (≥ 1024 px) : orange Droppex en clair, surface
 * neutre éclairée d'orange en sombre (pas de lavis brun), promesse de la plateforme et repères
 * de confiance (décisions n° 48 et 52). Le logo reste dans l'en-tête du formulaire, pas en double.
 */
export function AuthPanel({ className }: { className?: string }) {
  const { t } = useTranslation('auth');
  return (
    <aside
      className={cn(
        'relative isolate overflow-hidden border-s border-brand-100 bg-linear-to-br from-brand-50 via-brand-50 to-brand-100',
        'dark:border-border dark:bg-card dark:bg-none',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute -start-40 -top-40 -z-10 size-[36rem] rounded-full bg-brand-300/30 blur-3xl dark:bg-brand-500/15"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -end-24 -bottom-48 -z-10 size-[28rem] rounded-full bg-brand-200/40 blur-3xl dark:bg-brand-700/10"
        aria-hidden
      />
      <DroppexMark
        title={null}
        className="absolute -end-28 -bottom-28 -z-10 size-[26rem] opacity-10 dark:opacity-[0.06]"
      />
      <div className="flex h-full flex-col justify-center gap-10 p-10 xl:px-16">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-brand-700 uppercase dark:text-brand-400">
          <span className="size-1.5 rounded-full bg-brand-500" aria-hidden />
          {t('panel.tagline')}
        </p>

        <div className="space-y-4">
          <h2 className="max-w-xl text-4xl leading-tight font-bold tracking-tight text-brand-900 xl:text-5xl dark:text-foreground">
            {t('panel.title')}
          </h2>
          <p className="max-w-md text-lg text-brand-900/75 dark:text-muted-foreground">
            {t('panel.description')}
          </p>
        </div>

        <ul className="max-w-md space-y-3">
          {FEATURES.map(({ key, Icon }) => (
            <li
              key={key}
              className="flex items-center gap-4 rounded-xl border border-brand-200/70 bg-card/80 p-4 backdrop-blur-sm dark:border-border dark:bg-background/50"
            >
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 dark:bg-brand-500/10 dark:text-brand-400 dark:ring-1 dark:ring-brand-500/20"
                aria-hidden
              >
                <Icon className="size-5" />
              </span>
              <span className="text-sm font-medium">{t(`panel.features.${key}`)}</span>
            </li>
          ))}
        </ul>

        <div className="flex max-w-xl flex-wrap items-center gap-x-6 gap-y-2 border-t border-brand-900/10 pt-6 text-sm text-brand-900/80 dark:border-border dark:text-muted-foreground">
          <span className="flex items-center gap-2">
            <ShieldCheckIcon className="size-4 text-brand-700 dark:text-brand-400" aria-hidden />
            {t('panel.staffOnly')}
          </span>
          <span className="flex items-center gap-2">
            <MailCheckIcon className="size-4 text-brand-700 dark:text-brand-400" aria-hidden />
            {t('panel.secured')}
          </span>
        </div>
      </div>
    </aside>
  );
}
