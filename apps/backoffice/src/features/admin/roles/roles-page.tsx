import { useAdminRolesList, type Role } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { ChevronRightIcon, LockIcon, PlusIcon, ShieldCheckIcon, ShieldIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { StatusPill } from '@/shared/components/status-pill';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { AudiencePill } from '../users/user-pills';
import { grantedCount } from './role-diff';

/** Rôles livrés et personnalisés (`GET /admin/roles`, décision n° 50). */
export function RolesPage() {
  const { t } = useTranslation('access');
  const canCreate = useCan(FEATURES.access, 'APPROVE');
  const roles = useAdminRolesList();

  const columns = useMemo<DataColumn<Role>[]>(
    () => [
      {
        id: 'name',
        header: t('roles.columns.name'),
        cell: (role) => (
          <Link
            to={`/admin/roles/${role.id}`}
            className="group block min-w-0 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="block truncate font-semibold group-hover:underline">{role.name}</span>
            {role.code && (
              <CodeText className="text-xs text-muted-foreground">{role.code}</CodeText>
            )}
          </Link>
        ),
      },
      {
        id: 'kind',
        header: t('roles.columns.kind'),
        cell: (role) =>
          role.isSystem ? (
            <StatusPill tone="neutral" icon={<LockIcon aria-hidden />}>
              {t('roles.system')}
            </StatusPill>
          ) : (
            <StatusPill tone="brand">{t('roles.custom')}</StatusPill>
          ),
        hideBelow: 'md',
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
              {t('roles.mfaRequired')}
            </StatusPill>
          ) : (
            <span className="text-sm text-muted-foreground">{t('roles.mfaOptional')}</span>
          ),
        hideBelow: 'xl',
      },
      {
        id: 'rights',
        header: t('roles.columns.rights'),
        className: 'text-end tabular-nums',
        cell: (role) => grantedCount(role.permissions),
        hideBelow: 'md',
      },
      {
        id: 'holders',
        header: t('roles.columns.holders'),
        className: 'text-end tabular-nums',
        cell: (role) =>
          role.holders > 0 ? (
            <Link
              to={`/admin/users?roleId=${role.id}`}
              className="font-medium text-brand-700 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-brand-300"
              aria-label={t('roles.holdersLink', { count: role.holders, name: role.name })}
            >
              {role.holders}
            </Link>
          ) : (
            <span className="text-muted-foreground">0</span>
          ),
      },
      {
        id: 'open',
        header: <span className="sr-only">{t('ui:actions.open')}</span>,
        className: 'w-12 text-end',
        cell: (role) => (
          <Button asChild variant="ghost" size="icon-sm">
            <Link to={`/admin/roles/${role.id}`} aria-label={t('roles.open', { name: role.name })}>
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
      <DataTable
        caption={t('roles.caption')}
        columns={columns}
        data={roles.data ?? []}
        rowKey={(role) => role.id}
        isLoading={roles.isPending}
        error={roles.error}
        onRetry={() => void roles.refetch()}
        mobileCard={(role) => (
          <Link
            to={`/admin/roles/${role.id}`}
            className="block space-y-2 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0 truncate font-semibold">{role.name}</span>
              {role.isSystem && (
                <StatusPill tone="neutral" icon={<LockIcon aria-hidden />}>
                  {t('roles.system')}
                </StatusPill>
              )}
            </span>
            <span className="block text-sm text-muted-foreground">
              {t('roles.summary', { rights: grantedCount(role.permissions), count: role.holders })}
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
    </div>
  );
}
