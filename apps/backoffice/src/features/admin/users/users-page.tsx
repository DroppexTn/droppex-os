import { useAdminRolesList, useAdminUsersList, type AdminUser } from '@droppex/api-client';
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
import { PlusIcon, SearchIcon, UsersIcon, XIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { RelativeTime } from '@/shared/components/relative-time';
import { ScopeSummary } from '@/shared/components/scope-summary';
import { EmptyState } from '@/shared/components/states';
import { PaginatedList, TablePagination } from '@/shared/components/table-pagination';
import { toScopeShape } from '@/shared/scope-shape';
import { useActiveBranch } from '@/shared/hooks/use-branches';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { usePageResult, useUrlPagination } from '@/shared/hooks/use-url-pagination';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { UserIdentity, UserRolesSummary, UserStatusPill } from './user-pills';

const ANY = 'all';
const FILTERS = ['q', 'status', 'audience', 'roleId', 'branchId', 'page', 'pageSize'] as const;

/** Comptes du personnel et des livreurs (décision n° 50, `GET /admin/users`). */
export function UsersPage() {
  const { t } = useTranslation('access');
  const me = useMe();
  const canCreate = useCan(FEATURES.access, 'APPROVE');
  const [filters, setFilters] = useUrlState(FILTERS);
  const [search, setSearch] = useState(filters.q);
  const q = useDebouncedValue(search.trim(), 300);
  const { activeBranchId, options: branchOptions } = useActiveBranch(me);
  const roles = useAdminRolesList({ query: { staleTime: 60_000 } });

  // La recherche saisie passe dans l'adresse une fois la frappe terminée
  const lastQ = useRef(q);
  useEffect(() => {
    if (q === lastQ.current) return;
    lastQ.current = q;
    setFilters({ q, page: null });
  }, [q, setFilters]);

  // Agence : celle de l'adresse, sinon l'agence active de l'en-tête (guide UI/UX §5.4)
  const branchId = filters.branchId || activeBranchId || ANY;
  // Pages numérotées dans l'adresse (décision n° 96)
  const pagination = useUrlPagination(filters, setFilters);
  const params = {
    page: pagination.page,
    pageSize: pagination.pageSize,
    ...(filters.q.length > 0 && { q: filters.q }),
    ...(filters.status && { status: filters.status as AdminUser['status'] }),
    ...(filters.audience && { audience: filters.audience as AdminUser['audience'] }),
    ...(filters.roleId && { roleId: filters.roleId }),
    ...(branchId !== ANY && { branchId }),
  };
  // La page affichée reste à l'écran pendant que la suivante arrive (pas de squelette entre deux pages)
  const users = useAdminUsersList(params, { query: { placeholderData: keepPreviousData } });
  const result = usePageResult(pagination, users);
  // Tout changement de filtre revient à la première page
  const setFilter = (patch: Partial<Record<(typeof FILTERS)[number], string | null>>) =>
    setFilters({ ...patch, page: null });
  const hasFilters = Boolean(
    filters.q || filters.status || filters.audience || filters.roleId || filters.branchId,
  );

  const columns = useMemo<DataColumn<AdminUser>[]>(
    () => [
      {
        id: 'name',
        header: t('users.columns.name'),
        cell: (user) => (
          <UserIdentity
            name={user.displayName}
            email={user.email}
            phone={user.phone}
            audience={user.audience}
          />
        ),
      },
      {
        id: 'roles',
        header: t('users.columns.roles'),
        cell: (user) => <UserRolesSummary roles={user.roles} interactive />,
      },
      {
        id: 'scope',
        header: t('users.columns.scope'),
        cell: (user) => <ScopeSummary scope={toScopeShape(user.scopes)} compact />,
        hideBelow: 'xl',
      },
      {
        id: 'status',
        header: t('users.columns.status'),
        cell: (user) => <UserStatusPill status={user.status} />,
      },
      {
        id: 'lastLogin',
        header: t('users.columns.lastLogin'),
        cell: (user) =>
          user.lastLoginAt ? (
            <RelativeTime value={user.lastLoginAt} />
          ) : (
            <span className="text-muted-foreground">{t('users.neverLoggedIn')}</span>
          ),
        hideBelow: 'xl',
      },
    ],
    [t],
  );

  const createButton = canCreate && (
    <Button asChild>
      <Link to="/admin/users/new">
        <PlusIcon aria-hidden />
        {t('users.create')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('users.title')}
        documentTitle={t('users.title')}
        description={t('users.description')}
        breadcrumbs={[{ label: t('nav:groups.access') }, { label: t('users.title') }]}
        actions={createButton}
      />

      {/* Une seule rangée qui passe à la ligne : recherche, filtres, puis « Effacer » à leur suite */}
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
            placeholder={t('users.searchPlaceholder')}
            aria-label={t('users.search')}
            className="ps-9"
            maxLength={100}
          />
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:contents">
          <FilterSelect
            label={t('users.filters.status')}
            value={filters.status || ANY}
            onChange={(value) => setFilter({ status: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('users.filters.allStatuses') },
              { value: 'ACTIVE', label: t('status.ACTIVE') },
              { value: 'DISABLED', label: t('status.DISABLED') },
            ]}
          />
          <FilterSelect
            label={t('users.filters.audience')}
            value={filters.audience || ANY}
            onChange={(value) => setFilter({ audience: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('users.filters.allAudiences') },
              { value: 'STAFF', label: t('audience.STAFF') },
              { value: 'DRIVER', label: t('audience.DRIVER') },
            ]}
          />
          <FilterSelect
            label={t('users.filters.role')}
            value={filters.roleId || ANY}
            onChange={(value) => setFilter({ roleId: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('users.filters.allRoles') },
              ...(roles.data ?? []).map((role) => ({ value: role.id, label: role.name })),
            ]}
          />
          {branchOptions.length > 1 && (
            <FilterSelect
              label={t('users.filters.branch')}
              value={branchId}
              onChange={(value) => setFilter({ branchId: value })}
              options={[
                ...(me.scope.global ? [{ value: ANY, label: t('users.filters.allBranches') }] : []),
                ...branchOptions.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          )}
          {hasFilters && (
            <Button
              variant="ghost"
              className="col-span-2 text-muted-foreground hover:text-foreground sm:col-auto"
              onClick={() => {
                setSearch('');
                setFilter({ q: null, status: null, audience: null, roleId: null, branchId: null });
              }}
            >
              <XIcon aria-hidden />
              {t('ui:actions.clearFilters')}
            </Button>
          )}
        </div>
      </div>

      <PaginatedList listRef={pagination.listRef} label={t('users.caption')} busy={result.busy}>
        <DataTable
          caption={t('users.caption')}
          columns={columns}
          data={users.data?.items}
          rowKey={(user) => user.id}
          rowHref={(user) => `/admin/users/${user.id}`}
          rowLabel={(user) => t('users.open', { name: user.displayName })}
          isLoading={users.isPending || result.settling}
          error={users.error}
          onRetry={() => void users.refetch()}
          muted={(user) => user.status === 'DISABLED'}
          mobileCard={(user) => (
            <Link
              to={`/admin/users/${user.id}`}
              className="block space-y-2 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex items-start justify-between gap-2">
                <UserIdentity
                  name={user.displayName}
                  email={user.email}
                  phone={user.phone}
                  audience={user.audience}
                />
                <UserStatusPill status={user.status} />
              </span>
              <UserRolesSummary roles={user.roles} />
            </Link>
          )}
          empty={
            hasFilters ? (
              <EmptyState
                icon={SearchIcon}
                title={filters.q ? t('ui:noResultsFor', { query: filters.q }) : t('ui:noResults')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setFilter({
                        q: null,
                        status: null,
                        audience: null,
                        roleId: null,
                        branchId: null,
                      });
                    }}
                  >
                    {t('ui:actions.clearFilters')}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={UsersIcon}
                title={t('users.empty.title')}
                description={t('users.empty.description')}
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
              itemLabel={(count) => t('users.pagination.items', { count })}
            />
          }
        />
      </PaginatedList>
    </div>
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
      <SelectTrigger aria-label={label} className="w-full sm:w-auto sm:min-w-40">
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
