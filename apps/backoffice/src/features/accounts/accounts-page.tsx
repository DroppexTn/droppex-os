import { useAccountsList, useAccountsSalesReps, type AccountSummary } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { keepPreviousData } from '@tanstack/react-query';
import { PlusIcon, SearchIcon, StoreIcon, XIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { PaginatedList, TablePagination } from '@/shared/components/table-pagination';
import { formatPhone } from '@/shared/format';
import { useActiveBranch, useBranchLookup } from '@/shared/hooks/use-branches';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { usePageResult, useUrlPagination } from '@/shared/hooks/use-url-pagination';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { AccountStatusPill, OfferPill } from './account-pills';

const ANY = 'all';
const NO_SALES_REP = 'none';
const FILTERS = ['q', 'status', 'offer', 'branchId', 'salesRepId', 'page', 'pageSize'] as const;

/** Comptes clients du périmètre, les plus récents d'abord (DS-07 §6.1, `GET /accounts`). */
export function AccountsPage() {
  const { t } = useTranslation('accounts');
  const me = useMe();
  const canCreate = useCan(FEATURES.accounts, 'WRITE');
  // Décision n° 93 : seul un utilisateur à Validation voit tous les portefeuilles
  const seesAllAccounts = useCan(FEATURES.accounts, 'APPROVE');
  const salesReps = useAccountsSalesReps({ query: { enabled: seesAllAccounts } });
  const [filters, setFilters] = useUrlState(FILTERS);
  const [search, setSearch] = useState(filters.q);
  const q = useDebouncedValue(search.trim(), 300);
  const { activeBranchId, options: branchOptions } = useActiveBranch(me);
  const branchOf = useBranchLookup();

  // La recherche saisie passe dans l'adresse une fois la frappe terminée
  const lastQ = useRef(q);
  useEffect(() => {
    if (q === lastQ.current) return;
    lastQ.current = q;
    setFilters({ q, page: null });
  }, [q, setFilters]);

  // Agence : celle de l'adresse, sinon l'agence active (guide UI/UX §5.4)
  const branchId = filters.branchId || activeBranchId || ANY;
  // Pages numérotées dans l'adresse (décision n° 96)
  const pagination = useUrlPagination(filters, setFilters);
  const params = {
    page: pagination.page,
    pageSize: pagination.pageSize,
    ...(filters.q.length > 0 && { q: filters.q }),
    ...(filters.status && { status: filters.status as AccountSummary['status'] }),
    ...(filters.offer && { offer: filters.offer as AccountSummary['offer'] }),
    ...(branchId !== ANY && { branchId }),
    ...(seesAllAccounts && filters.salesRepId && { salesRepId: filters.salesRepId }),
  };
  // La page affichée reste à l'écran pendant que la suivante arrive (pas de squelette entre deux pages)
  const accounts = useAccountsList(params, { query: { placeholderData: keepPreviousData } });
  const result = usePageResult(pagination, accounts);
  // Tout changement de filtre revient à la première page
  const setFilter = (patch: Partial<Record<(typeof FILTERS)[number], string | null>>) =>
    setFilters({ ...patch, page: null });
  const hasFilters = Boolean(
    filters.q || filters.status || filters.offer || filters.branchId || filters.salesRepId,
  );
  const clearFilters = () => {
    setSearch('');
    setFilters({
      q: null,
      status: null,
      offer: null,
      branchId: null,
      salesRepId: null,
      page: null,
    });
  };

  const columns = useMemo<DataColumn<AccountSummary>[]>(
    () => [
      {
        id: 'name',
        header: t('columns.name'),
        cell: (account) => <AccountIdentity account={account} />,
      },
      {
        id: 'offer',
        header: t('columns.offer'),
        cell: (account) => <OfferPill offer={account.offer} />,
      },
      {
        id: 'branch',
        header: t('columns.branch'),
        cell: (account) => branchOf(account.branchId)?.name ?? '—',
      },
      // Décision n° 93 : un Commercial ne voit que ses comptes, la colonne ne lui apprendrait rien
      ...(seesAllAccounts
        ? [
            {
              id: 'salesRep',
              header: t('columns.salesRep'),
              cell: (account) =>
                account.salesRep ? (
                  <span className="block truncate">{account.salesRep.name ?? '—'}</span>
                ) : (
                  <span className="text-muted-foreground">{t('filters.noSalesRep')}</span>
                ),
              hideBelow: 'xl',
            } satisfies DataColumn<AccountSummary>,
          ]
        : []),
      {
        id: 'phone',
        header: t('columns.phone'),
        cell: (account) => (
          <span dir="ltr" className="whitespace-nowrap tabular-nums">
            {formatPhone(account.phone1)}
          </span>
        ),
        hideBelow: 'xl',
      },
      {
        id: 'status',
        header: t('columns.status'),
        cell: (account) => <AccountStatusPill status={account.status} />,
      },
    ],
    [t, branchOf, seesAllAccounts],
  );

  const createButton = canCreate && (
    <Button asChild>
      <Link to="/accounts/new">
        <PlusIcon aria-hidden />
        {t('create')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        documentTitle={t('title')}
        description={t('description')}
        breadcrumbs={[{ label: t('nav:groups.commercial') }, { label: t('title') }]}
        actions={createButton}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64 lg:w-72">
          <SearchIcon
            className="pointer-events-none absolute start-3 top-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('search')}
            className="ps-9"
            maxLength={100}
          />
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:contents">
          <FilterSelect
            label={t('filters.status')}
            value={filters.status || ANY}
            onChange={(value) => setFilter({ status: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('filters.allStatuses') },
              { value: 'ACTIVE', label: t('status.ACTIVE') },
              { value: 'DISABLED', label: t('status.DISABLED') },
            ]}
          />
          <FilterSelect
            label={t('filters.offer')}
            value={filters.offer || ANY}
            onChange={(value) => setFilter({ offer: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('filters.allOffers') },
              { value: 'LITE', label: t('offer.LITE') },
              { value: 'PRO', label: t('offer.PRO') },
            ]}
          />
          {branchOptions.length > 1 && (
            <FilterSelect
              label={t('filters.branch')}
              value={branchId}
              onChange={(value) => setFilter({ branchId: value })}
              options={[
                ...(me.scope.global ? [{ value: ANY, label: t('filters.allBranches') }] : []),
                ...branchOptions.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          )}
          {seesAllAccounts && (
            <FilterSelect
              label={t('filters.salesRep')}
              value={filters.salesRepId || ANY}
              onChange={(value) => setFilter({ salesRepId: value === ANY ? null : value })}
              options={[
                { value: ANY, label: t('filters.allSalesReps') },
                { value: NO_SALES_REP, label: t('filters.noSalesRep') },
                ...(salesReps.data ?? []).map((rep) => ({ value: rep.id, label: rep.name })),
              ]}
            />
          )}
          {hasFilters && (
            <Button
              variant="ghost"
              className="col-span-2 text-muted-foreground hover:text-foreground sm:col-auto"
              onClick={clearFilters}
            >
              <XIcon aria-hidden />
              {t('ui:actions.clearFilters')}
            </Button>
          )}
        </div>
      </div>

      <PaginatedList listRef={pagination.listRef} label={t('caption')} busy={result.busy}>
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={accounts.data?.items}
          rowKey={(account) => account.id}
          rowHref={(account) => `/accounts/${account.id}`}
          rowLabel={(account) => t('open', { name: account.businessName })}
          isLoading={accounts.isPending || result.settling}
          error={accounts.error}
          onRetry={() => void accounts.refetch()}
          muted={(account) => account.status === 'DISABLED'}
          mobileCard={(account) => (
            <Link
              to={`/accounts/${account.id}`}
              aria-label={t('open', { name: account.businessName })}
              className="block space-y-2 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex items-start justify-between gap-2">
                <AccountIdentity account={account} />
                <AccountStatusPill status={account.status} />
              </span>
              <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <OfferPill offer={account.offer} />
                <span>{branchOf(account.branchId)?.name}</span>
                <span dir="ltr" className="tabular-nums">
                  {formatPhone(account.phone1)}
                </span>
              </span>
              {seesAllAccounts && account.salesRep?.name && (
                <span className="block truncate text-sm text-muted-foreground">
                  {t('salesRepLine', { name: account.salesRep.name })}
                </span>
              )}
            </Link>
          )}
          empty={
            hasFilters ? (
              <EmptyState
                icon={SearchIcon}
                title={filters.q ? t('ui:noResultsFor', { query: filters.q }) : t('ui:noResults')}
                action={
                  <Button variant="outline" onClick={clearFilters}>
                    {t('ui:actions.clearFilters')}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={StoreIcon}
                title={t('empty.title')}
                description={t('empty.description')}
                action={createButton}
              />
            )
          }
          footer={
            <TablePagination
              page={result.page}
              pageSize={pagination.pageSize}
              total={result.total}
              onPageChange={pagination.goToPage}
              onPageSizeChange={pagination.changePageSize}
              itemLabel={(count) => t('pagination.items', { count })}
            />
          }
        />
      </PaginatedList>
    </div>
  );
}

/** Nom commercial, puis propriétaire et e-mail */
function AccountIdentity({ account }: { account: AccountSummary }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate font-medium">{account.businessName}</span>
      <span className="block truncate text-xs text-muted-foreground">
        {account.ownerName} · {account.email}
      </span>
    </span>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full sm:w-auto sm:min-w-40 max-md:h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
