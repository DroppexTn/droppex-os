import type { Branch } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Building2Icon, ChevronRightIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { useBranches } from '@/shared/hooks/use-branches';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { BranchDialog } from './branch-dialog';
import { BranchKindPill, Coordinates } from './geo-display';

/** Hub et agences (`GET /branches`, lisible par tout utilisateur connecté). */
export function BranchesPage() {
  const { t } = useTranslation('geo');
  const navigate = useNavigate();
  const branches = useBranches();
  const canEdit = useCan(FEATURES.geoReferential, 'APPROVE');
  const [dialog, setDialog] = useState<{ branch?: Branch } | null>(null);

  const columns = useMemo<DataColumn<Branch>[]>(
    () => [
      {
        id: 'code',
        header: t('branches.columns.code'),
        cell: (branch) => <CodeText>{branch.code}</CodeText>,
      },
      {
        id: 'name',
        header: t('branches.columns.name'),
        cell: (branch) => (
          <Link
            to={`/geo/branches/${branch.id}`}
            className="font-semibold hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {branch.name}
          </Link>
        ),
      },
      {
        id: 'kind',
        header: t('branches.columns.kind'),
        cell: (branch) => <BranchKindPill kind={branch.kind} />,
      },
      {
        id: 'address',
        header: t('branches.columns.address'),
        cell: (branch) =>
          branch.address ? (
            <span className="line-clamp-2 text-sm">{branch.address}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
        hideBelow: 'xl',
      },
      {
        id: 'gps',
        header: t('coordinates.title'),
        cell: (branch) => <Coordinates lat={branch.lat} lng={branch.lng} />,
        hideBelow: 'xl',
      },
      {
        id: 'actions',
        header: <span className="sr-only">{t('ui:actions.actions')}</span>,
        className: 'w-24 text-end',
        cell: (branch) => (
          <span className="inline-flex gap-1">
            {canEdit && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setDialog({ branch })}
                aria-label={t('branches.edit.action', { name: branch.name })}
              >
                <PencilIcon aria-hidden />
              </Button>
            )}
            <Button asChild variant="ghost" size="icon-sm">
              <Link
                to={`/geo/branches/${branch.id}`}
                aria-label={t('branches.open', { name: branch.name })}
              >
                <ChevronRightIcon className="rtl:rotate-180" aria-hidden />
              </Link>
            </Button>
          </span>
        ),
      },
    ],
    [t, canEdit],
  );

  const createButton = canEdit && (
    <Button onClick={() => setDialog({})}>
      <PlusIcon aria-hidden />
      {t('branches.create')}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('branches.title')}
        documentTitle={t('branches.title')}
        description={t('branches.description')}
        breadcrumbs={[{ label: t('nav:groups.referential') }, { label: t('branches.title') }]}
        actions={createButton}
      />
      <DataTable
        caption={t('branches.caption')}
        columns={columns}
        data={branches.data}
        rowKey={(branch) => branch.id}
        rowHref={(branch) => `/geo/branches/${branch.id}`}
        isLoading={branches.isPending}
        error={branches.error}
        onRetry={() => void branches.refetch()}
        mobileCard={(branch) => (
          <Link
            to={`/geo/branches/${branch.id}`}
            className="block space-y-2 rounded-2xl border bg-card p-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{branch.name}</span>
                <CodeText className="text-xs text-muted-foreground">{branch.code}</CodeText>
              </span>
              <BranchKindPill kind={branch.kind} />
            </span>
            {branch.address && (
              <span className="block text-sm text-muted-foreground">{branch.address}</span>
            )}
          </Link>
        )}
        empty={
          <EmptyState
            icon={Building2Icon}
            title={t('branches.empty.title')}
            description={t('branches.empty.description')}
            action={createButton}
          />
        }
      />
      {canEdit && (
        <BranchDialog
          open={dialog !== null}
          branch={dialog?.branch}
          onClose={() => setDialog(null)}
          onCreated={(created) => void navigate(`/geo/branches/${created.id}`)}
        />
      )}
    </div>
  );
}
