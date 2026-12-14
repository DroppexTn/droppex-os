import { useCircuitsList, type Branch } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import { Building2Icon, PlusIcon } from 'lucide-react';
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
import { BranchKindPill } from './geo-display';

/** « 3 circuits » ou « Aucun circuit » (circuits actifs) ; rien tant que la liste se charge */
function CircuitCount({ count }: { count: number | undefined }) {
  const { t } = useTranslation('geo');
  if (count === undefined) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={count === 0 ? 'block text-sm text-muted-foreground' : 'block text-sm'}>
      {count === 0 ? t('branches.noCircuitsShort') : t('branches.circuitCount', { count })}
    </span>
  );
}

/**
 * Hub et agences (`GET /branches`, lisible par tout utilisateur connecté) : liste et création ;
 * chaque ligne ouvre la fiche de l'agence, seule à la modifier.
 */
export function BranchesPage() {
  const { t } = useTranslation('geo');
  const navigate = useNavigate();
  const branches = useBranches();
  const canEdit = useCan(FEATURES.geoReferential, 'APPROVE');
  const [creating, setCreating] = useState(false);
  // Nombre de circuits actifs par agence, compté sur la liste des circuits (lisible avec `ops.circuits`)
  const canReadCircuits = useCan(FEATURES.circuits, 'READ');
  const circuits = useCircuitsList(undefined, {
    query: { enabled: canReadCircuits, staleTime: 60_000 },
  });
  const circuitCountOf = useMemo(() => {
    const counts = new Map<string, number>();
    for (const circuit of circuits.data ?? []) {
      counts.set(circuit.branchId, (counts.get(circuit.branchId) ?? 0) + 1);
    }
    // `undefined` pendant le chargement : rien n'est affiché plutôt qu'un faux « Aucun circuit »
    return (branchId: string) => (circuits.data ? (counts.get(branchId) ?? 0) : undefined);
  }, [circuits.data]);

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
        cell: (branch) => <span className="font-semibold">{branch.name}</span>,
      },
      {
        id: 'kind',
        header: t('branches.columns.kind'),
        cell: (branch) => <BranchKindPill kind={branch.kind} />,
      },
      ...(canReadCircuits
        ? [
            {
              id: 'circuits',
              header: t('branches.columns.circuits'),
              cell: (branch: Branch) => <CircuitCount count={circuitCountOf(branch.id)} />,
            },
          ]
        : []),
    ],
    [t, canReadCircuits, circuitCountOf],
  );

  const createButton = canEdit && (
    <Button onClick={() => setCreating(true)}>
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
        rowLabel={(branch) => t('branches.open', { name: branch.name })}
        isLoading={branches.isPending}
        error={branches.error}
        onRetry={() => void branches.refetch()}
        mobileCard={(branch) => (
          <Link
            to={`/geo/branches/${branch.id}`}
            className="block space-y-2 rounded-2xl border bg-card p-4 shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{branch.name}</span>
                <CodeText className="text-xs text-muted-foreground">{branch.code}</CodeText>
              </span>
              <BranchKindPill kind={branch.kind} />
            </span>
            {canReadCircuits && <CircuitCount count={circuitCountOf(branch.id)} />}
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
          open={creating}
          onClose={() => setCreating(false)}
          onCreated={(created) => void navigate(`/geo/branches/${created.id}`)}
        />
      )}
    </div>
  );
}
