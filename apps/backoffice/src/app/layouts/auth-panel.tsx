import { DroppexLogo, DroppexMark } from '@droppex/ui/components/droppex-logo';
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
 * Panneau de marque des écrans de connexion (≥ 1024 px) : dégradé orange Droppex,
 * promesse de la plateforme et repères de confiance (décisions n° 48 et 52).
 */
export function AuthPanel({ className }: { className?: string }) {
  const { t } = useTranslation('auth');
  return (
    <aside
      className={cn(
        'relative overflow-hidden bg-linear-to-br from-brand-50 via-brand-100 to-brand-200',
        'dark:from-brand-900/40 dark:via-background dark:to-brand-800/30',
        className,
      )}
    >
      <DroppexMark
        title={null}
        className="absolute -bottom-28 -end-28 size-[26rem] text-brand-500/10 dark:text-brand-500/5"
      />
      <div className="relative flex h-full flex-col justify-center gap-10 p-10 xl:px-16">
        <div className="flex items-center gap-3">
          <DroppexLogo title={null} className="h-5 text-brand-500" />
          <span className="h-5 w-px bg-brand-900/20 dark:bg-brand-100/20" aria-hidden />
          <span className="text-sm font-medium text-brand-900/80 dark:text-brand-100/80">
            {t('panel.tagline')}
          </span>
        </div>

        <div className="space-y-4">
          <h2 className="max-w-xl text-4xl font-bold tracking-tight text-brand-900 xl:text-5xl dark:text-brand-50">
            {t('panel.title')}
          </h2>
          <p className="max-w-md text-lg text-brand-900/75 dark:text-brand-100/75">
            {t('panel.description')}
          </p>
        </div>

        <ul className="max-w-md space-y-3">
          {FEATURES.map(({ key, Icon }) => (
            <li
              key={key}
              className="flex items-center gap-4 rounded-xl border border-brand-200/70 bg-card/80 p-4 backdrop-blur-sm dark:border-brand-800/60"
            >
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300"
                aria-hidden
              >
                <Icon className="size-5" />
              </span>
              <span className="text-sm font-medium">{t(`panel.features.${key}`)}</span>
            </li>
          ))}
        </ul>

        <div className="flex max-w-xl flex-wrap items-center gap-x-6 gap-y-2 border-t border-brand-900/10 pt-6 text-sm text-brand-900/80 dark:border-brand-100/10 dark:text-brand-100/80">
          <span className="flex items-center gap-2">
            <ShieldCheckIcon className="size-4 text-brand-500" aria-hidden />
            {t('panel.staffOnly')}
          </span>
          <span className="flex items-center gap-2">
            <MailCheckIcon className="size-4 text-brand-500" aria-hidden />
            {t('panel.secured')}
          </span>
        </div>
      </div>
    </aside>
  );
}
