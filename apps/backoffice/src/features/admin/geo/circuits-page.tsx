import { useCircuitsList } from '@droppex/api-client';
import { Button } from '@droppex/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@droppex/ui/components/select';
import { PlusIcon, RouteIcon, SearchIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/shared/auth/use-me';
import { PageHeader } from '@/shared/components/page-header';
import { EmptyState } from '@/shared/components/states';
import { PaginatedList, TablePagination } from '@/shared/components/table-pagination';
import { useActiveBranch, useBranchLookup } from '@/shared/hooks/use-branches';
import { useLocalPage, useUrlPagination } from '@/shared/hooks/use-url-pagination';
import { useUrlState } from '@/shared/hooks/use-url-state';
import { FEATURES } from '@/shared/permissions/permissions';
import { useCan } from '@/shared/permissions/use-can';
import { CircuitDialog } from './circuit-dialog';
import { CircuitsTable } from './circuits-table';

const ANY = 'all';

/**
 * Matrice des circuits d'une agence (DS-08 §5.1, `ops.circuits`, décision n° 38) : liste et
 * création (Édition). Chaque ligne ouvre la fiche du circuit, seule à le modifier, le supprimer
 * (Validation) et gérer ses délégations (décision n° 65).
 */
export function CircuitsPage() {
  const { t } = useTranslation('geo');
  const me = useMe();
  const canWrite = useCan(FEATURES.circuits, 'WRITE');
  const [filters, setFilters] = useUrlState(['branchId', 'page', 'pageSize'] as const);
  const { activeBranchId, options: branchOptions } = useActiveBranch(me);
  const branchOf = useBranchLookup();
  const [creating, setCreating] = useState(false);

  // Agence : celle de l'adresse, sinon l'agence active de l'en-tête (guide UI/UX §5.4)
  const branchId = filters.branchId || activeBranchId || ANY;
  const circuits = useCircuitsList(branchId !== ANY ? { branchId } : {}, {
    query: { staleTime: 30_000 },
  });
  // Pages numérotées dans l'adresse (décision n° 96), découpées dans le navigateur
  const pagination = useUrlPagination(filters, setFilters);
  const result = useLocalPage(pagination, circuits.data);

  const createButton = canWrite && branchOptions.length > 0 && (
    <Button onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden />
      {t('circuits.create')}
    </Button>
  );
  const branchLabel = branchId === ANY ? null : branchOf(branchId)?.name;
  const caption = branchLabel
    ? t('circuits.captionBranch', { name: branchLabel })
    : t('circuits.caption');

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
          <Select
            value={branchId}
            onValueChange={(value) => setFilters({ branchId: value, page: null })}
          >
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
      </div>
      <PaginatedList listRef={pagination.listRef} label={caption} busy={false}>
        <CircuitsTable
          caption={caption}
          data={result.items}
          isLoading={circuits.isPending || result.settling}
          error={circuits.error}
          onRetry={() => void circuits.refetch()}
          showBranch
          footer={
            <TablePagination
              page={result.page}
              pageSize={pagination.pageSize}
              total={result.total}
              onPageChange={pagination.goToPage}
              onPageSizeChange={pagination.changePageSize}
              itemLabel={(count) => t('circuits.pagination.items', { count })}
            />
          }
          empty={
            branchId !== ANY ? (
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
      </PaginatedList>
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
