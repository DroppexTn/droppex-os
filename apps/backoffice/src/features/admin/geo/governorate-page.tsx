import {
  useCircuitsList,
  useGeoDelegationsOf,
  useGeoGovernorates,
  type Delegation,
} from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import { MapIcon, MapPinOffIcon, PencilIcon, SearchIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { PageHeader } from '@/shared/components/page-header';
import { DetailSkeleton, EmptyState, ErrorState } from '@/shared/components/states';
import { useBranches, useBranchLookup } from '@/shared/hooks/use-branches';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { DelegationDialog } from './delegation-dialog';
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
  return <Zones code={governorate.code} name={governorate.name} insCode={governorate.insCode} />;
}

function Zones({ code, name, insCode }: { code: string; name: string; insCode: string }) {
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

  const columns = useMemo<DataColumn<Delegation>[]>(() => {
    const circuitCell = (zone: Delegation) => {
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
    };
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
  }, [t, canEdit, canReadCircuits, circuitById, branchOf, highlighted]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={name}
        documentTitle={name}
        description={t('zones.description')}
        badges={
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <CodeText>{code}</CodeText>
            <span aria-hidden>·</span>
            {t('governorates.ins', { code: insCode })}
          </span>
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
        {zones.data && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {t('zones.count', { count: rows.length })}
          </p>
        )}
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
            <p className="text-sm text-muted-foreground">
              {branchOf(zone.branchId)?.name ?? t('zones.noBranch')}
            </p>
            <DeliveryDelayText delivery={zone.delivery} />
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
