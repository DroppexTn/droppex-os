import {
  circuitsDelete,
  circuitsSetDelegations,
  getCircuitsGetQueryKey,
  useCircuitsDelegations,
  useCircuitsGet,
  type Circuit,
  type CircuitDelegation,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { useQueryClient } from '@tanstack/react-query';
import {
  MapPinIcon,
  MapPinOffIcon,
  MapPinPlusIcon,
  PencilIcon,
  RouteOffIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { API_PATHS, invalidatePaths } from '@/shared/api/invalidate';
import { useMe } from '@/shared/auth/use-me';
import { ActionsMenu, LockedActionsButton } from '@/shared/components/actions-menu';
import { CodeText } from '@/shared/components/code-text';
import { ConfirmDialog } from '@/shared/components/confirm-dialog';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { DeleteCodeConfirm } from '@/shared/components/delete-code-confirm';
import { FormSection } from '@/shared/components/form-section';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { problemCode } from '@/shared/errors';
import { useActiveBranch, useBranchLookup } from '@/shared/hooks/use-branches';
import { useDeleteCode } from '@/shared/hooks/use-delete-code';
import { LockableButton } from '@/shared/permissions/guards';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { CircuitDelegationsDialog } from './circuit-delegations-dialog';
import { CircuitDialog } from './circuit-dialog';
import { CircuitZonePill, OpenDays } from './geo-display';

/**
 * Fiche d'un circuit (DS-08 §5.1, `ops.circuits`) : zone A/B/C qui porte le délai (DS-02 §2.1),
 * jours de passage et délégations desservies. Le circuit est le seul lien d'une délégation vers une
 * agence (décision n° 65).
 */
export function CircuitPage() {
  const { t } = useTranslation('geo');
  const { id = '' } = useParams();
  const circuit = useCircuitsGet(id);

  if (circuit.isPending) return <DetailSkeleton />;
  if (circuit.error) {
    const code = problemCode(circuit.error);
    if (code === 'NOT_FOUND' || code === 'VALIDATION_FAILED') {
      return (
        <EmptyState
          icon={RouteOffIcon}
          className="mt-6"
          title={t('circuits.notFound.title')}
          description={t('circuits.notFound.description')}
          action={
            <Button asChild variant="outline">
              <Link to="/circuits">{t('circuits.backToList')}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState error={circuit.error} onRetry={() => void circuit.refetch()} />;
  }
  return <CircuitDetail circuit={circuit.data} />;
}

function CircuitDetail({ circuit }: { circuit: Circuit }) {
  const { t } = useTranslation('geo');
  const me = useMe();
  const queryClient = useQueryClient();
  const canWrite = useCan(FEATURES.circuits, 'WRITE');
  const canDelete = useCan(FEATURES.circuits, 'APPROVE');
  const navigate = useNavigate();
  const deleteCode = useDeleteCode();
  const branchOf = useBranchLookup();
  const { options: branchOptions } = useActiveBranch(me);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const branch = branchOf(circuit.branchId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={circuit.name}
        documentTitle={`${circuit.code} · ${circuit.name}`}
        badges={
          <span className="flex flex-wrap items-center gap-2">
            <CodeText className="font-semibold">{circuit.code}</CodeText>
          </span>
        }
        breadcrumbs={[
          { label: t('nav:groups.referential') },
          { label: t('circuits.title'), to: '/circuits' },
          { label: circuit.code },
        ]}
        inlineActions
        actions={
          canWrite || canDelete ? (
            <ActionsMenu
              label={t('circuits.actions.menuLabel', { code: circuit.code })}
              name={`${circuit.code} · ${circuit.name}`}
              groups={[
                [
                  {
                    key: 'edit',
                    icon: PencilIcon,
                    label: t('circuits.actions.edit'),
                    hint: canWrite
                      ? t('circuits.actions.editHint')
                      : t('circuits.actions.editLocked'),
                    disabled: !canWrite,
                    onSelect: () => setEditing(true),
                  },
                ],
                [
                  {
                    key: 'delete',
                    icon: Trash2Icon,
                    label: t('circuits.actions.delete'),
                    hint: canDelete
                      ? t('circuits.actions.deleteHint')
                      : t('circuits.actions.deleteLocked'),
                    disabled: !canDelete,
                    destructive: true,
                    onSelect: () => {
                      deleteCode.reset();
                      setDeleting(true);
                    },
                  },
                ],
              ]}
            />
          ) : (
            <LockedActionsButton lockedReason={t('circuits.actions.editLocked')} />
          )
        }
      />
      <FormSection title={t('circuits.details')}>
        <dl className="grid gap-5 sm:grid-cols-2">
          <Detail label={t('circuits.columns.branch')}>
            {branch ? (
              <Link
                to={`/geo/branches/${branch.id}`}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {branch.name}
              </Link>
            ) : (
              '—'
            )}
          </Detail>
          <Detail label={t('circuits.columns.zone')}>
            <CircuitZonePill zone={circuit.zone} />
          </Detail>
          <Detail label={t('circuits.columns.openDays')}>
            {circuit.openDays.length > 0 ? (
              <OpenDays days={circuit.openDays} />
            ) : (
              <span className="text-muted-foreground">{t('circuits.noDays')}</span>
            )}
          </Detail>
          <Detail label={t('circuits.columns.delegations')}>
            {circuit.delegationCount > 0
              ? t('circuits.delegationsCount', { count: circuit.delegationCount })
              : t('circuits.noDelegations')}
          </Detail>
        </dl>
      </FormSection>
      <CircuitDelegations circuit={circuit} canWrite={canWrite} onAdd={() => setAdding(true)} />
      {canWrite && (
        <CircuitDialog
          open={editing}
          circuit={circuit}
          branches={branchOptions}
          onClose={() => setEditing(false)}
        />
      )}
      {canWrite && (
        <CircuitDelegationsDialog
          open={adding}
          circuit={circuit}
          onClose={() => setAdding(false)}
        />
      )}
      <ConfirmDialog
        open={deleting}
        onOpenChange={(open) => !open && setDeleting(false)}
        destructive
        icon={Trash2Icon}
        title={t('circuits.deleteDialog.title')}
        description={t('circuits.deleteDialog.description', {
          code: circuit.code,
          branch: branch?.name ?? '',
        })}
        confirmLabel={t('circuits.deleteDialog.confirm')}
        pendingLabel={t('circuits.deleteDialog.pending')}
        confirmDisabled={!deleteCode.matches}
        onReload={() => void invalidatePaths(queryClient, API_PATHS.circuits)}
        onConfirm={async () => {
          await circuitsDelete(circuit.id, { version: circuit.version });
          queryClient.removeQueries({ queryKey: getCircuitsGetQueryKey(circuit.id) });
          void invalidatePaths(
            queryClient,
            API_PATHS.circuits,
            API_PATHS.branches,
            API_PATHS.delegations,
          );
          toast.success(t('circuits.deleteDialog.deleted', { code: circuit.code }));
          void navigate('/circuits');
        }}
      >
        {circuit.delegationCount > 0 && (
          <p className="text-sm text-muted-foreground">
            {t('circuits.deleteDialog.detached', { count: circuit.delegationCount })}
          </p>
        )}
        <DeleteCodeConfirm
          code={deleteCode.code}
          typed={deleteCode.typed}
          onTypedChange={deleteCode.setTyped}
        />
      </ConfirmDialog>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1.5 text-sm">{children}</dd>
    </div>
  );
}

/** Délégations desservies ; un retrait est confirmé : la délégation perd son agence (décision n° 65) */
function CircuitDelegations({
  circuit,
  canWrite,
  onAdd,
}: {
  circuit: Circuit;
  canWrite: boolean;
  onAdd: () => void;
}) {
  const { t } = useTranslation('geo');
  const queryClient = useQueryClient();
  const delegations = useCircuitsDelegations(circuit.id, { query: { staleTime: 30_000 } });
  const [confirming, setConfirming] = useState<CircuitDelegation | null>(null);
  const editable = canWrite;

  const remove = async (delegation: CircuitDelegation) => {
    const current = delegations.data ?? [];
    await circuitsSetDelegations(circuit.id, {
      version: circuit.version,
      delegationIds: current.filter((d) => d.id !== delegation.id).map((d) => d.id),
    });
    await invalidatePaths(queryClient, API_PATHS.circuits, API_PATHS.delegations);
    toast.success(t('circuits.delegations.removed', { name: delegation.name }));
  };

  const columns: DataColumn<CircuitDelegation>[] = [
    {
      id: 'name',
      header: t('delegations.columns.name'),
      cell: (d) => <span className="font-semibold">{d.name}</span>,
    },
    {
      id: 'governorate',
      header: t('delegations.columns.governorate'),
      cell: (d) => (
        <Link
          to={`/geo/governorates/${d.governorateCode}?delegation=${d.id}`}
          className="underline-offset-4 hover:underline"
        >
          {d.governorateName}
        </Link>
      ),
    },
    ...(editable
      ? [
          {
            id: 'remove',
            header: <span className="sr-only">{t('circuits.delegations.removeShort')}</span>,
            className: 'w-28 text-end',
            cell: (d: CircuitDelegation) => (
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('circuits.delegations.remove', { name: d.name })}
                onClick={() => setConfirming(d)}
              >
                <XIcon aria-hidden />
                {t('circuits.delegations.removeShort')}
              </Button>
            ),
          },
        ]
      : []),
  ];

  const addButton = (
    <LockableButton
      className="max-md:h-11"
      lockedReason={canWrite ? null : t('circuits.delegations.locked')}
      onClick={onAdd}
    >
      {canWrite && <MapPinPlusIcon aria-hidden />}
      {t('circuits.delegations.add')}
    </LockableButton>
  );

  return (
    <FormSection
      title={
        <span className="inline-flex items-center gap-2">
          {t('circuits.delegations.title')}
          {delegations.data && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {delegations.data.length}
            </span>
          )}
        </span>
      }
      description={t('circuits.delegations.description')}
      aside={addButton}
    >
      <DataTable
        caption={t('circuits.delegations.caption', { code: circuit.code })}
        columns={columns}
        data={delegations.data}
        rowKey={(d) => d.id}
        isLoading={delegations.isPending}
        error={delegations.error}
        onRetry={() => void delegations.refetch()}
        mobileCard={(d) => (
          <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 shadow-xs">
            <span className="min-w-0">
              <span className="block font-semibold break-words">{d.name}</span>
              <span className="block text-sm text-muted-foreground">{d.governorateName}</span>
            </span>
            {editable && (
              <Button
                variant="outline"
                size="sm"
                className="max-md:h-11"
                aria-label={t('circuits.delegations.remove', { name: d.name })}
                onClick={() => setConfirming(d)}
              >
                <XIcon aria-hidden />
                {t('circuits.delegations.removeShort')}
              </Button>
            )}
          </div>
        )}
        empty={
          <EmptyState
            icon={MapPinIcon}
            title={t('circuits.delegations.empty.title')}
            description={t('circuits.delegations.empty.description')}
            action={editable && addButton}
          />
        }
      />
      {confirming && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirming(null)}
          destructive
          icon={MapPinOffIcon}
          title={t('circuits.delegations.removeDialog.title', { name: confirming.name })}
          description={t('circuits.delegations.removeDialog.description', {
            name: confirming.name,
            governorate: confirming.governorateName,
            code: circuit.code,
          })}
          confirmLabel={t('circuits.delegations.removeDialog.confirm')}
          pendingLabel={t('circuits.delegations.removeDialog.pending')}
          onReload={() => void invalidatePaths(queryClient, API_PATHS.circuits)}
          onConfirm={() => remove(confirming)}
        />
      )}
    </FormSection>
  );
}
