import { useAdminRolesList, useAdminUsersListInfinite, type AdminUser } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Spinner } from '@droppex/ui/components/spinner';
import { ChevronRightIcon, PlusIcon, SearchIcon, UsersIcon, XIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { MfaStatus } from '@/shared/components/mfa-status';
import { PageHeader } from '@/shared/components/page-header';
import { RelativeTime } from '@/shared/components/relative-time';
import { ScopeSummary } from '@/shared/components/scope-summary';
import { EmptyState } from '@/shared/components/states';
import { formatPhone } from '@/shared/format';
import { toScopeShape } from '@/shared/scope-shape';
import { useActiveBranch } from '@/shared/hooks/use-branches';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { AudiencePill, UserStatusPill } from './user-pills';

const ANY = 'all';
const FILTERS = ['q', 'status', 'audience', 'roleId', 'branchId'] as const;
const PAGE_SIZE = 50;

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
    setFilters({ q });
  }, [q, setFilters]);

  // Agence : celle de l'adresse, sinon l'agence active de l'en-tête (guide UI/UX §5.4)
  const branchId = filters.branchId || activeBranchId || ANY;
  const params = {
    limit: PAGE_SIZE,
    ...(filters.q.length > 0 && { q: filters.q }),
    ...(filters.status && { status: filters.status as AdminUser['status'] }),
    ...(filters.audience && { audience: filters.audience as AdminUser['audience'] }),
    ...(filters.roleId && { roleId: filters.roleId }),
    ...(branchId !== ANY && { branchId }),
  };
  const users = useAdminUsersListInfinite(params, {
    query: {
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    },
  });
  const rows = useMemo(() => users.data?.pages.flatMap((page) => page.items), [users.data]);
  const hasFilters = Boolean(
    filters.q || filters.status || filters.audience || filters.roleId || filters.branchId,
  );

  const columns = useMemo<DataColumn<AdminUser>[]>(
    () => [
      {
        id: 'name',
        header: t('users.columns.name'),
        cell: (user) => (
          <Link
            to={`/admin/users/${user.id}`}
            className="group block min-w-0 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="block truncate font-semibold text-foreground group-hover:underline">
              {user.displayName}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {user.email ?? <bdi dir="ltr">{formatPhone(user.phone)}</bdi>}
            </span>
          </Link>
        ),
      },
      {
        id: 'audience',
        header: t('users.columns.audience'),
        cell: (user) => <AudiencePill audience={user.audience} />,
        hideBelow: 'xl',
      },
      {
        id: 'roles',
        header: t('users.columns.roles'),
        cell: (user) => (
          <span className="line-clamp-2 text-sm">{user.roles.map((r) => r.name).join(', ')}</span>
        ),
      },
      {
        id: 'scope',
        header: t('users.columns.scope'),
        cell: (user) => <ScopeSummary scope={toScopeShape(user.scopes)} compact />,
        hideBelow: 'xl',
      },
      {
        id: 'mfa',
        header: t('users.columns.mfa'),
        cell: (user) => <MfaStatus required={user.mfaRequired} policy={user.mfaPolicy} />,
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
        hideBelow: 'md',
      },
      {
        id: 'open',
        header: <span className="sr-only">{t('ui:actions.open')}</span>,
        className: 'w-12 text-end',
        cell: (user) => (
          <Button asChild variant="ghost" size="icon-sm">
            <Link
              to={`/admin/users/${user.id}`}
              aria-label={t('users.open', { name: user.displayName })}
            >
              <ChevronRightIcon className="rtl:rotate-180" aria-hidden />
            </Link>
          </Button>
        ),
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

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-80">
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
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <FilterSelect
            label={t('users.filters.status')}
            value={filters.status || ANY}
            onChange={(value) => setFilters({ status: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('users.filters.allStatuses') },
              { value: 'ACTIVE', label: t('status.ACTIVE') },
              { value: 'DISABLED', label: t('status.DISABLED') },
            ]}
          />
          <FilterSelect
            label={t('users.filters.audience')}
            value={filters.audience || ANY}
            onChange={(value) => setFilters({ audience: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('users.filters.allAudiences') },
              { value: 'STAFF', label: t('audience.STAFF') },
              { value: 'DRIVER', label: t('audience.DRIVER') },
            ]}
          />
          <FilterSelect
            label={t('users.filters.role')}
            value={filters.roleId || ANY}
            onChange={(value) => setFilters({ roleId: value === ANY ? null : value })}
            options={[
              { value: ANY, label: t('users.filters.allRoles') },
              ...(roles.data ?? []).map((role) => ({ value: role.id, label: role.name })),
            ]}
          />
          {branchOptions.length > 1 && (
            <FilterSelect
              label={t('users.filters.branch')}
              value={branchId}
              onChange={(value) => setFilters({ branchId: value })}
              options={[
                ...(me.scope.global ? [{ value: ANY, label: t('users.filters.allBranches') }] : []),
                ...branchOptions.map((branch) => ({ value: branch.id, label: branch.name })),
              ]}
            />
          )}
          {hasFilters && (
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setFilters({ q: null, status: null, audience: null, roleId: null, branchId: null });
              }}
            >
              <XIcon aria-hidden />
              {t('ui:actions.clearFilters')}
            </Button>
          )}
        </div>
      </div>

      <DataTable
        caption={t('users.caption')}
        columns={columns}
        data={rows}
        rowKey={(user) => user.id}
        isLoading={users.isPending}
        error={users.error}
        onRetry={() => void users.refetch()}
        muted={(user) => user.status === 'DISABLED'}
        mobileCard={(user) => (
          <Link
            to={`/admin/users/${user.id}`}
            className="block space-y-2 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{user.displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {user.email ?? formatPhone(user.phone)}
                </span>
              </span>
              <UserStatusPill status={user.status} />
            </span>
            <span className="block text-sm text-muted-foreground">
              {user.roles.map((r) => r.name).join(', ')}
            </span>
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
                    setFilters({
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
          users.hasNextPage && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                onClick={() => void users.fetchNextPage()}
                disabled={users.isFetchingNextPage}
              >
                {users.isFetchingNextPage && <Spinner />}
                {users.isFetchingNextPage ? t('ui:loading') : t('ui:actions.showMore')}
              </Button>
            </div>
          )
        }
      />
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
