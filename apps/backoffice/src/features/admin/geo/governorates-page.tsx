import {
  useCircuitsList,
  useGeoGovernorates,
  useGeoSearch,
  type Governorate,
  type DelegationSearchResult,
} from '@droppex/api-client';
import { Input } from '@droppex/ui/components/input';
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
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { DelegationCircuit } from './geo-display';

const MIN_QUERY = 2;
/** Résultat de recherche : même forme que la liste d'un gouvernorat */
type Result = DelegationSearchResult;

/** Les 24 gouvernorats et la recherche des délégations (DS-02 §2.1, décisions n° 42 et 65). */
export function GovernoratesPage() {
  const { t } = useTranslation('geo');
  const governorates = useGeoGovernorates({ query: { staleTime: 10 * 60_000 } });
  // Pendant une recherche, seuls ses résultats s'affichent
  const [{ q }] = useUrlState(['q'] as const);
  const searching = q.length >= MIN_QUERY;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('governorates.title')}
        documentTitle={t('governorates.title')}
        description={t('governorates.description')}
        breadcrumbs={[{ label: t('nav:groups.referential') }, { label: t('governorates.title') }]}
      />
      <DelegationSearch governorates={governorates.data ?? []} />
      {!searching && (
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
      )}
    </div>
  );
}

/** Recherche plein texte des délégations (`GET /geo/delegations?q=`, pg_trgm) */
function DelegationSearch({ governorates }: { governorates: Governorate[] }) {
  const { t } = useTranslation('geo');
  const [url, setUrl] = useUrlState(['q'] as const);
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
  const results = useGeoSearch({ q: url.q }, { query: { enabled: active, staleTime: 60_000 } });
  const canReadCircuits = useCan(FEATURES.circuits, 'READ');
  const circuits = useCircuitsList(undefined, {
    query: { enabled: canReadCircuits && active, staleTime: 60_000 },
  });
  const circuitById = useMemo(
    () => new Map((circuits.data ?? []).map((c) => [c.id, c])),
    [circuits.data],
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

  // Groupes par gouvernorat, dans l'ordre de leur premier résultat (le plus pertinent d'abord)
  const groups = useMemo(() => {
    const byGovernorate = new Map<string, Result[]>();
    for (const result of results.data ?? []) {
      const list = byGovernorate.get(result.governorateId);
      if (list) list.push(result);
      else byGovernorate.set(result.governorateId, [result]);
    }
    return [...byGovernorate].map(([id, items]) => ({
      id,
      governorate: governorateById.get(id),
      items,
    }));
  }, [results.data, governorateById]);

  const columns = useMemo<DataColumn<Result>[]>(
    () => [
      {
        id: 'name',
        header: t('delegations.columns.name'),
        // Largeurs fixes : les colonnes restent alignées d'un gouvernorat à l'autre
        className: 'w-[40%]',
        cell: (result) => <span className="font-semibold">{result.name}</span>,
      },
      {
        id: 'circuit',
        header: t('delegations.columns.circuit'),
        className: 'w-[30%]',
        cell: (result) => (
          <DelegationCircuit
            circuitId={result.defaultCircuitId}
            circuit={result.defaultCircuitId ? circuitById.get(result.defaultCircuitId) : undefined}
            canRead={canReadCircuits}
          />
        ),
      },
      {
        id: 'branch',
        header: t('delegations.columns.branch'),
        className: 'w-[30%]',
        cell: (result) =>
          branchOf(result.branchId)?.name ?? <span className="text-muted-foreground">—</span>,
      },
    ],
    [t, branchOf, circuitById, canReadCircuits],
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
      <div className="relative">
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
      {search.trim().length > 0 && search.trim().length < MIN_QUERY && (
        <p className="text-xs text-muted-foreground">
          {t('delegations.minQuery', { count: MIN_QUERY })}
        </p>
      )}
      {active &&
        (results.data && results.data.length > 0 ? (
          <div className="space-y-5">
            {groups.map(({ id, governorate, items }) => (
              <section key={id} aria-labelledby={`delegation-group-${id}`} className="space-y-2">
                <h3
                  id={`delegation-group-${id}`}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold"
                >
                  {governorate?.name ?? '—'}
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {t('delegations.count', { count: items.length })}
                  </span>
                </h3>
                <DataTable
                  caption={t('delegations.groupCaption', {
                    query: url.q,
                    governorate: governorate?.name ?? '',
                  })}
                  columns={columns}
                  data={items}
                  empty={null}
                  rowKey={(result) => result.id}
                  rowHref={hrefOf}
                  rowLabel={(result) => t('delegations.open', { name: result.name })}
                  mobileCard={(result) => (
                    <Link
                      to={hrefOf(result) ?? '#'}
                      aria-label={t('delegations.open', { name: result.name })}
                      className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{result.name}</span>
                        <span className="block text-sm text-muted-foreground">
                          {[
                            result.defaultCircuitId &&
                              circuitById.get(result.defaultCircuitId)?.code,
                            branchText(result),
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </span>
                      </span>
                      <ChevronRightIcon
                        className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                        aria-hidden
                      />
                    </Link>
                  )}
                />
              </section>
            ))}
          </div>
        ) : (
          <DataTable
            caption={t('delegations.resultsCaption', { query: url.q })}
            columns={columns}
            data={results.data}
            rowKey={(result) => result.id}
            isLoading={results.isPending}
            error={results.error}
            onRetry={() => void results.refetch()}
            mobileCard={() => null}
            empty={
              <EmptyState
                icon={MapIcon}
                title={t('ui:noResultsFor', { query: url.q })}
                description={t('delegations.noResultsHelp')}
              />
            }
          />
        ))}
    </section>
  );
}
