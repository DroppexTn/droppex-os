import type { Circuit } from '@droppex/api-client';
import { ChevronRightIcon, MapPinIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { ArchivedPill, CircuitZonePill, OpenDays } from './geo-display';

/**
 * Tableau des circuits, le même partout (écran Circuits, fiche d'une agence) : code, nom, agence,
 * zone, jours de passage et délégations ; chaque ligne ouvre la fiche du circuit (décision n° 65).
 */
export function CircuitsTable({
  caption,
  data,
  isLoading,
  error,
  onRetry,
  empty,
  showBranch = false,
}: {
  caption: string;
  data: Circuit[] | undefined;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  empty: ReactNode;
  /** Colonne Agence : inutile sur la fiche d'une agence */
  showBranch?: boolean;
}) {
  const { t } = useTranslation('geo');
  const branchOf = useBranchLookup();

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
      ...(showBranch
        ? [
            {
              id: 'branch',
              header: t('circuits.columns.branch'),
              cell: (circuit: Circuit) => branchOf(circuit.branchId)?.name ?? '—',
              hideBelow: 'xl' as const,
            },
          ]
        : []),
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
    [t, branchOf, showBranch],
  );

  return (
    <DataTable
      caption={caption}
      columns={columns}
      data={data}
      rowKey={(circuit) => circuit.id}
      rowHref={(circuit) => `/circuits/${circuit.id}`}
      rowLabel={(circuit) => t('circuits.open', { code: circuit.code })}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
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
      empty={empty}
    />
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
