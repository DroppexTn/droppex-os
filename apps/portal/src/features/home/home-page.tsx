import { Badge } from '@droppex/ui/components/badge';
import { Button } from '@droppex/ui/components/button';
import {
  DownloadIcon,
  FileSpreadsheetIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  MessageSquareWarningIcon,
  PackageIcon,
  PackagePlusIcon,
  RepeatIcon,
  SettingsIcon,
  SparklesIcon,
  Undo2Icon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { OfferPill } from '@/shared/components/offer-pill';
import { PageHeader } from '@/shared/components/page-header';
import { FEATURES, hasLevel } from '@/shared/permissions/permissions';

/**
 * Les 10 menus de la barre latérale Dropship Lite (DS-03 §2), dans l'ordre du cahier.
 * Un menu déjà livré porte son adresse (et son droit) : sa tuile devient un lien.
 */
const UPCOMING: { key: string; icon: LucideIcon; to?: string; level?: 'READ' | 'WRITE' }[] = [
  { key: 'dashboard', icon: LayoutDashboardIcon },
  { key: 'createParcel', icon: PackagePlusIcon, to: '/parcels/new', level: 'WRITE' },
  { key: 'parcels', icon: PackageIcon, to: '/parcels', level: 'READ' },
  { key: 'exchanges', icon: RepeatIcon },
  { key: 'returns', icon: Undo2Icon },
  { key: 'imports', icon: FileSpreadsheetIcon },
  { key: 'bank', icon: LandmarkIcon },
  { key: 'complaints', icon: MessageSquareWarningIcon },
  { key: 'downloads', icon: DownloadIcon },
  { key: 'settings', icon: SettingsIcon },
];

/**
 * Tableau de bord du client : en attente des compteurs et des graphiques de DS-03 §3 (DAT §18).
 * Aperçu informatif des services à venir (aucune tuile n'est un lien ni un bouton : rien ne
 * passe pour un écran déjà ouvert) ; seule action réelle : Mon compte. À côté du titre : l'offre
 * du compte (Dropship Lite ou Pro Sender) et sa raison sociale, lues dans `GET /me`.
 */
export function HomePage() {
  const { t } = useTranslation('portal');
  const me = useMe();
  const firstName = me.displayName.split(/\s+/)[0] ?? me.displayName;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('home:title')}
        documentTitle={t('home:title')}
        description={t('home.greeting', { name: firstName })}
        badges={
          me.account && (
            <>
              <OfferPill offer={me.account.offer} />
              <span className="truncate text-sm font-medium text-muted-foreground">
                {me.account.businessName}
              </span>
            </>
          )
        }
      />

      <section aria-labelledby="dashboard-soon" className="rounded-2xl border bg-card shadow-xs">
        <div className="flex flex-col items-center gap-4 px-6 py-12 text-center sm:py-16">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/50 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/5">
            <LayoutDashboardIcon className="size-7" aria-hidden />
          </span>
          <Badge variant="secondary" className="gap-1">
            <SparklesIcon className="size-3.5" aria-hidden />
            {t('home:soon.badge')}
          </Badge>
          <div className="max-w-md space-y-2">
            <h2 id="dashboard-soon" className="text-xl font-semibold tracking-tight">
              {t('home.soon.title')}
            </h2>
            <p className="text-sm text-muted-foreground">{t('home.soon.description')}</p>
          </div>
          <Button asChild variant="outline">
            <Link to="/account">
              <UserRoundIcon aria-hidden />
              {t('home.accountShortcut')}
            </Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="dashboard-upcoming" className="space-y-3">
        <h2 id="dashboard-upcoming" className="text-sm font-medium text-muted-foreground">
          {t('home.upcoming.title')}
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {UPCOMING.map((item) => {
            const open =
              item.to && hasLevel(me.permissions, FEATURES.parcels, item.level ?? 'READ')
                ? item.to
                : null;
            const body = (
              <>
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                    open
                      ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <item.icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-medium">
                      {t(`home.upcoming.items.${item.key}.label`)}
                    </span>
                    {!open && (
                      <Badge variant="outline" className="text-[11px] text-muted-foreground">
                        {t('home.upcoming.badge')}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t(`home.upcoming.items.${item.key}.description`)}
                  </p>
                </div>
              </>
            );
            return (
              <li key={item.key}>
                {open ? (
                  <Link
                    to={open}
                    className="flex h-full items-start gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-brand-300 hover:bg-brand-50/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:flex-col dark:hover:bg-brand-500/10"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex h-full items-start gap-3 rounded-xl border border-dashed bg-card/60 px-4 py-3 lg:flex-col">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
