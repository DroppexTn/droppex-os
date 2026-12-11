import { useCircuitsList, type Circuit } from '@droppex/api-client';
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
import { ChevronRightIcon, MapPinIcon, PlusIcon, RouteIcon, SearchIcon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useMe } from '@/shared/auth/use-me';
import { CodeText } from '@/shared/components/code-text';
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
 * Matrice des circuits d'une agence (DS-08 §5.1, `ops.circuits`, décision n° 38) : liste et
 * création (Édition). Chaque ligne ouvre la fiche du circuit, seule à le modifier, l'archiver
 * (Validation) et gérer ses délégations (décision n° 65).
 */
export function CircuitsPage() {
  const { t } = useTranslation('geo');
  const me = useMe();
  const archivedId = useId();
  const canWrite = useCan(FEATURES.circuits, 'WRITE');
  const [filters, setFilters] = useUrlState(['branchId', 'archived'] as const);
  const { activeBranchId, options: branchOptions } = useActiveBranch(me);
  const branchOf = useBranchLookup();
  const [creating, setCreating] = useState(false);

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
        id: 'delegations',
        header: t('circuits.columns.delegations'),
        cell: (circuit) => <DelegationCount circuit={circuit} />,
      },
    ],
    [t, branchOf],
  );

  const createButton = canWrite && branchOptions.length > 0 && (
    <Button onClick={() => setCreating(true)}>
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
        rowHref={(circuit) => `/circuits/${circuit.id}`}
        rowLabel={(circuit) => t('circuits.open', { code: circuit.code })}
        isLoading={circuits.isPending}
        error={circuits.error}
        onRetry={() => void circuits.refetch()}
        muted={(circuit) => circuit.archivedAt !== null}
        mobileCard={(circuit) => (
          <div className="space-y-2 rounded-2xl border bg-card p-4 shadow-xs">
            <Link
              to={`/circuits/${circuit.id}`}
              aria-label={t('circuits.open', { code: circuit.code })}
              className="-m-1 flex items-start justify-between gap-2 rounded-xl p-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="min-w-0">
                <CodeText className="font-semibold">{circuit.code}</CodeText>
                <span className="block truncate text-sm text-muted-foreground">{circuit.name}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {circuit.archivedAt ? <ArchivedPill /> : <CircuitZonePill zone={circuit.zone} />}
                <ChevronRightIcon
                  className="size-4 text-muted-foreground rtl:rotate-180"
                  aria-hidden
                />
              </span>
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <OpenDays days={circuit.openDays} />
              <DelegationCount circuit={circuit} />
            </div>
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
          open={creating}
          branches={branchOptions}
          defaultBranchId={branchId === ANY ? null : branchId}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}

/** Nombre de délégations du circuit ; « Aucune » en avertissement pour un circuit actif */
function DelegationCount({ circuit }: { circuit: Circuit }) {
  const { t } = useTranslation('geo');
  if (circuit.delegationCount === 0) {
    return circuit.archivedAt ? (
      <span className="text-sm text-muted-foreground">{t('circuits.noDelegations')}</span>
    ) : (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-warning">
        <MapPinIcon className="size-3.5" aria-hidden />
        {t('circuits.noDelegations')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <MapPinIcon className="size-3.5 text-muted-foreground" aria-hidden />
      {t('circuits.delegationsCount', { count: circuit.delegationCount })}
    </span>
  );
}
