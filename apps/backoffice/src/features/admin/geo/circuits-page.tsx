import { circuitsArchive, useCircuitsList, type Circuit } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Label } from '@droppex/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { Switch } from '@droppex/ui/components/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@droppex/ui/components/tooltip';
import { useQueryClient } from '@tanstack/react-query';
import { ArchiveIcon, PencilIcon, PlusIcon, RouteIcon, SearchIcon } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { useMe } from '@/shared/auth/use-me';
import { CodeText } from '@/shared/components/code-text';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { useActiveBranch, useBranchLookup } from '@/shared/hooks/use-branches';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { CircuitDialog } from './circuit-dialog';
import { ArchivedPill, CircuitZonePill, OpenDays } from './geo-display';

const ANY = 'all';

/**
 * Matrice des circuits d'une agence (DS-08 §5.1, `ops.circuits`, décision n° 38) : création et
 * modification (Édition), archivage (Validation).
 */
export function CircuitsPage() {
  const { t } = useTranslation('geo');
  const me = useMe();
  const queryClient = useQueryClient();
  const archivedId = useId();
  const canWrite = useCan(FEATURES.circuits, 'WRITE');
  const canArchive = useCan(FEATURES.circuits, 'APPROVE');
  const [filters, setFilters] = useUrlState(['branchId', 'archived'] as const);
  const { activeBranchId, options: branchOptions } = useActiveBranch(me);
  const branchOf = useBranchLookup();
  const [dialog, setDialog] = useState<{ circuit?: Circuit } | null>(null);
  const [archiving, setArchiving] = useState<Circuit | null>(null);

  // Agence : celle de l'adresse, sinon l'agence active de l'en-tête (guide UI/UX §5.4)
  const branchId = filters.branchId || activeBranchId || ANY;
  const showArchived = filters.archived === '1';
  const circuits = useCircuitsList(
    {
      ...(branchId !== ANY && { branchId }),
      ...(showArchived && { includeArchived: 'true' as const }),
    },
    { query: { staleTime: 30_000 } },
  );

  const columns = useMemo<DataColumn<Circuit>[]>(
    () => [
      {
        id: 'code',
        header: t('circuits.columns.code'),
        cell: (circuit) => (
          <span className="inline-flex flex-wrap items-center gap-2">
            <CodeText className="font-semibold">{circuit.code}</CodeText>
            {circuit.archivedAt && <ArchivedPill />}
          </span>
        ),
      },
      { id: 'name', header: t('circuits.columns.name'), cell: (circuit) => circuit.name },
      {
        id: 'branch',
        header: t('circuits.columns.branch'),
        cell: (circuit) => branchOf(circuit.branchId)?.name ?? '—',
        hideBelow: 'xl',
      },
      {
        id: 'zone',
        header: t('circuits.columns.zone'),
        cell: (circuit) => <CircuitZonePill zone={circuit.zone} />,
      },
      {
        id: 'days',
        header: t('circuits.columns.openDays'),
        cell: (circuit) => <OpenDays days={circuit.openDays} />,
      },
      {
        id: 'actions',
        header: <span className="sr-only">{t('ui:actions.actions')}</span>,
        className: 'w-24 text-end',
        cell: (circuit) =>
          circuit.archivedAt ? null : (
            <span className="inline-flex gap-1">
              {canWrite && (
                <IconAction
                  label={t('circuits.edit.action', { code: circuit.code })}
                  onClick={() => setDialog({ circuit })}
                >
                  <PencilIcon aria-hidden />
                </IconAction>
              )}
              {canArchive && (
                <IconAction
                  label={t('circuits.archive.action', { code: circuit.code })}
                  onClick={() => setArchiving(circuit)}
                >
                  <ArchiveIcon aria-hidden />
                </IconAction>
              )}
            </span>
          ),
      },
    ],
    [t, canWrite, canArchive, branchOf],
  );

  const createButton = canWrite && branchOptions.length > 0 && (
    <Button onClick={() => setDialog({})}>
      <PlusIcon aria-hidden />
      {t('circuits.create')}
    </Button>
  );
  const branchLabel = branchId === ANY ? null : branchOf(branchId)?.name;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('circuits.title')}
        documentTitle={t('circuits.title')}
        description={t('circuits.description')}
        breadcrumbs={[{ label: t('nav:groups.referential') }, { label: t('circuits.title') }]}
        actions={createButton}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {branchOptions.length > 1 && (
          <Select value={branchId} onValueChange={(value) => setFilters({ branchId: value })}>
            <SelectTrigger className="w-full sm:w-64" aria-label={t('circuits.filters.branch')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {me.scope.global && (
                <SelectItem value={ANY}>{t('circuits.filters.allBranches')}</SelectItem>
              )}
              {branchOptions.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex items-center gap-2">
          <Switch
            id={archivedId}
            checked={showArchived}
            onCheckedChange={(checked) => setFilters({ archived: checked ? '1' : null })}
          />
          <Label htmlFor={archivedId} className="text-sm font-normal">
            {t('circuits.filters.showArchived')}
          </Label>
        </div>
      </div>
      <DataTable
        caption={
          branchLabel ? t('circuits.captionBranch', { name: branchLabel }) : t('circuits.caption')
        }
        columns={columns}
        data={circuits.data}
        rowKey={(circuit) => circuit.id}
        isLoading={circuits.isPending}
        error={circuits.error}
        onRetry={() => void circuits.refetch()}
        muted={(circuit) => circuit.archivedAt !== null}
        mobileCard={(circuit) => (
          <div className="space-y-2 rounded-2xl border bg-card p-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <CodeText className="font-semibold">{circuit.code}</CodeText>
                <span className="block truncate text-sm text-muted-foreground">{circuit.name}</span>
              </span>
              {circuit.archivedAt ? <ArchivedPill /> : <CircuitZonePill zone={circuit.zone} />}
            </div>
            <OpenDays days={circuit.openDays} />
            {!circuit.archivedAt && (canWrite || canArchive) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {canWrite && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-md:h-11"
                    aria-label={t('circuits.edit.action', { code: circuit.code })}
                    onClick={() => setDialog({ circuit })}
                  >
                    <PencilIcon aria-hidden />
                    {t('ui:actions.edit')}
                  </Button>
                )}
                {canArchive && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-md:h-11"
                    aria-label={t('circuits.archive.action', { code: circuit.code })}
                    onClick={() => setArchiving(circuit)}
                  >
                    <ArchiveIcon aria-hidden />
                    {t('circuits.archive.short')}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        empty={
          showArchived || branchId !== ANY ? (
            <EmptyState
              icon={SearchIcon}
              title={
                branchLabel
                  ? t('circuits.empty.branch', { name: branchLabel })
                  : t('circuits.empty.title')
              }
              description={t('circuits.empty.description')}
              action={createButton}
            />
          ) : (
            <EmptyState
              icon={RouteIcon}
              title={t('circuits.empty.title')}
              description={t('circuits.empty.description')}
              action={createButton}
            />
          )
        }
      />
      {canWrite && (
        <CircuitDialog
          open={dialog !== null}
          circuit={dialog?.circuit}
          branches={branchOptions}
          defaultBranchId={branchId === ANY ? null : branchId}
          onClose={() => setDialog(null)}
        />
      )}
      {archiving && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setArchiving(null)}
          destructive
          icon={ArchiveIcon}
          title={t('circuits.archive.title')}
          description={t('circuits.archive.description', {
            code: archiving.code,
            branch: branchOf(archiving.branchId)?.name ?? '',
          })}
          confirmLabel={t('circuits.archive.short')}
          pendingLabel={t('circuits.archive.pending')}
          onReload={() => void invalidatePaths(queryClient, API_PATHS.circuits)}
          onConfirm={async () => {
            await circuitsArchive(archiving.id, { version: archiving.version });
            await invalidatePaths(queryClient, API_PATHS.circuits, API_PATHS.delegations);
            toast.success(t('circuits.archive.done', { code: archiving.code }));
          }}
        />
      )}
    </div>
  );
}

function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
