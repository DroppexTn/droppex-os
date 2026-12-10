import { Badge } from '@droppex/ui/components/badge';
import {
  ArrowRightIcon,
  Building2Icon,
  LayoutDashboardIcon,
  MapIcon,
  RouteIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { PageHeader } from '@/shared/components/page-header';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';

interface Shortcut {
  to: string;
  key: string;
  icon: LucideIcon;
  visible: boolean;
}

/** Nombre de cartes d'indicateurs esquissées dans l'aperçu (décor seulement) */
const PREVIEW_TILES = 4;

/**
 * Tableau de bord : en attente des indicateurs des modules opérationnels (DAT §18),
 * avec des accès rapides vers les écrans permis par les droits.
 */
export function HomePage() {
  const { t } = useTranslation('home');
  const me = useMe();
  const can = (feature: string) => hasLevel(me.permissions, feature, 'READ');
  const shortcuts: Shortcut[] = [
    { to: '/admin/users', key: 'users', icon: UsersIcon, visible: can(FEATURES.access) },
    { to: '/admin/roles', key: 'roles', icon: ShieldCheckIcon, visible: can(FEATURES.access) },
    { to: '/geo/governorates', key: 'governorates', icon: MapIcon, visible: true },
    { to: '/geo/branches', key: 'branches', icon: Building2Icon, visible: true },
    { to: '/circuits', key: 'circuits', icon: RouteIcon, visible: can(FEATURES.circuits) },
  ].filter((shortcut) => shortcut.visible);
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        documentTitle={t('title')}
        description={t('greeting', { name: firstName })}
      />

      <section
        aria-labelledby="dashboard-soon"
        className="relative overflow-hidden rounded-2xl border bg-card shadow-xs"
      >
        <PreviewBackdrop />
        <div className="relative flex flex-col items-center gap-4 px-6 py-12 text-center sm:py-16">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/50 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/5">
            <LayoutDashboardIcon className="size-7" aria-hidden />
          </span>
          <Badge variant="secondary" className="gap-1">
            <SparklesIcon className="size-3.5" aria-hidden />
            {t('soon.badge')}
          </Badge>
          <div className="max-w-md space-y-2">
            <h2 id="dashboard-soon" className="text-xl font-semibold tracking-tight">
              {t('soon.title')}
            </h2>
            <p className="text-sm text-muted-foreground">{t('soon.description')}</p>
          </div>
        </div>
      </section>

      {shortcuts.length > 0 && (
        <section aria-labelledby="dashboard-shortcuts" className="space-y-3">
          <h2 id="dashboard-shortcuts" className="text-sm font-medium text-muted-foreground">
            {t('shortcuts')}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shortcuts.map((shortcut) => (
              <li key={shortcut.key}>
                <Link
                  to={shortcut.to}
                  className="group flex min-h-11 items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm font-medium transition-colors duration-150 hover:border-brand-200 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:hover:border-brand-500/30"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-brand-50 group-hover:text-brand-700 dark:group-hover:bg-brand-500/15 dark:group-hover:text-brand-300">
                    <shortcut.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{t(`tiles.${shortcut.key}`)}</span>
                  <ArrowRightIcon
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Esquisse estompée de cartes d'indicateurs derrière le message (décor, ignorée des lecteurs d'écran) */
function PreviewBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 grid grid-cols-2 content-start gap-3 p-4 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_75%)] lg:grid-cols-4"
    >
      {Array.from({ length: PREVIEW_TILES }, (_, index) => (
        <div key={index} className="space-y-3 rounded-xl border border-dashed bg-muted/30 p-4">
          <div className="h-2.5 w-1/2 rounded-full bg-muted" />
          <div className="h-5 w-3/4 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}
