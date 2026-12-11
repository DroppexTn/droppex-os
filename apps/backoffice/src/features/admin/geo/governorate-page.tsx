import {
  useCircuitsList,
  useGeoDelegationsOf,
  useGeoGovernorates,
  type Delegation,
  type Governorate,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import {
  MapIcon,
  MapPinIcon,
  MapPinOffIcon,
  PencilIcon,
  RouteOffIcon,
  SearchIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Hint } from '@/shared/components/hint';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { StatusPill } from '@/shared/components/status-pill';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { LockableButton } from '@/shared/permissions/guards';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { DelegationDialog } from './delegation-dialog';
import { GovernorateDialog } from './governorate-dialog';
import { CircuitZonePill, Coordinates } from './geo-display';

/**
 * Délégations d'un gouvernorat (`GET /geo/governorates/{code}/delegations`) et leur circuit, seul
 * lien vers l'agence et porteur du délai par sa zone (décision n° 65).
 */
export function GovernoratePage() {
  const { t } = useTranslation('geo');
  const { code = '' } = useParams();
  const governorates = useGeoGovernorates({ query: { staleTime: 10 * 60_000 } });
  const governorate = governorates.data?.find((g) => g.code === code);

  if (governorates.isPending) return <DetailSkeleton />;
  if (governorates.error) {
    return <ErrorState error={governorates.error} onRetry={() => void governorates.refetch()} />;
  }
  if (!governorate) {
    return (
      <EmptyState
        icon={MapPinOffIcon}
        className="mt-6"
        title={t('governorates.notFound.title')}
        description={t('governorates.notFound.description')}
        action={
          <Button asChild variant="outline">
            <Link to="/geo/governorates">{t('governorates.backToList')}</Link>
          </Button>
        }
      />
    );
  }
  return <Delegations governorate={governorate} />;
}

function Delegations({ governorate }: { governorate: Governorate }) {
  const { code, name } = governorate;
  const { t } = useTranslation('geo');
  const delegations = useGeoDelegationsOf(code, { query: { staleTime: 60_000 } });
  const canEdit = useCan(FEATURES.geoReferential, 'APPROVE');
  const canReadCircuits = useCan(FEATURES.circuits, 'READ');
  const circuits = useCircuitsList(undefined, {
    query: { enabled: canReadCircuits, staleTime: 60_000 },
  });
  const branchOf = useBranchLookup();
  const [{ delegation: highlighted }] = useUrlState(['delegation'] as const);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<Delegation | null>(null);
  const [renaming, setRenaming] = useState(false);

  const circuitById = useMemo(
    () => new Map((circuits.data ?? []).map((c) => [c.id, c])),
    [circuits.data],
  );
  const rows = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase();
    return (delegations.data ?? []).filter(
      (d) => !needle || d.name.toLocaleLowerCase().includes(needle),
    );
  }, [delegations.data, filter]);
  const withoutCircuit = (delegations.data ?? []).filter((d) => !d.defaultCircuitId).length;

  // Délégation choisie depuis la recherche : amenée à l'écran
  useEffect(() => {
    if (highlighted && delegations.data) {
      document.getElementById(`delegation-${highlighted}`)?.scrollIntoView({ block: 'center' });
    }
  }, [highlighted, delegations.data]);

  const circuitCell = useCallback(
    (delegation: Delegation) => {
      if (!delegation.defaultCircuitId) {
        return (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <RouteOffIcon className="size-3.5" aria-hidden />
            {t('delegations.noCircuit')}
          </span>
        );
      }
      if (!canReadCircuits) {
        return (
          <Hint label={t('delegations.circuitHidden')}>
            <span className="cursor-default text-muted-foreground">
              {t('delegations.circuitSet')}
            </span>
          </Hint>
        );
      }
      const circuit = circuitById.get(delegation.defaultCircuitId);
      if (!circuit) {
        return <span className="text-muted-foreground">{t('delegations.unlistedCircuit')}</span>;
      }
      return (
        <span className="inline-flex flex-wrap items-center gap-2">
          <Link
            to={`/circuits/${circuit.id}`}
            className="rounded-sm font-mono text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={t('circuits.open', { code: circuit.code })}
          >
            {circuit.code}
          </Link>
          <CircuitZonePill zone={circuit.zone} />
        </span>
      );
    },
    [t, canReadCircuits, circuitById],
  );

  const branchCell = useCallback(
    (delegation: Delegation) =>
      branchOf(delegation.branchId)?.name ?? (
        <span className="text-muted-foreground">{t('delegations.noBranch')}</span>
      ),
    [t, branchOf],
  );

  const columns = useMemo<DataColumn<Delegation>[]>(() => {
    return [
      {
        id: 'name',
        header: t('delegations.columns.name'),
        cell: (delegation) => (
          <span
            id={`delegation-${delegation.id}`}
            className={cn(
              'font-semibold',
              delegation.id === highlighted &&
                'rounded-md bg-brand-50 px-1.5 py-0.5 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300',
            )}
          >
            {delegation.name}
          </span>
        ),
      },
      { id: 'circuit', header: t('delegations.columns.circuit'), cell: circuitCell },
      { id: 'branch', header: t('delegations.columns.branch'), cell: branchCell },
      {
        id: 'center',
        header: t('delegations.columns.center'),
        cell: (delegation) => <Coordinates lat={delegation.centerLat} lng={delegation.centerLng} />,
        hideBelow: 'xl',
      },
      ...(canEdit
        ? [
            {
              id: 'edit',
              header: <span className="sr-only">{t('ui:actions.edit')}</span>,
              className: 'w-12 text-end',
              cell: (delegation: Delegation) => (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setEditing(delegation)}
                  aria-label={t('delegations.edit.action', { name: delegation.name })}
                >
                  <PencilIcon aria-hidden />
                </Button>
              ),
            },
          ]
        : []),
    ];
  }, [t, canEdit, circuitCell, branchCell, highlighted]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={name}
        documentTitle={name}
        description={t('delegations.description')}
        badges={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <CodeText>{code}</CodeText>
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="size-3.5" aria-hidden />
              {t('delegations.count', { count: governorate.delegationCount })}
            </span>
            {withoutCircuit > 0 && (
              <StatusPill tone="warning" icon={<RouteOffIcon aria-hidden />}>
                {t('delegations.withoutCircuit', { count: withoutCircuit })}
              </StatusPill>
            )}
          </span>
        }
        actions={
          <LockableButton
            variant="outline"
            className="max-md:h-11"
            lockedReason={canEdit ? null : t('governorates.rename.locked')}
            onClick={() => setRenaming(true)}
            aria-label={t('governorates.rename.actionFor', { name })}
          >
            {canEdit && <PencilIcon aria-hidden />}
            {t('governorates.rename.action')}
          </LockableButton>
        }
        breadcrumbs={[
          { label: t('nav:groups.referential') },
          { label: t('governorates.title'), to: '/geo/governorates' },
          { label: name },
        ]}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:w-80">
          <SearchIcon
            className="pointer-events-none absolute start-3 top-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t('delegations.filterPlaceholder')}
            aria-label={t('delegations.filterPlaceholder')}
            className="ps-9"
          />
        </div>
        {/* Le total est dans l'en-tête : ici, seulement le résultat du filtre */}
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {delegations.data && filter.trim()
            ? t('delegations.countFiltered', { count: rows.length, total: delegations.data.length })
            : null}
        </p>
      </div>
      <DataTable
        caption={t('delegations.caption', { name })}
        columns={columns}
        data={rows}
        rowKey={(delegation) => delegation.id}
        isLoading={delegations.isPending}
        error={delegations.error}
        onRetry={() => void delegations.refetch()}
        mobileCard={(delegation) => (
          <div
            id={`delegation-${delegation.id}`}
            className={cn(
              'space-y-2 rounded-2xl border bg-card p-4 shadow-xs',
              delegation.id === highlighted && 'border-primary bg-brand-50 dark:bg-brand-500/10',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 font-semibold break-words">{delegation.name}</span>
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  className="max-md:h-11"
                  aria-label={t('delegations.edit.action', { name: delegation.name })}
                  onClick={() => setEditing(delegation)}
                >
                  <PencilIcon aria-hidden />
                  {t('ui:actions.edit')}
                </Button>
              )}
            </div>
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">{t('delegations.columns.circuit')}</dt>
              <dd className="min-w-0">{circuitCell(delegation)}</dd>
              <dt className="text-muted-foreground">{t('delegations.columns.branch')}</dt>
              <dd className="min-w-0">{branchCell(delegation)}</dd>
            </dl>
          </div>
        )}
        empty={
          filter ? (
            <EmptyState icon={SearchIcon} title={t('ui:noResultsFor', { query: filter })} />
          ) : (
            <EmptyState icon={MapIcon} title={t('delegations.empty')} />
          )
        }
      />
      {canEdit && (
        <GovernorateDialog
          governorate={renaming ? governorate : null}
          onClose={() => setRenaming(false)}
        />
      )}
      {canEdit && (
        <DelegationDialog
          delegation={editing}
          onClose={() => setEditing(null)}
          circuits={canReadCircuits ? (circuits.data ?? []) : undefined}
        />
      )}
    </div>
  );
}
