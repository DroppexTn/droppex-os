import {
  useGeoGovernorates,
  useGeoSearch,
  type Governorate,
  type DelegationSearchResult,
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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState, ErrorState } from '@/shared/components/states';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { useUrlState } from '@/shared/hooks/use-url-state';

const ANY = 'all';
const MIN_QUERY = 2;
/** Résultat de recherche : même forme que la liste d'un gouvernorat */
type Result = DelegationSearchResult;

/** Les 24 gouvernorats et la recherche des délégations (DS-02 §2.1, décisions n° 42 et 65). */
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
      <DelegationSearch governorates={governorates.data ?? []} />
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
                  className="group flex h-full items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-xs transition-colors duration-150 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="min-w-0 space-y-1.5">
                    <span className="block truncate font-semibold">{governorate.name}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <CodeText>{governorate.code}</CodeText>
                      <span className="inline-flex items-center gap-1">
                        <MapPinIcon className="size-3.5" aria-hidden />
                        {t('delegations.count', { count: governorate.delegationCount })}
                      </span>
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

/** Recherche plein texte des délégations (`GET /geo/delegations?q=`, pg_trgm) */
function DelegationSearch({ governorates }: { governorates: Governorate[] }) {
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
  const results = useGeoSearch(
    { q: url.q, ...(url.governorate ? { governorateCode: url.governorate } : {}) },
    { query: { enabled: active, staleTime: 60_000 } },
  );
  const governorateById = useMemo(
    () => new Map(governorates.map((g) => [g.id, g])),
    [governorates],
  );
  const hrefOf = useCallback(
    (result: Result) => {
      const governorate = governorateById.get(result.governorateId);
      return governorate && `/geo/governorates/${governorate.code}?delegation=${result.id}`;
    },
    [governorateById],
  );
  const branchText = useCallback(
    (result: Result) =>
      branchOf(result.branchId)?.name ??
      (result.defaultCircuitId ? null : t('delegations.noCircuit')),
    [t, branchOf],
  );

  const columns = useMemo<DataColumn<Result>[]>(
    () => [
      {
        id: 'name',
        header: t('delegations.columns.name'),
        cell: (result) => <span className="font-semibold">{result.name}</span>,
      },
      {
        id: 'governorate',
        header: t('delegations.columns.governorate'),
        cell: (result) => governorateById.get(result.governorateId)?.name ?? '—',
      },
      {
        id: 'branch',
        header: t('delegations.columns.branch'),
        cell: (result) =>
          branchOf(result.branchId)?.name ?? (
            <span className="text-muted-foreground">{branchText(result) ?? '—'}</span>
          ),
      },
    ],
    [t, governorateById, branchOf, branchText],
  );

  return (
    <section
      aria-labelledby="delegation-search-heading"
      className="space-y-3 rounded-2xl border bg-card p-4 shadow-xs sm:p-6"
    >
      <div className="space-y-1">
        <h2
          id="delegation-search-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <MapPinIcon className="size-5 text-muted-foreground" aria-hidden />
          {t('delegations.searchTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('delegations.searchHelp')}</p>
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
            placeholder={t('delegations.searchPlaceholder')}
            aria-label={t('delegations.searchTitle')}
            className="ps-9"
            maxLength={60}
          />
        </div>
        <Select
          value={url.governorate || ANY}
          onValueChange={(value) => setUrl({ governorate: value === ANY ? null : value })}
        >
          <SelectTrigger className="w-full sm:w-56" aria-label={t('delegations.filterGovernorate')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t('delegations.allGovernorates')}</SelectItem>
            {governorates.map((g) => (
              <SelectItem key={g.code} value={g.code}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {search.trim().length > 0 && search.trim().length < MIN_QUERY && (
        <p className="text-xs text-muted-foreground">
          {t('delegations.minQuery', { count: MIN_QUERY })}
        </p>
      )}
      {active && (
        <DataTable
          caption={t('delegations.resultsCaption', { query: url.q })}
          columns={columns}
          data={results.data}
          rowKey={(result) => result.id}
          rowHref={hrefOf}
          rowLabel={(result) => t('delegations.open', { name: result.name })}
          isLoading={results.isPending}
          error={results.error}
          onRetry={() => void results.refetch()}
          mobileCard={(result) => (
            <Link
              to={hrefOf(result) ?? '#'}
              aria-label={t('delegations.open', { name: result.name })}
              className="block space-y-1 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="block font-semibold">{result.name}</span>
              <span className="block text-sm text-muted-foreground">
                {[governorateById.get(result.governorateId)?.name, branchText(result)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </Link>
          )}
          empty={
            <EmptyState
              icon={MapIcon}
              title={t('ui:noResultsFor', { query: url.q })}
              description={t('delegations.noResultsHelp')}
            />
          }
        />
      )}
    </section>
  );
}
