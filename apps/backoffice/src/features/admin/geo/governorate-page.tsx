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
import { MapIcon, MapPinIcon, MapPinOffIcon, PencilIcon, SearchIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { useBranches, useBranchLookup } from '@/shared/hooks/use-branches';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { LockableButton } from '@/shared/permissions/guards';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { DelegationDialog } from './delegation-dialog';
import { GovernorateDialog } from './governorate-dialog';
import { Coordinates, DeliveryDelayText } from './geo-display';

/** Zones de livraison d'un gouvernorat (`GET /geo/governorates/{code}/delegations`). */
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
  return <Zones governorate={governorate} />;
}

function Zones({ governorate }: { governorate: Governorate }) {
  const { code, name } = governorate;
  const { t } = useTranslation('geo');
  const zones = useGeoDelegationsOf(code, { query: { staleTime: 60_000 } });
  const canEdit = useCan(FEATURES.geoReferential, 'APPROVE');
  const canReadCircuits = useCan(FEATURES.circuits, 'READ');
  const circuits = useCircuitsList(undefined, {
    query: { enabled: canReadCircuits, staleTime: 60_000 },
  });
  const branches = useBranches();
  const branchOf = useBranchLookup();
  const [{ zone: highlighted }] = useUrlState(['zone'] as const);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<Delegation | null>(null);
  const [renaming, setRenaming] = useState(false);

  const circuitById = useMemo(
    () => new Map((circuits.data ?? []).map((c) => [c.id, c])),
    [circuits.data],
  );
  const rows = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase();
    return (zones.data ?? []).filter((z) => !needle || z.name.toLocaleLowerCase().includes(needle));
  }, [zones.data, filter]);

  // Zone choisie depuis la recherche : amenée à l'écran
  useEffect(() => {
    if (highlighted && zones.data) {
      document.getElementById(`zone-${highlighted}`)?.scrollIntoView({ block: 'center' });
    }
  }, [highlighted, zones.data]);

  const circuitCell = useCallback(
    (zone: Delegation) => {
      if (!zone.defaultCircuitId) return <span className="text-muted-foreground">—</span>;
      if (!canReadCircuits) {
        return (
          <span className="text-muted-foreground" title={t('zones.circuitHidden')}>
            {t('zones.circuitSet')}
          </span>
        );
      }
      const circuit = circuitById.get(zone.defaultCircuitId);
      return circuit ? (
        <CodeText>{circuit.code}</CodeText>
      ) : (
        <span className="text-muted-foreground">{t('zones.form.unlistedCircuit')}</span>
      );
    },
    [t, canReadCircuits, circuitById],
  );

  const columns = useMemo<DataColumn<Delegation>[]>(() => {
    return [
      {
        id: 'name',
        header: t('zones.columns.name'),
        cell: (zone) => (
          <span
            id={`zone-${zone.id}`}
            className={cn(
              'font-semibold',
              zone.id === highlighted &&
                'rounded-md bg-brand-50 px-1.5 py-0.5 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300',
            )}
          >
            {zone.name}
          </span>
        ),
      },
      {
        id: 'branch',
        header: t('zones.columns.branch'),
        cell: (zone) =>
          branchOf(zone.branchId)?.name ?? (
            <span className="text-muted-foreground">{t('zones.noBranch')}</span>
          ),
      },
      { id: 'circuit', header: t('zones.columns.circuit'), cell: circuitCell },
      {
        id: 'delay',
        header: t('zones.columns.delay'),
        cell: (zone) => <DeliveryDelayText delivery={zone.delivery} />,
      },
      {
        id: 'center',
        header: t('zones.columns.center'),
        cell: (zone) => <Coordinates lat={zone.centerLat} lng={zone.centerLng} />,
        hideBelow: 'xl',
      },
      ...(canEdit
        ? [
            {
              id: 'edit',
              header: <span className="sr-only">{t('ui:actions.edit')}</span>,
              className: 'w-12 text-end',
              cell: (zone: Delegation) => (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setEditing(zone)}
                  aria-label={t('zones.edit.action', { name: zone.name })}
                >
                  <PencilIcon aria-hidden />
                </Button>
              ),
            },
          ]
        : []),
    ];
  }, [t, canEdit, circuitCell, branchOf, highlighted]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={name}
        documentTitle={name}
        description={t('zones.description')}
        badges={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <CodeText>{code}</CodeText>
            <span className="inline-flex items-center gap-1">
              <MapPinIcon className="size-3.5" aria-hidden />
              {t('zones.count', { count: governorate.zoneCount })}
            </span>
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
            placeholder={t('zones.filterPlaceholder')}
            aria-label={t('zones.filterPlaceholder')}
            className="ps-9"
          />
        </div>
        {/* Le total est dans l'en-tête : ici, seulement le résultat du filtre */}
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {zones.data && filter.trim()
            ? t('zones.countFiltered', { count: rows.length, total: zones.data.length })
            : null}
        </p>
      </div>
      <DataTable
        caption={t('zones.caption', { name })}
        columns={columns}
        data={rows}
        rowKey={(zone) => zone.id}
        isLoading={zones.isPending}
        error={zones.error}
        onRetry={() => void zones.refetch()}
        mobileCard={(zone) => (
          <div
            id={`zone-${zone.id}`}
            className={cn(
              'space-y-2 rounded-2xl border bg-card p-4 shadow-xs',
              zone.id === highlighted && 'border-primary bg-brand-50 dark:bg-brand-500/10',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold">{zone.name}</span>
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  className="max-md:h-11"
                  aria-label={t('zones.edit.action', { name: zone.name })}
                  onClick={() => setEditing(zone)}
                >
                  <PencilIcon aria-hidden />
                  {t('ui:actions.edit')}
                </Button>
              )}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t('zones.columns.delay')}</dt>
              <dd>
                <DeliveryDelayText delivery={zone.delivery} />
              </dd>
              <dt className="text-muted-foreground">{t('zones.columns.branch')}</dt>
              <dd>{branchOf(zone.branchId)?.name ?? t('zones.noBranch')}</dd>
              <dt className="text-muted-foreground">{t('zones.columns.circuit')}</dt>
              <dd>{circuitCell(zone)}</dd>
            </dl>
          </div>
        )}
        empty={
          filter ? (
            <EmptyState icon={SearchIcon} title={t('ui:noResultsFor', { query: filter })} />
          ) : (
            <EmptyState icon={MapIcon} title={t('zones.empty')} />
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
          zone={editing}
          onClose={() => setEditing(null)}
          branches={branches.data ?? []}
          circuits={canReadCircuits ? (circuits.data ?? []) : undefined}
        />
      )}
    </div>
  );
}
