import {
  useGeoGovernorates,
  useGeoSearch,
  type Governorate,
  type ZoneSearchResult,
} from '@droppex/api-client';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Skeleton } from '@droppex/ui/components/skeleton';
import { ChevronRightIcon, MapIcon, MapPinIcon, SearchIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState, ErrorState } from '@/shared/components/states';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { DeliveryDelayText } from './geo-display';

const ANY = 'all';
const MIN_QUERY = 2;
/** Résultat de recherche : même forme que la liste d'un gouvernorat */
type Zone = ZoneSearchResult;

/** Les 24 gouvernorats et la recherche des zones de livraison (DS-02 §2.1, décision n° 42). */
export function GovernoratesPage() {
  const { t } = useTranslation('geo');
  const governorates = useGeoGovernorates({ query: { staleTime: 10 * 60_000 } });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('governorates.title')}
        documentTitle={t('governorates.title')}
        description={t('governorates.description')}
        breadcrumbs={[{ label: t('nav:groups.referential') }, { label: t('governorates.title') }]}
      />
      <ZoneSearch governorates={governorates.data ?? []} />
      <section aria-labelledby="governorates-heading" className="space-y-3">
        <h2 id="governorates-heading" className="text-lg font-semibold">
          {t('governorates.listTitle')}
        </h2>
        {governorates.isPending ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-2xl" />
            ))}
          </div>
        ) : governorates.error ? (
          <ErrorState error={governorates.error} onRetry={() => void governorates.refetch()} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {governorates.data.map((governorate) => (
              <li key={governorate.id}>
                <Link
                  to={`/geo/governorates/${governorate.code}`}
                  className="group flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-xs transition-colors duration-150 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="min-w-0 space-y-1">
                    <span className="block truncate font-semibold">{governorate.name}</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CodeText>{governorate.code}</CodeText>
                      <span aria-hidden>·</span>
                      <span>{t('governorates.ins', { code: governorate.insCode })}</span>
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Recherche plein texte des zones (`GET /geo/delegations?q=`, pg_trgm) */
function ZoneSearch({ governorates }: { governorates: Governorate[] }) {
  const { t } = useTranslation('geo');
  const [url, setUrl] = useUrlState(['q', 'governorate'] as const);
  const [search, setSearch] = useState(url.q);
  const debounced = useDebouncedValue(search.trim(), 300);
  const branchOf = useBranchLookup();

  // La recherche saisie passe dans l'adresse une fois la frappe terminée
  const lastQ = useRef(debounced);
  useEffect(() => {
    if (debounced === lastQ.current) return;
    lastQ.current = debounced;
    setUrl({ q: debounced || null });
  }, [debounced, setUrl]);

  const active = url.q.length >= MIN_QUERY;
  const zones = useGeoSearch(
    { q: url.q, ...(url.governorate ? { governorateCode: url.governorate } : {}) },
    { query: { enabled: active, staleTime: 60_000 } },
  );
  const governorateById = useMemo(
    () => new Map(governorates.map((g) => [g.id, g])),
    [governorates],
  );

  const columns = useMemo<DataColumn<Zone>[]>(
    () => [
      {
        id: 'name',
        header: t('zones.columns.name'),
        cell: (zone) => {
          const governorate = governorateById.get(zone.governorateId);
          return governorate ? (
            <Link
              to={`/geo/governorates/${governorate.code}?zone=${zone.id}`}
              className="font-semibold hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {zone.name}
            </Link>
          ) : (
            <span className="font-semibold">{zone.name}</span>
          );
        },
      },
      {
        id: 'governorate',
        header: t('zones.columns.governorate'),
        cell: (zone) => governorateById.get(zone.governorateId)?.name ?? '—',
      },
      {
        id: 'branch',
        header: t('zones.columns.branch'),
        cell: (zone) =>
          branchOf(zone.branchId)?.name ?? <span className="text-muted-foreground">—</span>,
        hideBelow: 'md',
      },
      {
        id: 'delay',
        header: t('zones.columns.delay'),
        cell: (zone) => <DeliveryDelayText delivery={zone.delivery} />,
        hideBelow: 'md',
      },
    ],
    [t, governorateById, branchOf],
  );

  return (
    <section
      aria-labelledby="zone-search-heading"
      className="space-y-3 rounded-2xl border bg-card p-4 shadow-xs sm:p-6"
    >
      <div className="space-y-1">
        <h2 id="zone-search-heading" className="flex items-center gap-2 text-lg font-semibold">
          <MapPinIcon className="size-5 text-muted-foreground" aria-hidden />
          {t('zones.searchTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('zones.searchHelp')}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon
            className="pointer-events-none absolute start-3 top-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('zones.searchPlaceholder')}
            aria-label={t('zones.searchTitle')}
            className="ps-9"
            maxLength={60}
          />
        </div>
        <Select
          value={url.governorate || ANY}
          onValueChange={(value) => setUrl({ governorate: value === ANY ? null : value })}
        >
          <SelectTrigger className="sm:w-56" aria-label={t('zones.filterGovernorate')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t('zones.allGovernorates')}</SelectItem>
            {governorates.map((g) => (
              <SelectItem key={g.code} value={g.code}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {search.trim().length > 0 && search.trim().length < MIN_QUERY && (
        <p className="text-xs text-muted-foreground">{t('zones.minQuery', { count: MIN_QUERY })}</p>
      )}
      {active && (
        <DataTable
          caption={t('zones.resultsCaption', { query: url.q })}
          columns={columns}
          data={zones.data}
          rowKey={(zone) => zone.id}
          isLoading={zones.isPending}
          error={zones.error}
          onRetry={() => void zones.refetch()}
          mobileCard={(zone) => {
            const governorate = governorateById.get(zone.governorateId);
            return (
              <Link
                to={governorate ? `/geo/governorates/${governorate.code}?zone=${zone.id}` : '#'}
                className="block space-y-1 rounded-2xl border bg-card p-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="block font-semibold">{zone.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {[governorate?.name, branchOf(zone.branchId)?.name].filter(Boolean).join(' · ')}
                </span>
                <DeliveryDelayText delivery={zone.delivery} />
              </Link>
            );
          }}
          empty={
            <EmptyState
              icon={MapIcon}
              title={t('ui:noResultsFor', { query: url.q })}
              description={t('zones.noResultsHelp')}
            />
          }
        />
      )}
    </section>
  );
}
