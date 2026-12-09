import { useHealthCheck } from '@droppex/api-client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@droppex/ui/components/card';
import { Skeleton } from '@droppex/ui/components/skeleton';
import {
  ArrowRightIcon,
  Building2Icon,
  CircleCheckIcon,
  CircleXIcon,
  MapIcon,
  RouteIcon,
  ShieldCheckIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { PageHeader } from '@/shared/components/page-header';
import { StatusPill } from '@/shared/components/status-pill';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';

interface Tile {
  to: string;
  key: string;
  icon: LucideIcon;
  visible: boolean;
}

/** Accueil : accès rapides vers les écrans permis et état des services. */
export function HomePage() {
  const { t } = useTranslation('home');
  const me = useMe();
  const can = (feature: string) => hasLevel(me.permissions, feature, 'READ');
  const tiles: Tile[] = [
    { to: '/admin/users', key: 'users', icon: UsersIcon, visible: can(FEATURES.access) },
    { to: '/admin/roles', key: 'roles', icon: ShieldCheckIcon, visible: can(FEATURES.access) },
    { to: '/geo/governorates', key: 'governorates', icon: MapIcon, visible: true },
    { to: '/geo/branches', key: 'branches', icon: Building2Icon, visible: true },
    { to: '/circuits', key: 'circuits', icon: RouteIcon, visible: can(FEATURES.circuits) },
  ];
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('greeting', { name: firstName })}
        documentTitle={t('title')}
        description={t('description')}
      />
      <section aria-labelledby="home-shortcuts" className="space-y-3">
        <h2 id="home-shortcuts" className="text-lg font-semibold">
          {t('shortcuts')}
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tiles
            .filter((tile) => tile.visible)
            .map((tile) => (
              <li key={tile.key}>
                <Link
                  to={tile.to}
                  className="group flex h-full items-start gap-4 rounded-2xl border bg-card p-5 shadow-xs transition-colors duration-150 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                    <tile.icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center gap-1 font-semibold">
                      {t(`tiles.${tile.key}.title`)}
                      <ArrowRightIcon
                        className="size-4 opacity-0 transition-opacity group-hover:opacity-100 rtl:rotate-180"
                        aria-hidden
                      />
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {t(`tiles.${tile.key}.description`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
        </ul>
      </section>
      <ServicesCard />
    </div>
  );
}

/** État des services de l'API (`GET /health`) */
function ServicesCard() {
  const { t } = useTranslation('home');
  const health = useHealthCheck({ query: { refetchInterval: 60_000, retry: false } });
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle className="text-base">{t('services.title')}</CardTitle>
        <CardDescription>{t('services.description')}</CardDescription>
      </CardHeader>
      <CardContent aria-live="polite">
        {health.isPending ? (
          <Skeleton className="h-6 w-48" />
        ) : health.data?.status === 'ok' ? (
          <StatusPill tone="success" icon={<CircleCheckIcon aria-hidden />}>
            {t('services.up')}
          </StatusPill>
        ) : (
          <StatusPill tone="danger" icon={<CircleXIcon aria-hidden />}>
            {t('services.down')}
          </StatusPill>
        )}
      </CardContent>
    </Card>
  );
}
