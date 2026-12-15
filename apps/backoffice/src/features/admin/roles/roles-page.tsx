import { useAdminRolesList, type Role } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { PlusIcon, ShieldCheckIcon, ShieldIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { ScopeKindPill } from '@/shared/components/scope-kind-pill';
import { EmptyState } from '@/shared/components/states';
import { PaginatedList, TablePagination } from '@/shared/components/table-pagination';
import { StatusPill } from '@/shared/components/status-pill';
import { useLocalPage, useUrlPagination } from '@/shared/hooks/use-url-pagination';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { AudiencePill } from '../users/user-pills';
import { RoleKindPill } from './role-kind-pill';
import { grantedCount } from './role-diff';

/** Rôles livrés et personnalisés (`GET /admin/roles`, décision n° 50). */
export function RolesPage() {
  const { t } = useTranslation('access');
  const canCreate = useCan(FEATURES.access, 'APPROVE');
  const roles = useAdminRolesList();
  // Pages numérotées dans l'adresse (décision n° 96), découpées dans le navigateur
  const [pageParams, setPageParams] = useUrlState(['page', 'pageSize'] as const);
  const pagination = useUrlPagination(pageParams, setPageParams);
  const result = useLocalPage(pagination, roles.data);

  const columns = useMemo<DataColumn<Role>[]>(
    () => [
      {
        id: 'name',
        header: t('roles.columns.name'),
        cell: (role) => (
          <span className="block min-w-0">
            <span className="block truncate font-semibold">{role.name}</span>
            {role.code && (
              <CodeText className="text-xs text-muted-foreground">{role.code}</CodeText>
            )}
          </span>
        ),
      },
      {
        id: 'kind',
        header: t('roles.columns.kind'),
        cell: (role) => <RoleKindPill system={role.isSystem} />,
      },
      {
        id: 'scopeKind',
        header: t('roles.columns.scopeKind'),
        cell: (role) => (role.scopeKind ? <ScopeKindPill kind={role.scopeKind} /> : null),
        hideBelow: 'xl',
      },
      {
        id: 'audience',
        header: t('roles.columns.audience'),
        cell: (role) => <AudiencePill audience={role.audience} />,
        hideBelow: 'xl',
      },
      {
        id: 'mfa',
        header: t('roles.columns.mfa'),
        cell: (role) =>
          role.mfaRequired ? (
            <StatusPill tone="success" icon={<ShieldCheckIcon aria-hidden />}>
              {t('roles.sensitive')}
            </StatusPill>
          ) : null,
        hideBelow: 'xl',
      },
      {
        id: 'rights',
        header: t('roles.columns.rights'),
        className: 'text-end tabular-nums',
        cell: (role) => grantedCount(role.permissions),
      },
      {
        id: 'holders',
        header: t('roles.columns.holders'),
        className: 'text-end tabular-nums',
        cell: (role) =>
          role.holders > 0 ? (
            <span className="font-medium">{role.holders}</span>
          ) : (
            <span className="text-muted-foreground">0</span>
          ),
      },
    ],
    [t],
  );

  const createButton = canCreate && (
    <Button asChild>
      <Link to="/admin/roles/new">
        <PlusIcon aria-hidden />
        {t('roles.create')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('roles.title')}
        documentTitle={t('roles.title')}
        description={t('roles.description')}
        breadcrumbs={[{ label: t('nav:groups.access') }, { label: t('roles.title') }]}
        actions={createButton}
      />
      <PaginatedList listRef={pagination.listRef} label={t('roles.caption')} busy={false}>
        <DataTable
          caption={t('roles.caption')}
          columns={columns}
          data={result.items ?? []}
          rowKey={(role) => role.id}
          rowHref={(role) => `/admin/roles/${role.id}`}
          rowLabel={(role) => t('roles.open', { name: role.name })}
          isLoading={roles.isPending || result.settling}
          footer={
            <TablePagination
              page={result.page}
              pageSize={pagination.pageSize}
              total={result.total}
              onPageChange={pagination.goToPage}
              onPageSizeChange={pagination.changePageSize}
              itemLabel={(count) => t('roles.pagination.items', { count })}
            />
          }
          error={roles.error}
          onRetry={() => void roles.refetch()}
          mobileCard={(role) => (
            <Link
              to={`/admin/roles/${role.id}`}
              className="block space-y-2 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0 truncate font-semibold">{role.name}</span>
                <RoleKindPill system={role.isSystem} />
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {role.scopeKind && <ScopeKindPill kind={role.scopeKind} />}
                <span className="text-sm text-muted-foreground">
                  {t('roles.summary', {
                    rights: grantedCount(role.permissions),
                    count: role.holders,
                  })}
                </span>
              </span>
            </Link>
          )}
          empty={
            <EmptyState
              icon={ShieldIcon}
              title={t('roles.empty.title')}
              description={t('roles.empty.description')}
              action={createButton}
            />
          }
        />
      </PaginatedList>
    </div>
  );
}
