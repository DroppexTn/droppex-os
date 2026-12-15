import type { Circuit } from '@droppex/api-client';
import { ChevronRightIcon, MapPinIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CodeText } from '@/shared/components/code-text';
import { DataTable, type DataColumn } from '@/shared/components/data-table';
import { useBranchLookup } from '@/shared/hooks/use-branches';
import { CircuitZonePill, OpenDays } from './geo-display';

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
  footer,
}: {
  caption: string;
  data: Circuit[] | undefined;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  empty: ReactNode;
  /** Colonne Agence : inutile sur la fiche d'une agence */
  showBranch?: boolean;
  /** Pied de liste (pagination de l'écran Circuits, décision n° 96) */
  footer?: ReactNode;
}) {
  const { t } = useTranslation('geo');
  const branchOf = useBranchLookup();

  const columns = useMemo<DataColumn<Circuit>[]>(
    () => [
      {
        id: 'code',
        header: t('circuits.columns.code'),
        cell: (circuit) => <CodeText className="font-semibold">{circuit.code}</CodeText>,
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
      footer={footer}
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
              <CircuitZonePill zone={circuit.zone} />
              <ChevronRightIcon
                className="size-4 text-muted-foreground rtl:rotate-180"
                aria-hidden
              />
            </span>
          </Link>
          {/* Toujours deux lignes : « 7 délégations » tenait à côté des jours, pas « 14 délégations » */}
          <div className="flex flex-col items-start gap-2">
            <OpenDays days={circuit.openDays} />
            <DelegationCount circuit={circuit} />
          </div>
        </div>
      )}
      empty={empty}
    />
  );
}

/** Nombre de délégations du circuit ; « Aucune » en avertissement */
function DelegationCount({ circuit }: { circuit: Circuit }) {
  const { t } = useTranslation('geo');
  if (circuit.delegationCount === 0) {
    return (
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
